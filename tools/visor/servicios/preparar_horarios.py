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


# Correcciones del horario de OUIGO (fuentes/ouigo-horario-2026-2027.json), contrastadas con la venta de ventas.ouigo.com el
# 31-12-2026. Un trayecto se identifica por (origen, hora de salida, destino).
#
# Trenes que no circulan ciertos días en un periodo: días, desde, hasta y horas de llegada o salida que solo tiene ese tren en
# cada ciudad. Se cierra todo trayecto que pase por alguna de ellas.
INVIERNO, HASTA_MARZO = (date(2027, 1, 11), date(2027, 2, 28)), (date(2027, 1, 11), date(2027, 3, 14))
CIERRES_PDF = [
    # Nota ³ del PDF, que falta en algunas páginas. Vendido así del 5 al 15 de febrero.
    # Madrid 11:40 > Sevilla y Sevilla 15:07 > Madrid: lunes y sábados (así los da Córdoba>Sevilla y Córdoba>Madrid).
    ("LS", *HASTA_MARZO, {"CÓRDOBA": {"13:24", "13:25", "13:27", "13:28", "15:48", "15:51"}}),
    # Madrid 19:05 > Málaga: martes y miércoles (así lo da Madrid>Córdoba; Córdoba>Málaga dice «todos los días»).
    ("MX", *HASTA_MARZO, {"CÓRDOBA": {"20:50", "20:53"}}),
    # La nota ³ del tren Madrid 17:15 > Murcia y su vuelta se aplica en la venta a Valladolid 12:57 > Madrid 14:15 > Alicante, a su
    # vuelta y al Madrid 10:45 > Valladolid (el que viene de Murcia acaba en Madrid). Consultado el 12 y 13-1, 16-2, y 2, 3, 9 y 10-3;
    # el 17-3 y el 14-4 ya circulan.
    ("MX", *HASTA_MARZO, {"VALLADOLID": {"12:57"}, "SEGOVIA": {"13:29", "13:32"}, "MADRID": {"13:57", "14:15"}, "CUENCA": {"15:16", "15:19"},
                          "ALBACETE": {"15:51", "15:54"}, "ALICANTE": {"16:44"}}),
    ("MX", *HASTA_MARZO, {"ALICANTE": {"17:57"}, "CUENCA": {"19:20", "19:23"}, "MADRID": {"20:26"}}),
    ("MX", *HASTA_MARZO, {"MADRID": {"10:45"}, "SEGOVIA": {"11:12", "11:15"}, "VALLADOLID": {"11:47"}}),
    # No están en el PDF. Miércoles sin Madrid 08:32 > Valladolid 10:55 > Madrid 12:15 > Valencia 14:57 > Madrid: el calendario de
    # venta no ofrece Valladolid ni Segovia ningún miércoles del 13-1 al 24-2 y el 3-3 ya sí.
    ("X", *INVIERNO, {"MADRID": {"08:32"}, "SEGOVIA": {"08:57", "09:00"}, "VALLADOLID": {"09:33"}}),
    ("X", *INVIERNO, {"VALLADOLID": {"10:55"}, "SEGOVIA": {"11:27", "11:30"}, "MADRID": {"11:55", "12:15"}, "VALENCIA": {"14:09"}}),
    ("X", *INVIERNO, {"VALENCIA": {"14:57"}, "MADRID": {"16:53"}}),
    # Sábados sin Madrid 17:15 > Murcia 21:00 > Madrid: no se vende el 16-1 ni el 13, 20 y 27-2; el 9-1 y el 6, 13 y 20-3, sí.
    ("S", *INVIERNO, {"MADRID": {"17:15"}, "ELCHE": {"19:36", "19:39"}, "MURCIA": {"20:03"}}),
    ("S", *INVIERNO, {"MURCIA": {"21:00"}, "ELCHE": {"21:21", "21:24"}, "ALBACETE": {"22:13", "22:16"}, "MADRID": {"23:48"}}),
]
# Trayectos del Madrid 17:15 > Murcia y su vuelta que llevan en el PDF la nota ³ (martes y miércoles) y se venden esos días.
SIN_NOTA = {("MADRID", "17:15", "MURCIA"), ("ALBACETE", "18:48", "ELCHE"), ("ALBACETE", "18:48", "MURCIA"),
            ("MURCIA", "21:00", "ALBACETE"), ("ALBACETE", "22:16", "MADRID")}
# Trayectos del PDF que no se venden: en Madrid hay que cambiar de tren (consultado para el 13-1 y el 12-4 el primero, el 12-4 el
# segundo y el 15 y 17-1, el 5 y 7-2 y el 12-4 el tercero). El único directo desde Barcelona o Zaragoza a Andalucía es el
# Barcelona 15:47 (Zaragoza 17:28). Con ellos, dos trenes distintos se unían en uno.
NO_DIRECTOS = {("ZARAGOZA", "07:55", "CÓRDOBA"), ("ZARAGOZA", "09:19", "CÓRDOBA"), ("ZARAGOZA", "09:10", "SEVILLA")}
# Días de la semana distintos de los del PDF o de su lectura.
DIAS_PDF = {
    # Como dice la fila de Zaragoza 09:19 y como se vende (11, 13 a 17-1, 9, 11, 13 y 14-2, y 11, 12 y 14-4).
    ("BARCELONA", "07:50", "MADRID"): "LVS", ("ZARAGOZA", "09:19", "MADRID"): "LVS",
    # El PDF da también el sábado (y el jueves, a la vuelta): no se venden el 14 y 16-1 ni el 15 y 17-4, ni la vuelta el 7 y 9-1, 11-2
    # y 18 y 20-3.
    ("MADRID", "13:15", "VALENCIA"): "VD", ("VALENCIA", "15:57", "MADRID"): "VD",
}
# Horas mal impresas. Madrid > Valencia 07:15 (p. 16): Cuenca «08:17→08.20», con punto.
PARADAS_PDF = {("MADRID", "07:15", "VALENCIA"): [["MADRID", None, "07:15"], ["CUENCA", "08:17", "08:20"], ["VALENCIA", "09:16", None]]}
_DIARIO = {"weekdays": [0, 1, 2, 3, 4, 5, 6], "closed": [], "closed_ranges": [], "start": None}
# Filas del PDF que el lector descarta porque tienen horas imposibles; las buenas son las de los demás trayectos del mismo tren.
FILAS_PDF = [
    # p. 14 · «Cuenca 17:45→17:48 · Albacete 17:45→17:48»: no para en Cuenca y pasa por Albacete a las 18:45→18:48.
    {"paradas": [["MADRID", None, "17:15"], ["ALBACETE", "18:45", "18:48"], ["ELCHE", "19:36", None]], "estacion_madrid": "Chamartín", "calendario": _DIARIO},
    # p. 11 · «Albacete 22:23→22:16»: llega a las 22:13. Cerrada el 24 y el 31-12.
    {"paradas": [["ELCHE", None, "21:24"], ["ALBACETE", "22:13", "22:16"], ["MADRID", "23:48", None]], "estacion_madrid": "Chamartín",
     "calendario": {**_DIARIO, "closed": ["2026-12-24", "2026-12-31"]}},
    # p. 12 · «Madrid 10:23→11:15»: sale a las 10:45. Cerrada el 25-12 y el 1-1.
    {"paradas": [["ELCHE", None, "07:03"], ["ALICANTE", "07:23", "07:51"], ["ALBACETE", "08:39", "08:42"], ["CUENCA", "09:16", "09:19"],
                 ["MADRID", "10:23", "10:45"], ["SEGOVIA", "11:12", None]], "estacion_madrid": "Chamartín",
     "calendario": {**_DIARIO, "closed": ["2026-12-25", "2027-01-01"]}},
    # p. 27 · «Madrid 11:19→11:55»: es 19:19→19:55. Desde el 13-12.
    {"paradas": [["ZARAGOZA", None, "17:28"], ["MADRID", "19:19", "19:55"], ["CÓRDOBA", "21:39", None]], "estacion_madrid": "Atocha",
     "calendario": {**_DIARIO, "start": "2026-12-13"}},
]


def trayectos_ouigo(fuente):
    """Trayectos del PDF (fuentes/ouigo-horario-2026-2027.json) con las correcciones de arriba, salvo los cierres (cierres_pdf)."""
    clave = lambda r: (r["paradas"][0][0], r["paradas"][0][2], r["paradas"][-1][0])
    presentes, corregidos = {clave(r) for r in fuente["trayectos"]}, NO_DIRECTOS | SIN_NOTA | DIAS_PDF.keys() | PARADAS_PDF.keys()
    assert corregidos <= presentes, ("corrección sin su fila en el PDF", corregidos - presentes)
    assert not presentes & {clave(r) for r in FILAS_PDF}, "una fila de FILAS_PDF ya está en el PDF"
    out = []
    for r in fuente["trayectos"]:
        k, c = clave(r), dict(r["calendario"])
        if k in NO_DIRECTOS:
            continue
        if k in DIAS_PDF:
            c["weekdays"] = ["LMXJVSD".index(d) for d in DIAS_PDF[k]]
        if k in SIN_NOTA:
            c["closed_ranges"] = []
        out.append({**r, "calendario": c, "paradas": PARADAS_PDF.get(k, r["paradas"])})
    return out + FILAS_PDF


def cierres_pdf(paradas):
    """Rangos [días, desde, hasta] de CIERRES_PDF que tocan a un trayecto [ciudad, llegada, salida]."""
    return [({"LMXJVSD".index(d) for d in dias}, desde, hasta) for dias, desde, hasta, tren in CIERRES_PDF
            if any(h in tren.get(c, ()) for c, *hs in paradas for h in hs if h)]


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
