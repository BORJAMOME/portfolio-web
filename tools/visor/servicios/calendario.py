"""Calendario efectivo y paradas comerciales de un GTFS (especificación v3, sección 7; A15 y A16).

Mismas reglas que tools/rutas/gtfs.mjs (serviceDays, minutes, commercial); tools/visor/test-gtfs-reglas.mjs
comprueba que Python y Node dan el mismo resultado con el mismo fichero.
- calendar y calendar_dates: el patrón semanal entre start_date y end_date, más las altas (exception_type 1)
  y menos las bajas (2). Un feed sin calendar se programa solo con calendar_dates.
- Las fechas son días de servicio (fecha local de la fuente); una hora 25:10 pertenece a ese día de servicio.
- pickup_type/drop_off_type: 1/1 es un paso sin parada comercial; 1/0 solo bajada; 0/1 solo subida.
"""
from datetime import date, timedelta

def clean(row):
    """Normaliza los espacios exteriores de cabeceras y celdas (Renfe los publica); no inventa valores vacíos."""
    return {str(k).strip(): (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k is not None}


WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def _d(s):
    s = str(s).strip()
    return date(int(s[:4]), int(s[4:6]), int(s[6:8]))


def active_dates(calendars, exceptions):
    """{service_id: set(fechas ISO)} a partir de calendar (puede faltar) y calendar_dates."""
    out = {}
    for c in map(clean, calendars or []):
        sid = c["service_id"].strip()
        days = out.setdefault(sid, set())
        d, end = _d(c["start_date"]), _d(c["end_date"])
        while d <= end:
            if str(c.get(WEEKDAYS[d.weekday()], "0")).strip() == "1":
                days.add(d.isoformat())
            d += timedelta(days=1)
    for e in map(clean, exceptions or []):
        sid = e["service_id"].strip()
        days = out.setdefault(sid, set())
        iso = _d(e["date"]).isoformat()
        kind = str(e.get("exception_type", "")).strip()
        if kind == "1":
            days.add(iso)
        elif kind == "2":
            days.discard(iso)
    return out


def minutes(t):
    """Minutos desde el inicio del día de servicio; admite horas de 24 o más (25:10 → 1510)."""
    if not t or not str(t).strip():
        return None
    h, m = str(t).strip().split(":")[:2]
    return int(h) * 60 + int(m)


def commercial(sequence):
    """Separa una secuencia ordenada de stop_times en paradas comerciales (con board/alight) y pasos 1/1."""
    calls, via = [], []
    for row in map(clean, sequence):
        pu = (str(row.get("pickup_type", "0")).strip() or "0")
        do = (str(row.get("drop_off_type", "0")).strip() or "0")
        if pu == "1" and do == "1":
            via.append(row)
            continue
        calls.append({**row, "board": pu != "1", "alight": do != "1"})
    return calls, via


def direct(calls, i, j):
    """Conexión directa: subir en el origen i y bajar en el destino j, en ese orden."""
    return i < j and calls[i]["board"] and calls[j]["alight"]


def validity(service_ids, dates_by_service):
    """Vigencia de un conjunto de servicios: primera y última fecha efectivas, días de la semana y número de días."""
    dates = set()
    for sid in service_ids:
        dates |= dates_by_service.get(sid, set())
    if not dates:
        return None
    ordered = sorted(dates)
    weekdays = {date.fromisoformat(x).weekday() for x in ordered}
    return {"from": ordered[0], "to": ordered[-1], "weekdays": len(weekdays), "days": len(ordered)}


def public_numbers(trips):
    """Números comerciales completos, como texto y con sus ceros; los trenes sin número público se cuentan aparte."""
    numbers = sorted({str(t["number"]).strip() for t in trips if t.get("number") and str(t["number"]).strip()})
    return numbers, sum(1 for t in trips if not (t.get("number") and str(t["number"]).strip()))
