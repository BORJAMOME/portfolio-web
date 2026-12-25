"""Genera capas/servicios.json: variantes comerciales, paradas acreditadas y trazado inferido.

Entrada: services-catalog.json (preparar_servicios.py, GTFS oficiales) y, si existen,
los GTFS de otros operadores declarados en OPERATOR_FEEDS.

Modelo (identificadores estables):
- estación: id del GTFS de origen; se fusionan estaciones de distintos feeds a <250 m con el mismo nombre normalizado.
- variante: secuencia exacta de paradas comerciales de una marca (id = hash de preparar_servicios.py).
- tramo: índice del tramo IGN en red-ign.geojson / datos.js. Una variante guarda la lista de tramos
  por los que pasa; un tramo puede pertenecer a muchas variantes y marcas, pero se dibuja una vez por categoría.
El trazado es INFERIDO (camino de menor coste en la red IGN entre paradas consecutivas). Si un salto no
tiene camino plausible, ese salto queda «pendiente» y no se dibuja: nunca se traza una recta entre ciudades.
"""
import argparse
import hashlib
import json
import re
import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

from red_grafo import Red, weight_for, haversine
import calendario
from red_francia import RedFrancia

ROOT = Path(__file__).resolve().parent
FUENTES = ROOT / "fuentes"
VISOR = ROOT.parents[2] / "visor-ferroviario"
CUTOFF = "2026-11-16"  # valor por defecto de --cutoff

# Marca publicada en el GTFS -> (marca del visor, categorías de servicio, tipo de trazado)
RENFE = {
    "AVE": ("ave", ["highspeed"], "highspeed"),
    "Avlo": ("avlo", ["highspeed"], "highspeed"),
    "Euromed": (None, ["euromed"], "highspeed"),
    "Avant": (None, ["avant"], "highspeed"),
    "Regional": (None, ["md-conventional"], "any"),
    "Intercity": (None, ["day"], "any"),
}


def norm(text):
    text = "".join(c for c in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", text)


def peninsular(point):
    """Conservado por compatibilidad; ya no interviene en spain() (A11)."""
    lon, lat = point
    return lat >= 35.98 and not (lon > 1.0 and lat < 40.2) and -9.6 < lon < 3.4 and lat < 43.9


SPAIN = json.loads((FUENTES / "espana.json").read_text(encoding="utf-8"))
SPAIN_RINGS = [poly[0] for poly in (SPAIN["coordinates"] if SPAIN["type"] == "MultiPolygon" else [SPAIN["coordinates"]])]


def inside(point, ring):
    x, y = point
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def spain(point):
    """España completa (península, Baleares, Canarias, Ceuta y Melilla): dentro del contorno nacional."""
    return any(inside(point, ring) for ring in SPAIN_RINGS)


def validity(trips, dates_by_service):
    """Fechas efectivas de los trenes de una variante: calendar + calendar_dates (altas y bajas), también sin calendar."""
    return calendario.validity({t["service"] for t in trips}, dates_by_service)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalog", type=Path, required=True, help="services-catalog.json de preparar_servicios.py")
    parser.add_argument("--out", type=Path, default=VISOR / "capas" / "servicios.json")
    parser.add_argument("--iryo", type=Path, default=None, help="GTFS comunitario de iryo (deryclem); se marca como no oficial")
    parser.add_argument("--osm", type=Path, nargs="*", default=[], help="vías de OpenStreetMap (Overpass JSON) para etapas sin geometría oficial abierta")
    parser.add_argument("--rfn", type=Path, default=None, help="formes-des-lignes-du-rfn.geojson de SNCF Réseau (etapas francesas)")
    parser.add_argument("--cutoff", default=None, help="fecha de corte AAAA-MM-DD (por defecto, la del catálogo)")
    args = parser.parse_args()
    catalog = json.loads(args.catalog.read_text(encoding="utf-8"))
    args.cutoff = args.cutoff or catalog.get("cutoff") or CUTOFF
    curated = json.loads((FUENTES / "servicios-fuentes.json").read_text(encoding="utf-8"))
    dates_by_service = calendario.active_dates(catalog["calendar"], catalog.get("exceptions", []))
    by_name = {v["name"]: k for k, v in catalog["stations"].items() if v["source"] == "renfe-national"}
    red = Red()
    rfn = RedFrancia(args.rfn) if args.rfn and args.rfn.exists() else None
    # OSM (comunitario, ODbL): solo para etapas sin geometría oficial abierta (sección francesa de LFP Perthus, Portugal).
    osm_files = [p for p in args.osm if p.exists()]
    from red_francia import osm_features
    osm_data = [osm_features(p) for p in osm_files]
    osm = RedFrancia(features=[f for d in osm_data for f in d["features"]]) if osm_data else None
    # Nodos IGN sin continuidad (extremos de la red española), candidatos a punto de frontera.
    dead_ends = [n for n, adj in enumerate(red.adj) if len(adj) == 1]

    def hybrid(pa, pb, ina):
        """Etapa que cruza la frontera: IGN (oficial) hasta un extremo español y OSM (comunitario) desde ahí. Devuelve ese
        extremo, que es una parada más del recorrido por el IGN, y la parte exterior."""
        es, fx = (pa, pb) if ina else (pb, pa)
        best = None
        for n in dead_ends:
            c = red.coords[n]
            if haversine(c, fx) > 40000 or osm.nearest(list(c), 300) is None:
                continue
            score = haversine(es, c) + haversine(c, fx)
            if best is None or score < best[0]:
                best = (score, c)
        if not best:
            return None
        c = list(best[1])
        foreign = osm.route(c, fx, detour=2.0)
        if not foreign:
            return None
        coords = foreign["coordinates"] if ina else list(reversed(foreign["coordinates"]))
        return c, {"coordinates": coords, "metres": foreign["metres"], "snap_m": foreign["snap_m"], "exceptions": foreign["exceptions"]}
    NET_IDS = [f["properties"]["id"] for f in json.loads((FUENTES / "red-ign.geojson").read_text(encoding="utf-8"))["features"]]
    stations = {}
    variants = []
    geometries = {}
    rejected = defaultdict(int)

    def station_id(sid):
        s = catalog["stations"][sid]
        stations.setdefault(sid, {"name": s["name"], "coordinates": [round(v, 6) for v in s["coordinates"]],
                                  "official_id": s["official_id"], "source": s["source"],
                                  "spain": spain(s["coordinates"])})
        return sid

    def trace(points, kind):
        """Etapas de un tren por el IGN, en tramos. Se calcula el viaje entero: cada etapa empieza donde acabó la anterior."""
        # Media Distancia: todo por la red ibérica o todo por la métrica (antigua Feve), la que encaje con sus paradas.
        kinds = ("iberian", "metric") if kind == "regional" else (kind,)
        found = [red.journey(points, k) for k in kinds]
        routes = [f for f in found if isinstance(f, tuple)]
        if not routes:
            # Sin camino en una etapa: queda pendiente, y se traza lo que hay antes y después.
            i = max(found)
            return (trace(points[:i + 1], kind) if i else []) + [None] + (trace(points[i + 1:], kind) if i + 2 < len(points) else [])
        out = []
        for a, b, leg in zip(points, points[1:], min(routes)[1]):
            metres, direct = sum(red.edges[e]["len"] for e in leg), haversine(a, b)
            # Un rodeo así no es un recorrido: es un corte de la red. Pajares, el mayor real, son 14 km en 3 de recta.
            out.append(None if metres > 2.2 * direct + 15000 else [red.edges[e]["fid"] for e in leg if red.edges[e]["fid"] is not None])
        return out

    def add(base, calls, kind, geometry=None):
        ids = [c["station"] for c in calls]
        points = [catalog["stations"][c]["coordinates"] for c in ids]
        inside_spain = [spain(p) for p in points]
        # Relaciones internacionales habituales (Celta Vigo–Porto): basta una parada en España; la parte exterior
        # queda como etapas pendientes y no se dibuja una recta.
        if sum(inside_spain) < 1 or (sum(inside_spain) < 2 and all(inside_spain)):
            rejected["menos de dos paradas en España"] += 1
            return
        names = [catalog["stations"][c]["name"] for c in ids]
        # Camino ordenado por etapa y sentido (A19): se guarda antes de deduplicar; null = etapa pendiente.
        edges, pending, legs, ext = [], 0, [], []
        if geometry is None:
            pairs = list(zip(points, points[1:], inside_spain, inside_spain[1:]))
            legs, ext = [None] * len(pairs), [None] * len(pairs)
            border = {}   # etapa -> punto donde el tren deja el IGN
            for i, (pa, pb, ina, inb) in enumerate(pairs):
                if ina and inb:
                    continue
                if (ina or inb) and trace([pa, pb], kind)[0]:
                    border[i] = pb if ina else pa   # el IGN llega hasta la estación del otro lado (Cerbère, Valença)
                    continue
                # Etapa con algún extremo fuera de España: red de SNCF Réseau (Francia) u OSM, nunca una recta.
                src = "sncf-rfn"
                fr = rfn.route(pa, pb) if rfn else None
                if not fr and osm:
                    src = "osm"
                    if ina or inb:
                        h = hybrid(pa, pb, ina)
                        if h:
                            border[i], fr = h
                    else:
                        fr = osm.route(pa, pb, detour=1.6)
                if fr:
                    gid = "fr:" + hashlib.sha1(json.dumps(fr["coordinates"]).encode()).hexdigest()[:12]
                    geometries[gid] = fr["coordinates"]
                    ext[i] = {"g": gid, "src": src, "km": round(fr["metres"] / 1000, 1), "snap_m": fr["snap_m"], **({"exceptions": fr["exceptions"]} if fr["exceptions"] else {}),
                              **({"comunitario": True} if src == "osm" else {})}
            # Cada tramo seguido en España, con su extremo en la frontera si lo tiene.
            i = 0
            while i < len(points):
                if not inside_spain[i]:
                    i += 1
                    continue
                j = i
                while j + 1 < len(points) and inside_spain[j + 1]:
                    j += 1
                first, run = i, points[i:j + 1]
                if i - 1 in border:
                    first, run = i - 1, [border[i - 1]] + run
                if j in border:
                    run = run + [border[j]]
                if len(run) > 1:
                    legs[first:first + len(run) - 1] = trace(run, kind)
                i = j + 1
            edges = [e for leg in legs if leg for e in leg]
            pending = sum(leg is None and x is None for leg, x in zip(legs, ext))
        variants.append({**base, "origin": names[0], "destination": names[-1],
            "calls": [{"s": station_id(c["station"]), **({"p": 1} if c.get("pickup") == "1" else {}), **({"d": 1} if c.get("dropoff") == "1" else {})} for c in calls],
            "edges": sorted(set(edges)), **({"legs": legs} if geometry is None else {}), **({"legs_ext": ext} if any(ext) else {}), **({"geometry": geometry} if geometry else {}),
            "trace": "gtfs" if geometry else "inferred", "pending_segments": pending, "segments": len(ids) - 1,
            **({"international": [n for n, ok in zip(names, inside_spain) if not ok]} if not all(inside_spain) else {})})

    def por_alta_velocidad(route):
        """Media Distancia de ancho variable: en una etapa larga, su horario no cabe en la vía convencional (130 km/h en línea
        recta son más de 145 por la vía). Son los León–Valladolid y Burgos–Valladolid; el siguiente más rápido no pasa de 110."""
        points = [catalog["stations"][c["station"]]["coordinates"] for c in route["calls"]]
        return any(haversine(a, b) > 60000 and minutes > 0 and haversine(a, b) / 1000 / minutes * 60 > 130
                   for a, b, minutes in zip(points, points[1:], route["minutes"]))

    for route in catalog["routes"]:
        if route["source"] == "renfe-commuter":
            if "commuter-metric" not in route["tags"]:
                continue
            brand, categories, kind = None, ["commuter-metric"], "metric"
        elif route["brand"] not in RENFE:
            rejected["marca sin clasificar: " + route["brand"]] += 1
            continue
        else:
            brand, categories, kind = RENFE[route["brand"]]
            if route["brand"] == "Regional":
                kind = "any" if por_alta_velocidad(route) else "regional"
        # Números comerciales completos (sin recorte); los trenes sin número público se cuentan aparte.
        numbers, unnumbered = calendario.public_numbers(route["trips"])
        aliases = list(route.get("aliases") or [])
        if any(len(n) == 5 and n.startswith("04") for n in numbers):
            aliases.append("Alvia (serie 04xxx)")
            if route["brand"] == "Intercity":
                categories = ["alvia", *categories]   # localizable por su denominación anterior
        if route["brand"] == "Regional":
            aliases.append("Media Distancia")
        geometry = None
        if route.get("geometry") and route["geometry"] in catalog["geometries"]:
            geometry = route["geometry"]
            geometries[geometry] = [[round(x, 5), round(y, 5)] for x, y in catalog["geometries"][geometry]]
        add({"id": route["id"], "operator": route["operator"], "brand": brand, "published_brand": route["published_brand"],
             "aliases": aliases, "categories": categories, "line": route.get("line"), "network": route.get("network"),
             "trips": len(route["trips"]), "numbers": numbers, **({"unnumbered_trips": unnumbered} if unnumbered else {}),
             "validity": validity(route["trips"], dates_by_service), **({"via": route["via"]} if route.get("via") else {}),
             "source": route["source"]}, route["calls"], kind, geometry)

    # OUIGO: patrones de la misma reconstrucción que la tabla (ouigo-patrones.mjs), con los dos sentidos. Las relaciones
    # curadas de servicios-fuentes.json (solo un sentido) quedan como respaldo si falta el archivo.
    ouigo_patterns = FUENTES / "ouigo-patrones.json"
    ouigo_curated = curated["ouigo"]
    if ouigo_patterns.exists():
        ouigo_curated = []
        op = json.loads(ouigo_patterns.read_text(encoding="utf-8"))
        for pat in op["patterns"]:
            ids = ["renfe-national:" + c for c in pat["stops"]]
            missing = [c for c in ids if c not in catalog["stations"]]
            if missing:
                rejected["OUIGO: estación sin catálogo"] += 1
                continue
            vid = "ouigo:" + hashlib.sha1("|".join(pat["stops"]).encode()).hexdigest()[:12]
            add({"id": vid, "operator": "OUIGO España", "brand": "ouigo", "published_brand": "OUIGO", "aliases": [],
                 "categories": ["highspeed"], "trips": pat["trains"], "numbers": [],
                 "validity": {"from": pat["from"], "to": pat["to"], "weekdays": pat["weekdays"], "days": pat["days"]},
                 "source": "ouigo-horarios", "calendar_note": "Reconstruido del horario oficial OUIGO 2026-2027 (misma regla que la tabla Rutas)"},
                [{"station": c} for c in ids], "highspeed")
    for relation in ouigo_curated:
        for stops in relation["variants"]:
            start = relation.get("madrid") or relation["origin"]
            names = [start, *stops, relation["destination"]]
            missing = [n for n in names if n not in by_name]
            assert not missing, (relation["id"], missing)
            calls = [{"station": by_name[n]} for n in names]
            vid = "ouigo:" + hashlib.sha1("|".join(names).encode()).hexdigest()[:12]
            add({"id": vid, "operator": "OUIGO España", "brand": "ouigo", "published_brand": "OUIGO", "aliases": [],
                 "categories": ["highspeed"], "trips": None, "calendar_note": relation["calendar"],
                 "validity": {"from": curated["sources"]["ouigo-horarios"]["valid_from"], "to": curated["sources"]["ouigo-horarios"]["valid_to"],
                              "note": "Horario oficial 2026-2027"},
                 "source": "ouigo-horarios", "madrid_assumed": bool(relation.get("madrid_assumed"))}, calls, "highspeed")

    # Avisos curados (vigencia, incidencias y transporte sustitutivo): no borran la ruta habitual (G02, T13).
    for notice in curated.get("notices", []):
        for v in variants:
            if set(v.get("numbers") or []) & set(notice["numbers"]) and notice["to"] >= args.cutoff:
                v["notice"] = {k: notice[k] for k in ("id", "text", "from", "to", "substitute", "source", "url", "consulted")}
    # iryo (MAP 08): GTFS comunitario, identificado como tal. Paradas contrastadas con iryo.eu/es/destinos (13 ciudades,
    # 28-11-2026); los pares, las frecuencias y los horarios NO quedan verificados por esa lista. Cada parada se asocia a
    # la estación de Renfe a ≤ 250 m (método registrado); si no hay ninguna, la variante no se importa.
    iryo_meta = None
    if args.iryo and args.iryo.exists():
        import csv as _csv, io as _io, zipfile as _zip
        IRYO_DESTINOS = {"madrid", "barcelona", "zaragoza", "valencia", "sevilla", "malaga", "cuenca", "cordoba", "alicante", "albacete", "tarragona", "puertollano", "ciudadreal"}
        z = _zip.ZipFile(args.iryo)
        rd = lambda n: [calendario.clean(r) for r in _csv.DictReader(_io.TextIOWrapper(z.open(n), encoding="utf-8-sig"))] if n in z.namelist() else []
        istops = {s["stop_id"]: s for s in rd("stops.txt")}
        idates = calendario.active_dates(rd("calendar.txt"), rd("calendar_dates.txt"))
        renfe = {k: v for k, v in catalog["stations"].items() if v["source"] == "renfe-national"}
        def match(stop):
            # Estación de Renfe a ≤ 600 m con más palabras del nombre en común (Atocha AV, no Atocha Cercanías); a igualdad, la más próxima.
            p = [float(stop["stop_lon"]), float(stop["stop_lat"])]
            words = [norm(w) for w in re.split(r"[\s\-/]+", stop["stop_name"]) if len(w) > 3]
            near = [(k, v, haversine(p, v["coordinates"])) for k, v in renfe.items()]
            near = [x for x in near if x[2] <= 600 and "cercanias" not in norm(x[1]["name"])]
            if not near:
                return None
            best = max(near, key=lambda x: (sum(w in norm(x[1]["name"]) for w in words), -x[2]))
            return best[0]
        seqs = defaultdict(list)
        for r in rd("stop_times.txt"):
            seqs[r["trip_id"]].append(r)
        patterns, skipped = defaultdict(list), 0
        for t in rd("trips.txt"):
            calls, _via = calendario.commercial(sorted(seqs[t["trip_id"]], key=lambda r: int(r["stop_sequence"])))
            ids = [match(istops[c["stop_id"]]) for c in calls]
            if len(ids) < 2 or None in ids:
                skipped += 1
                continue
            patterns[tuple((i, c["board"], c["alight"]) for i, c in zip(ids, calls))].append(t)
        for pat, trips in patterns.items():
            names = [catalog["stations"][i]["name"] for i, _, _ in pat]
            listed = all(any(d in norm(n) for d in IRYO_DESTINOS) for n in names)
            vid = "iryo:" + hashlib.sha1("|".join(i for i, _, _ in pat).encode()).hexdigest()[:12]
            numbers, unnumbered = calendario.public_numbers([{"number": t.get("trip_short_name")} for t in trips])
            add({"id": vid, "operator": "iryo (Intermodalidad de Levante, S. A.)", "brand": "iryo", "published_brand": "iryo", "aliases": [],
                 "categories": ["highspeed"], "trips": len(trips), "numbers": numbers, **({"unnumbered_trips": unnumbered} if unnumbered else {}),
                 "validity": calendario.validity({t["service_id"] for t in trips}, idates), "source": "iryo-comunitario",
                 "verification": {"level": "comunitario", "stops_in_official_destinations": listed,
                                  "note": "Relación y horario del GTFS comunitario (no oficial). Las ciudades figuran en iryo.eu/es/destinos (28-11-2026); los pares y horarios no están verificados con una fuente de iryo."}},
                [{"station": i, **({} if b else {"pickup": "1"}), **({} if a else {"dropoff": "1"})} for i, b, a in pat], "highspeed")
        iryo_meta = {"title": "iryo · GTFS comunitario de Clément Desouche (@deryclem)", "url": "https://deryclem.github.io/iryo-gtfs/gtfs-iryo.zip",
                     "official": False, "sha256": hashlib.sha256(args.iryo.read_bytes()).hexdigest(), "patterns": len(patterns), "skipped_trips": skipped,
                     "contrast": {"url": "https://iryo.eu/es/destinos", "consulted": "2026-11-28", "destinations": sorted(IRYO_DESTINOS)}}
    relations = defaultdict(list)
    for v in variants:
        relations[(v["brand"] or v["categories"][0], v["origin"], v["destination"])].append(v["id"])
    for (label, o, d), ids in relations.items():
        rid = "rel:" + hashlib.sha1((label + "|" + o + "|" + d).encode()).hexdigest()[:12]
        for v in variants:
            if v["id"] in ids:
                v["relation"] = rid
                v["variant_count"] = len(ids)
    payload = {
        # Procedencia real (A17): las fuentes importadas heredan huella, edición y periodo del catálogo; las curadas
        # (OUIGO, iryo, cartas de servicio) se conservan por separado. Corte y horizonte de «futuro» salen del corte.
        "meta": {"cutoff": args.cutoff,
                 "reference": {"date": args.cutoff, "future_from": (date.fromisoformat(args.cutoff) + timedelta(days=31)).isoformat(),
                               "rule": "vigente si la variante circula en la fecha de corte o empieza antes de 31 días; el horizonte se deriva del corte"},
                 "sources": {**curated["sources"], **{k: {**curated["sources"].get(k, {}), **v, "imported": True} for k, v in catalog.get("sources", {}).items()}},
                 "geometry": "Trazado inferido sobre la red IGN (camino de menor coste entre paradas consecutivas); no es dato del operador. Cercanías métricas: forma publicada en su GTFS.",
                 # Índices de tramo atados a la versión de la red (A19, G05): el visor comprueba la huella del orden de IDs.
                 "network": {"count": len(NET_IDS), "order_sha256": hashlib.sha256(chr(10).join(NET_IDS).encode()).hexdigest(),
                             "file": "fuentes/red-ign.geojson", "index": "posición del tramo en datos.json; id canónico = properties.id"},
                 **({"external_networks": {"sncf-rfn": {"title": "SNCF Réseau · Formes des lignes du RFN", "url": "https://ressources.data.sncf.com/explore/dataset/formes-des-lignes-du-rfn/information/",
                     "modified": "2022-03-24", "licence": "ODbL", "sha256": hashlib.sha256(args.rfn.read_bytes()).hexdigest(), "consulted": "2026-11-28",
                     "lines_used": "Exploitée", "exceptions": rfn.exceptions,
                     "limits": "Edición de 2022. No incluye la concesión LFP Perthus (frontera–Perpignan)."},
                     **({"osm": {"title": "OpenStreetMap · vías (Overpass)", "licence": "ODbL · © colaboradores de OpenStreetMap", "official": False,
                                 "files": [{"file": p.name, "sha256": hashlib.sha256(p.read_bytes()).hexdigest(), "osm_base": d["osm_base"]} for p, d in zip(osm_files, osm_data)],
                                 "use": "Solo etapas sin geometría oficial abierta: sección francesa de LFP Perthus y línea del Minho en Portugal (unidas al IGN en el último nodo español). Fuente comunitaria: no acredita titularidad, ancho ni prestaciones."}} if osm else {})}} if rfn else {}),
                 **({"iryo_source": iryo_meta} if iryo_meta else {}),
                 "ouigo_note": curated["ouigo_note"], "iryo": curated["iryo"], "iryo_note": curated["iryo_note"],
                 "alvia": curated["alvia"], "renames": curated["renames"], "rejected": rejected},
        "stations": stations, "variants": variants, "geometries": geometries,
    }
    # Actualización segura (G08): se valida en una salida temporal y solo entonces sustituye a la anterior.
    problems = []
    if not variants:
        problems.append("sin variantes")
    for v in variants:
        for c in v["calls"]:
            if c["s"] not in stations:
                problems.append("parada sin estación: " + c["s"]); break
        if any(not 0 <= e < len(NET_IDS) for e in v["edges"]):
            problems.append("tramo fuera de la red: " + v["id"])
    if problems:
        raise SystemExit("servicios.json NO se sustituye: " + "; ".join(problems[:10]))
    target = args.out
    temporary = target.with_suffix(".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temporary.replace(target)
    manifest = {"output": target.name, "sha256": hashlib.sha256(target.read_bytes()).hexdigest(), "cutoff": args.cutoff,
                "inputs": {k: {"sha256": v.get("sha256"), "valid_from": v.get("valid_from"), "valid_to": v.get("valid_to")} for k, v in catalog.get("sources", {}).items()},
                "variants": len(variants), "stations": len(stations)}
    target.with_name(target.stem + ".manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    total = sum(v["segments"] for v in variants if v["trace"] == "inferred")
    pend = sum(v["pending_segments"] for v in variants)
    by = defaultdict(int)
    for v in variants:
        by[v["brand"] or v["categories"][0]] += 1
    print(len(variants), "variantes", dict(by), "| saltos sin trazado", pend, "de", total, "|", dict(rejected), "|", target.stat().st_size // 1024, "KB")
    for v in variants:
        if v["pending_segments"]:
            print("  pendiente:", v["brand"] or v["categories"][0], v["origin"], "->", v["destination"], v["pending_segments"], "/", v["segments"])


if __name__ == "__main__":
    main()
