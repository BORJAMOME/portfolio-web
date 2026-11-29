"""Ayudante de tools/visor/test-gtfs-reglas.mjs: aplica las reglas Python (calendario.py) a un GTFS y escribe JSON.

    python reglas_helper.py build <spec.json> <salida.zip>     # GTFS sintético (solo pruebas)
    python reglas_helper.py rules <gtfs.zip> [trip_short_name]  # fechas efectivas, minutos y paradas comerciales
"""
import csv
import io
import json
import sys
import zipfile
from collections import defaultdict

import calendario


def build(spec_path, out):
    spec = json.loads(open(spec_path, encoding="utf-8").read())
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, rows in spec.items():
            buf = io.StringIO()
            w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()), lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
            z.writestr(name + ".txt", buf.getvalue())


def read(z, name):
    if name + ".txt" not in z.namelist():
        return []
    return [calendario.clean(r) for r in csv.DictReader(io.TextIOWrapper(z.open(name + ".txt"), encoding="utf-8-sig"))]


def rules(path, number=None):
    with zipfile.ZipFile(path) as z:
        dates = calendario.active_dates(read(z, "calendar"), read(z, "calendar_dates"))
        trips = {t["trip_id"].strip(): t for t in read(z, "trips")}
        wanted = {k for k, t in trips.items() if number is None or (t.get("trip_short_name") or "").strip() == number}
        seqs = defaultdict(list)
        for row in read(z, "stop_times"):
            if row["trip_id"].strip() in wanted:
                seqs[row["trip_id"].strip()].append(row)
    out = {"dates": {k: sorted(v) for k, v in dates.items()} if number is None else {}, "trips": {}}
    for tid, seq in seqs.items():
        seq.sort(key=lambda r: int(r["stop_sequence"]))
        calls, via = calendario.commercial(seq)
        out["trips"][tid] = {
            "calls": [[c["stop_id"].strip(), c["board"], c["alight"]] for c in calls],
            "via": [r["stop_id"].strip() for r in via],
            "minutes": [calendario.minutes(r.get("departure_time") or r.get("arrival_time")) for r in seq],
            "validity": calendario.validity({trips[tid]["service_id"].strip()}, dates),
        }
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    if sys.argv[1] == "numbers":
        print(json.dumps(calendario.public_numbers(json.loads(sys.argv[2]))))
    elif sys.argv[1] == "build":
        build(sys.argv[2], sys.argv[3])
    else:
        rules(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
