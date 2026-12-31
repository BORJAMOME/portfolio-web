"""Horas de paso por tren para el buscador de rutas del visor (capas/horarios.json).

Lee los mismos GTFS oficiales de Renfe que services-catalog.json (se comprueba su SHA-256) y, para cada
variante vigente de capas/servicios.json, guarda la hora de llegada y salida de cada tren en cada parada
comercial y los días en que circula. OUIGO sale del PDF oficial (fuentes/ouigo-horario-2026-2027.json).

Formato compacto (lo descomprime ruta.js):
- days: calendarios únicos como bits base64, un bit por día desde «start» (bit 0 = start).
- patterns: perfiles de marcha únicos, en minutos relativos a la salida de origen:
  [llegada_1, salida_1, llegada_2, salida_2, …, llegada_n] (la primera salida es 0).
- trips[variante]: [[salida_origen_min, perfil, calendario, número], …]; minutos desde la medianoche
  del día de servicio (pueden pasar de 1440 en trenes que cruzan la medianoche).

    python preparar_horarios.py --national <google_transit.zip> --commuter <gtfs_renfe_cercanias.zip> \
      --catalog <tmp>/services-catalog.json [--servicios …/capas/servicios.json] [--out …/capas/horarios.json]

Copiado de manual-ferrocarriles/mapa/preparar_horarios.py (27-11-2026). Cambios: rutas, argumentos y la suspensión de OUIGO
Madrid–Andalucía, que ahora se lee de capas/cortes.json en vez de ir escrita en el código.
"""
import argparse
import base64
import csv
import hashlib
import io
import json
import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
FUENTES = ROOT / "fuentes"
VISOR = ROOT.parents[2] / "visor-ferroviario"
DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def rows(archive, name):
    with io.TextIOWrapper(archive.open(name + ".txt"), encoding="utf-8-sig") as stream:
        return [{k.strip(): (v or "").strip() for k, v in r.items() if k} for r in csv.DictReader(stream)]


def minutes(text):
    h, m, *_ = text.split(":")
    return int(h) * 60 + int(m)


def norm(text):
    """Minúsculas y sin tildes, para comparar «CÓRDOBA» (PDF de OUIGO) con «Córdoba» (cortes.json)."""
    return "".join(c for c in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(c) != "Mn")


def parse(d):
    return date(int(d[:4]), int(d[4:6]), int(d[6:]))


# Cierres que el PDF de OUIGO da en unas páginas y olvida en otras (nota ³, del 11-1 al 14-3-2027): horas en Córdoba de los
# trenes cerrados y días. Comprobados en la venta de ventas.ouigo.com el 31-12-2026 (del 5 al 15 de febrero).
CIERRES_PDF = [
    # Madrid 11:40 > Sevilla y Sevilla 15:07 > Madrid: cerrados lunes y sábados (así los da Córdoba>Sevilla y Córdoba>Madrid).
    ("LS", date(2027, 1, 11), date(2027, 3, 14), {"13:24", "13:25", "13:27", "13:28", "15:48", "15:51"}),
    # Madrid 19:05 > Málaga: cerrado martes y miércoles (así lo da Madrid>Córdoba; Córdoba>Málaga dice «todos los días»).
    ("MX", date(2027, 1, 11), date(2027, 3, 14), {"20:50", "20:53"}),
]


# Trayectos del PDF que OUIGO no vende: en Madrid hay que cambiar de tren (venta de ventas.ouigo.com, consultada el 31-12-2026,
# para el 13-1 y el 12-4 el primero, el 12-4 el segundo y el 15 y 17-1, el 5 y 7-2 y el 12-4 el tercero). El único directo desde
# Barcelona o Zaragoza a Andalucía es el Barcelona 15:47 (Zaragoza 17:28). Con ellos, dos trenes distintos se unían en uno.
NO_DIRECTOS = {("ZARAGOZA", "07:55", "CÓRDOBA"), ("ZARAGOZA", "09:19", "CÓRDOBA"), ("ZARAGOZA", "09:10", "SEVILLA")}
# Días mal leídos en el PDF. Barcelona 07:50 > Madrid circula lunes, viernes y sábados, como dice la fila de Zaragoza 09:19 y
# como se vende (11, 13 a 17-1, 9, 11, 13 y 14-2, y 11, 12 y 14-4).
DIAS_PDF = {("BARCELONA", "07:50", "MADRID"): "LVS", ("ZARAGOZA", "09:19", "MADRID"): "LVS"}


def trayectos_ouigo(fuente):
    """Trayectos del PDF (fuentes/ouigo-horario-2026-2027.json) con NO_DIRECTOS y DIAS_PDF aplicados."""
    clave = lambda r: (r["paradas"][0][0], r["paradas"][0][2], r["paradas"][-1][0])
    presentes = {clave(r) for r in fuente["trayectos"]}
    assert NO_DIRECTOS | DIAS_PDF.keys() <= presentes, ("corrección sin su fila en el PDF", (NO_DIRECTOS | DIAS_PDF.keys()) - presentes)
    return [{**r, "calendario": {**r["calendario"], "weekdays": ["LMXJVSD".index(d) for d in DIAS_PDF[clave(r)]]}} if clave(r) in DIAS_PDF else r
            for r in fuente["trayectos"] if clave(r) not in NO_DIRECTOS]


def cierres_pdf(paradas):
    """Rangos [días, desde, hasta] de CIERRES_PDF que tocan a un trayecto [ciudad, llegada, salida]."""
    horas = {h for c, *hs in paradas if c == "CÓRDOBA" for h in hs if h}
    return [({"LMXJVSD".index(d) for d in dias}, desde, hasta) for dias, desde, hasta, h in CIERRES_PDF if horas & h]


def suspensiones(cortes, operador):
    """Suspensiones de un operador (capas/cortes.json): lado cortado, fechas, trenes que siguen y corte."""
    return [([norm(n) for n in c["entre"][1]], date.fromisoformat(s["desde"]), date.fromisoformat(s["hasta"]),
             {(norm(n), h) for n, horas in s.get("salvo", {}).items() for h in horas}, c["id"])
            for c in cortes["cortes"] for s in c.get("suspensiones", []) if s["operador"] == operador]


def dias_suspendidos(paradas, lista):
    """Periodos en que no circula un trayecto [ciudad, llegada, salida]: tiene paradas en el lado cortado y ninguna es de un
    tren que sigue («salvo»: horas de llegada o salida de esos trenes en cada ciudad del lado cortado)."""
    out = []
    for lado, desde, hasta, salvo, _ in lista:
        horas = {(n, h) for c, *hs in paradas for n in lado if norm(c).startswith(n) for h in hs if h}
        if horas and not horas & salvo:
            out.append((desde, hasta))
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--national", type=Path, required=True)
    parser.add_argument("--commuter", type=Path, required=True)
    parser.add_argument("--catalog", type=Path, required=True, help="services-catalog.json de preparar_servicios.py")
    parser.add_argument("--servicios", type=Path, default=VISOR / "capas" / "servicios.json")
    parser.add_argument("--out", type=Path, default=VISOR / "capas" / "horarios.json")
    parser.add_argument("--cortes", type=Path, default=VISOR / "capas" / "cortes.json")
    args = parser.parse_args()
    FEEDS = {"renfe-national": args.national, "renfe-commuter": args.commuter}

    catalog = json.loads(args.catalog.read_text(encoding="utf-8"))
    services = json.loads(args.servicios.read_text(encoding="utf-8"))
    for kind, path in FEEDS.items():
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        assert digest == catalog["sources"][kind]["sha256"], (kind, "el GTFS no es el que generó services-catalog.json")

    wanted = {v["id"]: v for v in services["variants"] if v["source"] in FEEDS}
    trip_variant = {}
    for route in catalog["routes"]:
        if route["id"] in wanted:
            for t in route["trips"]:
                trip_variant[t["id"]] = (route["id"], t["service"], t["number"])

    # Calendarios: días concretos de cada servicio.
    weekly = {c["service_id"]: c for c in catalog["calendar"]}
    extra = defaultdict(lambda: ([], []))
    for e in catalog["exceptions"]:
        extra[e["service_id"]][0 if e["exception_type"] == "1" else 1].append(e["date"])
    used = {sid for _, sid, _ in trip_variant.values()}
    active = {}
    for sid in used:
        dates = set()
        c = weekly.get(sid)
        if c:
            d, end = parse(c["start_date"]), parse(c["end_date"])
            while d <= end:
                if c[DAYS[d.weekday()]] == "1":
                    dates.add(d)
                d += timedelta(days=1)
        add, remove = extra.get(sid, ([], []))
        dates |= {parse(x) for x in add}
        dates -= {parse(x) for x in remove}
        active[sid] = dates
    start = min(min(d) for d in active.values() if d)
    end = max(max(d) for d in active.values() if d)
    span = (end - start).days + 1
    cal_index, cal_list = {}, []

    def calendar(sid):
        return bitset(active[sid])

    def bitset(dates):
        bits = bytearray((span + 7) // 8)
        for d in dates:
            k = (d - start).days
            if 0 <= k < span:
                bits[k >> 3] |= 1 << (k & 7)
        key = base64.b64encode(bytes(bits)).decode()
        if key not in cal_index:
            cal_index[key] = len(cal_list)
            cal_list.append(key)
        return cal_index[key]

    pat_index, pat_list = {}, []
    out = defaultdict(list)
    mismatched = 0
    for kind, path in FEEDS.items():
        with ZipFile(path) as archive:
            seq = defaultdict(list)
            for r in rows(archive, "stop_times"):
                tid = kind + ":" + r["trip_id"]
                if tid in trip_variant:
                    seq[tid].append(r)
        for tid, calls in seq.items():
            vid, sid, number = trip_variant[tid]
            calls.sort(key=lambda r: int(r["stop_sequence"]))
            calls = [r for r in calls if (r.get("pickup_type", "0"), r.get("drop_off_type", "0")) != ("1", "1")]
            if len(calls) != len(wanted[vid]["calls"]) or not active[sid]:
                mismatched += len(calls) != len(wanted[vid]["calls"])
                continue
            t0 = minutes(calls[0]["departure_time"])
            profile = []
            for i, r in enumerate(calls[1:], 1):
                profile.append(minutes(r["arrival_time"]) - t0)
                if i < len(calls) - 1:
                    profile.append(minutes(r["departure_time"]) - t0)
            key = ",".join(map(str, profile))
            if key not in pat_index:
                pat_index[key] = len(pat_list)
                pat_list.append(profile)
            out[vid].append([t0, pat_index[key], calendar(sid), number if kind == "renfe-national" else None])
    for trips in out.values():
        trips.sort(key=lambda t: t[0])

    # OUIGO: trayectos origen-destino del PDF oficial (extraer_calendario_ouigo.py), cada uno con su calendario.
    ouigo = json.loads((FUENTES / "ouigo-horario-2026-2027.json").read_text(encoding="utf-8"))
    by_name = {s["name"]: sid for sid, s in services["stations"].items() if sid.startswith("renfe-national:")}
    city = {"ALBACETE": "Albacete-Los Llanos", "ALICANTE": "Alicante/Alacant-Terminal", "BARCELONA": "Barcelona-Sants",
            "CUENCA": "Cuenca-Fernando Zóbel", "CÓRDOBA": "Córdoba-Julio Anguita", "ELCHE": "Elche/Elx AV", "MURCIA": "Murcia del Carmen",
            "MÁLAGA": "Málaga María Zambrano", "SEGOVIA": "Segovia-Guiomar", "SEVILLA": "Sevilla-Santa Justa", "TARRAGONA": "Camp de Tarragona",
            "VALENCIA": "València-Joaquín Sorolla", "VALLADOLID": "Valladolid-Campo Grande", "ZARAGOZA": "Zaragoza Delicias",
            "MADRID/Atocha": "Madrid-Puerta de Atocha-Almudena Grandes", "MADRID/Chamartín": "Madrid-Chamartín-Clara Campoamor"}
    ouigo_end = date(2027, 6, 14)
    # Suspensiones de OUIGO por cortes de vía (capas/cortes.json, campo «suspensiones»): un trayecto con alguna parada
    # en el segundo lado del corte no circula entre «desde» y «hasta», salvo los trenes que se mantienen («salvo»).
    cortes = json.loads(args.cortes.read_text(encoding="utf-8")) if args.cortes.exists() else {"cortes": []}
    suspensions = suspensiones(cortes, "ouigo")
    extra = []
    for r in trayectos_ouigo(ouigo):
        c = r["calendario"]
        first = max(start, date.fromisoformat(c["start"])) if c["start"] else start
        closed = {date.fromisoformat(x) for x in c["closed"]}
        ranges = [(set(x["days"]), date.fromisoformat(x["from"]), date.fromisoformat(x["to"])) for x in c["closed_ranges"]] + cierres_pdf(r["paradas"])
        cut = dias_suspendidos(r["paradas"], suspensions)
        dates, d = set(), first
        while d <= min(ouigo_end, end):
            if (d.weekday() in c["weekdays"] and d not in closed and not any(d.weekday() in days and a <= d <= b for days, a, b in ranges)
                    and not any(a <= d <= b for a, b in cut)):
                dates.add(d)
            d += timedelta(days=1)
        if not dates:
            continue
        sids = [by_name[city["MADRID/" + r["estacion_madrid"]] if p[0] == "MADRID" else city[p[0]]] for p in r["paradas"]]
        t0 = minutes(r["paradas"][0][2])
        profile = []
        for i, (_, arr, dep) in enumerate(r["paradas"][1:], 1):
            profile.append(minutes(arr) - t0)
            if i < len(r["paradas"]) - 1:
                profile.append(minutes(dep) - t0)
        key = ",".join(map(str, profile))
        if key not in pat_index:
            pat_index[key] = len(pat_list)
            pat_list.append(profile)
        extra.append([sids, t0, pat_index[key], bitset(dates), 1 if r.get("madrid_por_corredor") else 0])
    payload = {"meta": {"start": start.isoformat(), "end": end.isoformat(),
                        "sources": {**{k: catalog["sources"][k]["edition"] for k in FEEDS}, "ouigo": "PDF oficial «Horarios OUIGO 2026-2027», válido hasta el 14-06-2027"},
                        "ouigo_end": ouigo_end.isoformat(),
                        "note": "Horas de los GTFS oficiales de Renfe (AV/LD/MD y Cercanías) y del PDF oficial de OUIGO (trayectos origen-destino con sus días"
                                + "".join(("; con menos trenes por el corte " if salvo else "; sin trenes por el corte ") + i + " del " + a.strftime("%d-%m-%Y") + " al " + b.strftime("%d-%m-%Y")
                                          for _, a, b, salvo, i in suspensions) + ", según capas/cortes.json)."},
               "days": cal_list, "patterns": pat_list, "trips": out, "ouigo": extra}
    target = args.out
    target.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total = sum(len(t) for t in out.values())
    print(len(out), "variantes con horario de", len(wanted), "·", total, "trenes ·", len(pat_list), "perfiles ·",
          len(cal_list), "calendarios ·", start, "a", end, "· sin cuadrar", mismatched, "· OUIGO", len(extra), "trayectos ·", target.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
