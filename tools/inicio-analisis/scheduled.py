"""Oferta sin Cercanías: trenes comerciales únicos, permisos y horas por sentido."""
import csv
import datetime as dt
import io
import json
import math
import re
import zipfile
from collections import Counter, defaultdict

REGIONAL_CAT = {'R11', 'R13', 'R14', 'R15', 'R16', 'R17'}
FAMILY = {'AVE': 'Alta velocidad', 'AVE EUROMED': 'Alta velocidad', 'AVLO': 'Alta velocidad',
          'AVANT': 'Avant', 'AVANT EXP': 'Avant', 'INTERCITY': 'Intercity', 'ALVIA': 'Intercity',
          'REGIONAL': 'Regional', 'MD': 'Regional', 'iryo': 'Alta velocidad', 'OUIGO': 'Alta velocidad'}
ALIASES = {'37700': '37300'}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def minute(value):
    if not value:
        return None
    hours, minutes, *_ = value.strip().split(':')
    return int(hours) * 60 + int(minutes)


def meters(a, b):
    k = math.cos((a[1] + b[1]) * math.pi / 360)
    return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111320


def table(archive, name):
    path = next((p for p in archive.namelist() if p.endswith(name + '.txt')), None)
    if not path:
        return iter(())
    reader = csv.DictReader(io.TextIOWrapper(archive.open(path), encoding='utf-8-sig'))
    reader.fieldnames = [name.strip() for name in reader.fieldnames]
    return ({key: value.strip() for key, value in row.items()} for row in reader)


def services(archive, dates):
    result = defaultdict(set)
    days = [(day, dt.date.fromisoformat(day)) for day in dates]
    weekday = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    for row in table(archive, 'calendar'):
        for day, date in days:
            if row['start_date'] <= day.replace('-', '') <= row['end_date'] and row.get(weekday[date.weekday()]) == '1':
                result[row['service_id']].add(day)
    for row in table(archive, 'calendar_dates'):
        day = row['date'][:4] + '-' + row['date'][4:6] + '-' + row['date'][6:8]
        if day in dates:
            if row['exception_type'] == '1':
                result[row['service_id']].add(day)
            else:
                result[row['service_id']].discard(day)
    return result


def reference_week(cache, today, weeks=6):
    """Primera semana completa (lunes a domingo), desde la de «today», que cubren TODOS los GTFS.

    Un GTFS recién publicado puede empezar a mitad de semana y dejar días con unos pocos servicios sueltos
    (el de Renfe del 10-12-2026 daba 8 Intercity el miércoles 9 frente a ~150 el resto). Un día cuenta como
    cubierto si tiene al menos la mitad de los viajes de la mediana de los días con servicio del periodo."""
    monday = today - dt.timedelta(days=today.weekday())
    span = [(monday + dt.timedelta(days=n)).isoformat() for n in range(7 * weeks)]
    covered = set(span)
    for source in ('renfe', 'cercanias', 'iryo'):
        archive = zipfile.ZipFile(cache / (source + '-gtfs.zip'))
        active = services(archive, span)
        per_day = defaultdict(int)
        for trip in table(archive, 'trips'):
            for day in active.get(trip['service_id'], ()):
                per_day[day] += 1
        archive.close()
        counts = sorted(v for v in per_day.values() if v)
        if not counts:
            raise SystemExit(f'El GTFS de {source} no tiene servicios entre {span[0]} y {span[-1]}')
        floor = counts[len(counts) // 2] / 2
        covered &= {day for day in span if per_day[day] >= floor}
    for w in range(weeks):
        days = span[7 * w:7 * w + 7]
        if all(day in covered for day in days):
            return days
    raise SystemExit('No hay ninguna semana completa cubierta por todos los GTFS')


def connections(calls, capital_of):
    """Un tren cuenta una vez por par ordenado, aunque pare dos veces en una capital."""
    return {pair: span[0] for pair, span in connection_spans(calls, capital_of).items()}


def connection_spans(calls, capital_of):
    """Como connections, pero con la posición de subida y de bajada: (minutos, i, j)."""
    pairs = {}
    for i, start in enumerate(calls):
        a = capital_of.get(start['code'])
        if not a or not start['board'] or start['dep'] is None:
            continue
        for j, end in enumerate(calls[i + 1:], i + 1):
            b = capital_of.get(end['code'])
            if not b or a == b or not end['alight'] or end['arr'] is None:
                continue
            duration = end['arr'] - start['dep']
            if duration > 0 and ((a, b) not in pairs or duration < pairs[a, b][0]):
                pairs[a, b] = duration, i, j
    return pairs


def deduplicate(trains, date):
    exact, by_number = {}, defaultdict(list)
    for train in trains:
        if date not in train['days']:
            continue
        signature = json.dumps([train['operator'], train['number'], [[c['code'], c['arr'], c['dep'], c['board'], c['alight']] for c in train['calls']]])
        exact.setdefault(signature, train)
    values = list(exact.values())
    parent = list(range(len(values)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i, train in enumerate(values):
        if train['number']:
            by_number[train['operator'], train['number']].append(i)
    for indices in by_number.values():
        for at, i in enumerate(indices):
            left = [(c['code'], c['dep'] if c['dep'] is not None else c['arr']) for c in values[i]['calls']]
            for j in indices[at + 1:]:
                right = [(c['code'], c['dep'] if c['dep'] is not None else c['arr']) for c in values[j]['calls']]
                shared = set(left) & set(right)
                # Dos paradas y horas coincidentes, en el mismo orden: no basta
                # reutilizar un número ni coincidir en una estación de enlace.
                if len({code for code, _ in shared}) >= 2 and [x for x in left if x in shared] == [x for x in right if x in shared]:
                    parent[find(j)] = find(i)
    groups = defaultdict(list)
    for i, train in enumerate(values):
        groups[find(i)].append(train)
    return list(groups.values())


def build(root, cache, dates):
    caps = [dict(x) for x in read_json(root / 'visor-ferroviario/capas/poblacion.json')['units'] if x.get('kind') == 'capital']
    for code, name, province, coord in [('07040', 'Palma', 'Illes Balears', [2.6502, 39.5696]),
                                        ('35016', 'Las Palmas de Gran Canaria', 'Las Palmas', [-15.4314, 28.1248]),
                                        ('38038', 'Santa Cruz de Tenerife', 'Santa Cruz de Tenerife', [-16.2518, 28.4636])]:
        caps.append({'id': 'capital:' + code, 'name': name, 'province': province, 'coordinates': coord})
    assert len(caps) == 50 and len({c['id'] for c in caps}) == 50
    cap_names = {c['id']: c['name'] for c in caps}
    national_stations = read_json(root / 'visor-ferroviario/capas/rutas.json')['estaciones']
    spanish_codes = {ALIASES.get(s['k'], s['k']) for s in national_stations if s.get('ca') and s['ca'] != 'Fuera de España'}
    madrid = next(c['id'] for c in caps if c['name'] == 'Madrid')
    nuclei = {n['id'].removeprefix('renfe-'): n['name'] for n in read_json(root / 'visor-ferroviario/transit-catalog.json')['networks'] if n['id'].startswith('renfe-')}
    stations, trains, route_list, route_indices = {}, [], [], {}
    live = {'national': {}, 'nationalExact': {}, 'commuter': {}, 'routes': route_list, 'stops': {}}

    def route_index(info):
        key = json.dumps(info, sort_keys=True)
        if key not in route_indices:
            route_indices[key] = len(route_list)
            route_list.append(info)
        return route_indices[key]

    for source, operator in [('renfe', 'Renfe'), ('cercanias', 'Renfe'), ('iryo', 'iryo')]:
        print('Horario:', source, flush=True)
        archive = zipfile.ZipFile(cache / (source + '-gtfs.zip'))
        routes = {r['route_id']: r for r in table(archive, 'routes')}
        stops = {r['stop_id']: r for r in table(archive, 'stops')}
        for code, station in stops.items():
            canonical = ALIASES.get(code, code)
            if station.get('stop_lat') and station.get('stop_lon'):
                stations.setdefault(canonical, {'id': canonical, 'name': station['stop_name'], 'coord': [float(station['stop_lon']), float(station['stop_lat'])]})
            live['stops'].setdefault(canonical, station['stop_name'])
        calendars = services(archive, dates)
        first = dt.date.fromisoformat(dates[0]) - dt.timedelta(days=7)
        live_dates = [(first + dt.timedelta(days=n)).isoformat() for n in range(14)]
        live_calendars = services(archive, live_dates)
        all_trips = list(table(archive, 'trips'))
        selected, info_by_trip = {}, {}
        for trip in all_trips:
            route = routes.get(trip['route_id'])
            if not route:
                continue
            brand = route.get('route_short_name', '')
            nucleus = route['route_id'][:2]
            bus = route.get('route_type') == '3'
            if source == 'cercanias':
                family = 'Autobús sustitutivo' if bus else 'Regional' if nucleus == '51' and brand in REGIONAL_CAT else 'Cercanías'
                info = {'family': family, 'product': brand, 'line': brand + ' · ' + nuclei.get(nucleus, 'Red de Cercanías'), 'operator': operator}
                number = trip.get('trip_short_name') or (trip.get('block_id', '')[-5:] if re.search(r'\d{5}$', trip.get('block_id', '')) else None)
                if live_calendars[trip['service_id']]:
                    live['commuter'][trip['trip_id']] = [route_index(info), number]
            else:
                family = 'Alta velocidad' if source == 'iryo' else FAMILY.get(brand.upper(), 'Otros servicios')
            if bus or brand.upper() == 'CHARTER':
                continue
            info_by_trip[trip['trip_id']] = {'operator': operator, 'family': family, 'product': 'iryo' if source == 'iryo' else brand}
            if family != 'Cercanías' and calendars[trip['service_id']]:
                selected[trip['trip_id']] = trip
        # El GTFS de Cercanías se recorre sin materializar millones de filas.
        calls_by_trip = defaultdict(list)
        member = next(p for p in archive.namelist() if p.endswith('stop_times.txt'))
        reader = csv.reader(io.TextIOWrapper(archive.open(member), encoding='utf-8-sig'))
        header = [s.strip() for s in next(reader)]
        column = {key: header.index(key) for key in ['trip_id', 'stop_id', 'stop_sequence', 'arrival_time', 'departure_time', 'pickup_type', 'drop_off_type'] if key in header}
        wanted = set(info_by_trip) if source == 'renfe' else set(selected)
        for row in reader:
            tid = row[column['trip_id']].strip()
            if tid not in wanted:
                continue
            pickup = row[column['pickup_type']].strip() if 'pickup_type' in column else '0'
            dropoff = row[column['drop_off_type']].strip() if 'drop_off_type' in column else '0'
            if pickup == dropoff == '1':
                continue
            code = row[column['stop_id']].strip()
            calls_by_trip[tid].append({'code': ALIASES.get(code, code), 'seq': int(row[column['stop_sequence']]),
                                       'arr': minute(row[column['arrival_time']]), 'dep': minute(row[column['departure_time']]),
                                       'board': pickup != '1', 'alight': dropoff != '1'})
        for trip in all_trips:
            tid = trip['trip_id']
            if tid not in info_by_trip:
                continue
            calls = sorted(calls_by_trip.get(tid, []), key=lambda c: c['seq'])
            if len(calls) < 2:
                continue
            info = info_by_trip[tid]
            if source == 'renfe':
                names = [stations.get(calls[k]['code'], {}).get('name', calls[k]['code']) for k in (0, -1)]
                line = ' — '.join(sorted(names))
                prefix = re.split(r'\d{4}-\d{2}-\d{2}', tid)[0]
                meta = [route_index({**info, 'line': line}), trip.get('trip_short_name') or None]
                live['nationalExact'][tid] = meta
                if prefix in live['national'] and live['national'][prefix] != meta:
                    live['national'][prefix] = None  # Solo se conciliará por fecha exacta.
                elif prefix not in live['national']:
                    live['national'][prefix] = meta
            if tid in selected:
                number = trip.get('trip_short_name') or (trip.get('block_id', '')[-5:] if source == 'cercanias' and re.search(r'\d{5}$', trip.get('block_id', '')) else None)
                trains.append({**info, 'source': source, 'number': number,
                               'calls': calls, 'days': calendars[trip['service_id']]})
        archive.close()

    for trip in read_json(cache / 'ouigo.json'):
        if not any(day in dates for day in trip['days']):
            continue
        trains.append({'source': 'ouigo', 'operator': 'OUIGO', 'product': 'OUIGO', 'family': 'Alta velocidad', 'number': None,
                       'days': set(trip['days']) & set(dates), 'calls': [{'code': ALIASES.get(code, code), 'arr': at, 'dep': at, 'board': True, 'alight': True}
                                                                   for code, at in zip(trip['stops'], trip['times'])]})
    # Mismo criterio territorial que el visor: terminal asociada a la capital
    # más próxima a un máximo de 12 km, incluyendo terminales AV periféricas.
    capital_of = {}
    for code, station in stations.items():
        cap = min(caps, key=lambda cap: meters(station['coord'], cap['coordinates']))
        if meters(station['coord'], cap['coordinates']) <= 12000:
            capital_of[code] = cap['id']
    by_day = {}
    # Paradas intermedias de cada conexión entre capitales en la semana: patrón más frecuente (orden de pair[0] a pair[1]).
    via_counts = defaultdict(Counter)
    for date in dates:
        unique = deduplicate(trains, date)
        station_counts, pair_counts, fastest = {}, defaultdict(lambda: [0, 0, 0, 0]), {}
        # Salidas por hora en el origen de cada circulación (deduplicada), por tipo de servicio.
        hours = defaultdict(lambda: [0] * 24)
        for group in unique:
            av = any(train['family'] in {'Alta velocidad', 'Avant'} for train in group)
            first = min((train for train in group if train['calls']), key=lambda t: t['calls'][0]['dep'] if t['calls'][0]['dep'] is not None else math.inf, default=None)
            if first is not None and first['calls'][0]['dep'] is not None:
                hours[first['family']][int(first['calls'][0]['dep'] // 60) % 24] += 1
            for code in {c['code'] for train in group for c in train['calls']}:
                if code not in spanish_codes:
                    continue
                station = stations.get(code)
                if not station:
                    continue
                row = station_counts.setdefault(code, {'id': code, 'name': station['name'], 'capital': capital_of.get(code), 'trains': 0, 'av': 0, 'operators': set()})
                row['trains'] += 1; row['av'] += int(av); row['operators'].update(train['operator'] for train in group)
            pairs = {}
            for train in group:
                for pair, (duration, i, j) in connection_spans(train['calls'], capital_of).items():
                    if pair not in pairs or duration < pairs[pair][0]:
                        pairs[pair] = duration, train, i, j
            for (a, b), (duration, train, i, j) in pairs.items():
                pair = tuple(sorted([a, b]))
                names = [stations[c['code']]['name'] for c in train['calls'][i + 1:j] if c['code'] in stations]
                via_counts[pair][tuple(names if a == pair[0] else names[::-1])] += 1
                counts = pair_counts[pair]
                counts[0] += 1; counts[1] += int(av); counts[2 if a == pair[0] else 3] += 1
                if (a, b) not in fastest or duration < fastest[a, b]['minutes']:
                    fastest[a, b] = {'minutes': duration, 'product': train['product'], 'operator': train['operator']}
        links = [{'a': a, 'b': b, 'from': cap_names[a], 'to': cap_names[b], 'trains': n, 'av': av, 'forward': f, 'reverse': r}
                 for (a, b), (n, av, f, r) in pair_counts.items()]
        from_madrid = []
        for capital in caps:
            if capital['id'] == madrid:
                continue
            a, b = sorted([madrid, capital['id']])
            counts = pair_counts.get((a, b), [0, 0, 0, 0])
            from_madrid.append({'id': capital['id'], 'name': capital['name'], 'trains': counts[0], 'av': counts[1],
                                'outbound': counts[2 if madrid == a else 3], 'inbound': counts[3 if madrid == a else 2],
                                'fastest': fastest.get((madrid, capital['id']))})
        station_rows = [{**s, 'operators': sorted(s['operators'])} for s in station_counts.values()]
        by_day[date] = {'stations': sorted(station_rows, key=lambda r: (-r['trains'], r['name'])),
                        'connections': sorted(links, key=lambda r: (-r['trains'], r['from'], r['to'])),
                        'madrid': sorted(from_madrid, key=lambda r: (r['fastest']['minutes'] if r['fastest'] else math.inf, r['name'])),
                        'trains': len(unique), 'hours': dict(sorted(hours.items()))}
        print(date, len(unique), 'circulaciones deduplicadas', flush=True)
    via = {}
    for (a, b), patterns in via_counts.items():
        stops, n = patterns.most_common(1)[0]
        via['|'.join(sorted([cap_names[a], cap_names[b]]))] = {'from': cap_names[a], 'stops': list(stops), 'trains': n,
                                                                 'total': sum(patterns.values()), 'patterns': len(patterns)}
    return {'dates': dates, 'capitals': len(caps), 'days': by_day, 'via': via}, live


def summarize_week(offer):
    """Resumen semanal para el archivo: sumas de los siete días por estación y por conexión entre capitales."""
    stations, links, hours = {}, {}, {}
    for day in offer['dates']:
        data = offer['days'][day]
        for row in data['stations']:
            s = stations.setdefault(row['id'], [row['id'], row['name'], 0, 0])
            s[2] += row['trains']; s[3] += row['av']
        for row in data['connections']:
            c = links.setdefault((row['from'], row['to']), [row['from'], row['to'], 0, 0, 0, 0])
            c[2] += row['trains']; c[3] += row['av']; c[4] += row['forward']; c[5] += row['reverse']
        for family, values in (data.get('hours') or {}).items():
            h = hours.setdefault(family, [0] * 24)
            for i, v in enumerate(values):
                h[i] += v
    return {'week': offer['dates'][0], 'days': len(offer['dates']), 'trains': [offer['days'][d]['trains'] for d in offer['dates']],
            'stations': sorted(stations.values(), key=lambda r: (-r[2], r[1])),
            'connections': sorted(links.values(), key=lambda r: (-r[2], r[0], r[1])), 'hours': hours or None}


def update_archive(path, offer):
    """Añade o sustituye la semana de la edición en el archivo (JSON con todas las semanas publicadas)."""
    archive = read_json(path) if path.exists() else {'version': 1, 'weeks': []}
    week = summarize_week(offer)
    archive['weeks'] = sorted([w for w in archive['weeks'] if w['week'] != week['week']] + [week], key=lambda w: w['week'])
    path.write_text(json.dumps(archive, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    return archive['weeks']
