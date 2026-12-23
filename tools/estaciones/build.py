"""Catálogo de viajeros: horarios publicados + datos estructurados verificables.

No descarga al construir. Las entradas se conservan en .cache/estaciones/.
No utiliza una suma de inventarios de infraestructura como censo de servicio.
"""
import csv
import datetime as dt
import difflib
import html
import hashlib
import io
import json
import math
import re
import sys
import unicodedata
import urllib.parse
import zipfile
from collections import defaultdict
from pathlib import Path

from oferta import ALIASES, state_schedules

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/estaciones'
# Paradas de Wikidata que no dan servicio: propuestas sin construir (P5817 = Q811683) o cerradas, revisadas el 21/12/2026.
# «Santa Justa» es de la línea 2 del Metro de Sevilla (en estudios: Junta de Andalucía, expediente 662669) y «Errekalde» de la
# línea 4 de Bilbao (obras previstas para finales de 2027: Gobierno Vasco, 21/04/2026).
NOT_IN_SERVICE = {('Santa Justa', 'Metro'), ('Estación de Plaza de España (Metro de Sevilla)', 'Metro'), ('Errekalde', 'Metro'),
                  ('Estación de Irala', 'Metro'), ('Sarratu', 'Metro'), ('Zabalburuko geltokia (Bilboko metroa)', 'Metro'),
                  ('Estación de Balmes', 'Tranvía'), ('Estación de La Farinera', 'Tranvía')}
# Línea Guadalajara-Plasencia de Jalón: paradas del plan por carretera de Renfe, de Yunquera a Grisén. Ni Guadalajara ni
# Calatayud, que conservan otros trenes. El GTFS las marca como tren y deja de traerlas el 06/01/2027: por eso van en KEEP.
JALON = {'adif:' + code for code in (
    '70202 70204 70207 70208 70209 70210 70300 70302 70400 70401 70403 70404 70405 70500 70501 70502 70503 70504 70505 '
    '70602 70603 70604 70605 70606 70607 70700 70701 70702 70703 70704 70705 70706').split()}
# Ramal de Soria: mismo corte y misma fecha; Renfe hace todo el trayecto Soria-Madrid por carretera.
SORIA = {'adif:82100', 'adif:84101', 'adif:84103', 'adif:84104'}
# Línea Zaragoza-Teruel-Sagunto (códigos 67xxx): sin trenes desde el 17/02/2025 por obras. El GTFS de Cercanías lo marca como
# autobús; el de Media Distancia, no. Quitar al reabrir: el GTFS ha anunciado trenes que no salieron, así que no basta con él.
NOTICES = [(re.compile('|'.join(sorted(JALON))), {
    'title': 'Servicio en autobús', 'source': 'Aviso de Renfe', 'trains': False,
    'text': 'Sin trenes por obras entre Guadalajara y Plasencia de Jalón: Renfe presta el servicio por carretera desde el 1 de abril de 2025. La parada puede no estar en la estación.',
    'url': 'https://grupo.renfe.com/es/es/sala-de-prensa/avisos/2025/abril/pat-zaragoza-guadalajara',
    'checked': '2026-12-23'}),
    (re.compile('|'.join(sorted(SORIA))), {
    'title': 'Servicio en autobús', 'source': 'Aviso de Renfe', 'trains': False,
    'text': 'Sin trenes por las obras entre Guadalajara y Plasencia de Jalón: Renfe presta el servicio Soria-Madrid por carretera desde el 1 de abril de 2025. La parada puede no estar en la estación.',
    'url': 'https://grupo.renfe.com/es/es/sala-de-prensa/avisos/2025/abril/pat-soria-madrid',
    'checked': '2026-12-23'}),
    (re.compile(r'adif:67\d{3}'), {
    'title': 'Servicio en autobús', 'source': 'Aviso de Renfe', 'trains': False,
    'text': 'Sin trenes por obras: Renfe presta el servicio por carretera (autobús, microbús o taxi) desde el 17 de febrero de 2025. La parada puede no estar en la estación.',
    'url': 'https://grupo.renfe.com/es/es/sala-de-prensa/avisos/2026/febrero/pat-zaragoza-teruel-sagunto-y-c5-valencia',
    'checked': '2026-12-22'}),
    # R3, aviso de Renfe AVISO_521823: trenes solo entre La Garriga y Puigcerdà.
    (re.compile(r'adif:7710[23]'), {
    'title': 'Hacia Barcelona, en autobús', 'source': 'Información del Ayuntamiento de la Garriga', 'trains': True,
    'text': 'Por las obras de la R3, los trenes solo circulan entre La Garriga y Puigcerdà. Entre La Garriga y Fabra i Puig (Barcelona), Renfe presta el servicio por carretera.',
    'url': 'https://lagarriga.cat/actualitat/noticies/actualitat-obres-desdoblament-r3',
    'checked': '2026-12-22'})]
# Se conservan de la edición publicada aunque la semana de referencia no tenga trenes: las ocho de la C5 en obras y
# Universidad de Cádiz, que solo tiene servicio los días lectivos.
KEEP = JALON | SORIA | {'adif:67211', 'adif:67212', 'adif:67213', 'adif:67214', 'adif:67216', 'adif:67217', 'adif:67221', 'adif:67223', 'adif:51416'}
TODAY = dt.date(2026, 12, 5)
END = TODAY + dt.timedelta(days=14)
# Coordenadas equivocadas en el origen: Renfe sitúa Medina del Campo AV sobre la estación convencional. Wikidata Q24568348
# (UIC 7108240) y la dirección de la propia Renfe (carretera de las Salinas, km 1,5) la ponen 3 km al sur.
LOCATIONS = {'08240': [-4.923183, 41.290633]}
# Misma estación y edificio en los horarios de ambas redes (coordenadas a 4 m).
IDENTITIES = {'fgc:LE': 'adif:78400'}


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def norm(value):
    value = ''.join(c for c in unicodedata.normalize('NFD', value.casefold()) if not unicodedata.combining(c))
    value = re.sub(r'\b(estacion|estacio|station|railway|de|del|dels|ferrocarril|ferrocarriles)\b', ' ', value)
    return re.sub(r'[^a-z0-9]+', ' ', value).strip()


def province_name(value):
    aliases = {'vizcaya': 'Bizkaia', 'bizkaia': 'Bizkaia', 'guipuzcoa': 'Gipuzkoa', 'gipuzkoa': 'Gipuzkoa',
               'alava': 'Araba/Álava', 'araba alava': 'Araba/Álava', 'gerona': 'Girona', 'girona': 'Girona',
               'lerida': 'Lleida', 'lleida': 'Lleida', 'orense': 'Ourense', 'ourense': 'Ourense',
               'la coruna': 'A Coruña', 'a coruna': 'A Coruña', 'coruna a': 'A Coruña',
               'baleares': 'Illes Balears', 'illes balears': 'Illes Balears', 'mallorca': 'Illes Balears',
               'menorca': 'Illes Balears', 'eivissa formentera': 'Illes Balears'}
    return aliases.get(norm(value), value.strip())


def distance(a, b):
    lon, lat = math.radians(a[0] - b[0]), math.radians(a[1] - b[1])
    x = math.sin(lat / 2) ** 2 + math.cos(math.radians(a[1])) * math.cos(math.radians(b[1])) * math.sin(lon / 2) ** 2
    return 12742000 * math.asin(min(1, math.sqrt(x)))


def inside_ring(point, ring):
    x, y = point
    inside = False
    previous = ring[-1]
    for current in ring:
        ax, ay = previous
        bx, by = current
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            inside = not inside
        previous = current
    return inside


def inside(point, geom):
    polygons = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    if '_station_bbox' not in geom:
        points = [p for polygon in polygons for ring in polygon for p in ring]
        geom['_station_bbox'] = [min(p[0] for p in points), min(p[1] for p in points), max(p[0] for p in points), max(p[1] for p in points)]
    left, bottom, right, top = geom['_station_bbox']
    if not (left <= point[0] <= right and bottom <= point[1] <= top):
        return False
    return any(inside_ring(point, rings[0]) and not any(inside_ring(point, r) for r in rings[1:]) for rings in polygons)


def tables(filename):
    archive = zipfile.ZipFile(CACHE / filename)
    def read(name):
        member = next((p for p in archive.namelist() if p.endswith(name + '.txt')), None)
        if not member:
            return []
        return csv.DictReader(io.TextIOWrapper(archive.open(member), encoding='utf-8-sig'))
    return read


def datevalue(value):
    return dt.datetime.strptime(value.strip(), '%Y%m%d').date()


def service_days(read):
    days = defaultdict(set)
    weekday = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    for row in read('calendar'):
        current = max(TODAY, datevalue(row['start_date']))
        end = min(END, datevalue(row['end_date']))
        while current <= end:
            if row.get(weekday[current.weekday()]) == '1':
                days[row['service_id']].add(current)
            current += dt.timedelta(days=1)
    for row in read('calendar_dates'):
        day = datevalue(row['date'])
        if TODAY <= day <= END:
            if row['exception_type'] == '1':
                days[row['service_id']].add(day)
            else:
                days[row['service_id']].discard(day)
    return days


def minute(value):
    try:
        hours, minutes, *_ = value.split(':')
        return int(hours) * 60 + int(minutes)
    except (ValueError, AttributeError):
        return None


def apply_notices(stations):
    for station in stations:
        station.pop('notice', None)
        for pattern, notice in NOTICES:
            if pattern.fullmatch(station['id']):
                station['notice'] = dict(notice)


def keep_published(records, edges, previous):
    """Recupera las estaciones de KEEP que falten, con sus destinos en los dos sentidos."""
    names = [s['id'] for s in previous]
    for station in previous:
        if station['id'] in KEEP and station['id'] not in records:
            records[station['id']] = {k: v for k, v in station.items() if k not in ('destinations', 'notice')}
            for i in station['destinations']:
                edges[station['id']].add(names[i])
                edges[names[i]].add(station['id'])


def write_catalogue(public):
    target = ROOT / 'estaciones'
    target.mkdir(exist_ok=True)
    text = json.dumps(public, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('>', '\\u003e')
    (target / 'catalogo.js').write_text('window.FerroStationsData=' + text + ';\n', encoding='utf-8', newline='\n')
    (target / 'catalogo.json').write_text(text + '\n', encoding='utf-8', newline='\n')


def direct_pairs(sequence):
    """Pares dirigidos dentro de un tren, respetando subida y bajada."""
    return {(start, end) for i, (start, board, _) in enumerate(sequence) if board
            for end, _, alight in sequence[i + 1:] if alight and start != end}


def main():
    required = ['provinces.json', 'wikidata.json', 'transport.json', 'renfe-estaciones.csv',
                'fgc.zip', 'euskotren.zip', 'mallorca.zip', 'fgv.zip', 'commons.json']
    missing = [name for name in required if not (CACHE / name).exists()]
    if missing:
        raise FileNotFoundError('Faltan fuentes: ' + ', '.join(missing) + '. Ejecuta download.py y commons.py antes de publicar.')
    atlas = load(ROOT / 'visor-ferroviario/datos.json')
    regions = atlas['regions']['features']
    provinces = load(CACHE / 'provinces.json')['features'] if (CACHE / 'provinces.json').exists() else []
    routes = load(ROOT / 'visor-ferroviario/capas/rutas.json')
    activity = load(ROOT / 'visor-ferroviario/capas/rutas-actividad.json')
    offers = state_schedules(load(ROOT / 'visor-ferroviario/capas/estaciones-oferta.json'))
    records, edges, transport, provenance = {}, defaultdict(set), [], []
    wiki_rows = load(CACHE / 'wikidata.json')['results']['bindings']
    wikis, by_code, by_cell = {}, defaultdict(list), defaultdict(list)
    for row in wiki_rows:
        values = {k: v['value'] for k, v in row.items()}
        qid = values['item'].rsplit('/', 1)[-1]
        coord = re.search(r'Point\(([-.\d]+) ([-.\d]+)\)', values.get('coord', ''))
        if not coord:
            continue
        value = wikis.setdefault(qid, {'id': qid, 'name': values.get('itemLabel', ''), 'location': list(map(float, coord.groups()))})
        for key in ['image', 'article', 'opening', 'elevation', 'platforms', 'code']:
            if values.get(key) and key not in value:
                value[key] = values[key]
    for wiki in wikis.values():
        by_cell[(math.floor(wiki['location'][0] * 50), math.floor(wiki['location'][1] * 50))].append(wiki)
        if 'code' in wiki:
            by_code[wiki['code'][-5:]].append(wiki)

    raw = (CACHE / 'renfe-estaciones.csv').read_bytes()
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('latin1')
    renfe = {r.get('CODIGO', ''): r for r in csv.DictReader(io.StringIO(text), delimiter=';')}
    if not renfe or 'DESCRIPCION' not in next(iter(renfe.values())):
        renfe = {r.get('CODIGO', ''): r for r in csv.DictReader(io.StringIO(text))}

    def geography(coord):
        region = next((f['properties']['NAME_LATN'] for f in regions if inside(coord, f['geometry'])), '')
        province = next((f['properties'].get('NAME_LATN', f['properties'].get('NUTS_NAME', '')) for f in provinces if inside(coord, f['geometry'])), '')
        return region, province

    places = {ALIASES.get(s['k'], s['k']): LOCATIONS.get(s['k'], s['c']) for s in routes['estaciones']}
    def find_wiki(name, coord, code=''):
        candidates = [w for w in by_code.get(code, []) if distance(coord, w['location']) < 1800]
        if candidates:
            return min(candidates, key=lambda w: distance(coord, w['location']))
        named = []
        cx, cy = math.floor(coord[0] * 50), math.floor(coord[1] * 50)
        for wiki in [w for dx in (-1, 0, 1) for dy in (-1, 0, 1) for w in by_cell.get((cx + dx, cy + dy), [])]:
            meters = distance(coord, wiki['location'])
            if meters > 350:
                continue
            other = places.get(ALIASES.get(wiki['code'][-5:], wiki['code'][-5:])) if code and wiki.get('code') else None
            if other and distance(coord, other) > 1000:
                continue  # es la ficha de otra estación con nombre parecido: ni su foto ni su año
            similarity = difflib.SequenceMatcher(None, norm(name), norm(wiki['name'])).ratio()
            if similarity >= .61:
                named.append((similarity - meters / 2500, wiki))
        return max(named, key=lambda row: row[0])[1] if named else None

    identity_cache = {}
    def add(identity, name, coord, operator, service, code='', region='', province=''):
        if not coord or not all(isinstance(n, (int, float)) and math.isfinite(n) for n in coord):
            return None
        if identity in identity_cache:
            resolved = identity_cache[identity]
            record = records.get(resolved)
            if record:
                for field, value in [('operators', operator), ('services', service)]:
                    if value and value not in record[field]:
                        record[field].append(value)
            return resolved
        original_identity = identity
        identity = IDENTITIES.get(identity, identity)
        wiki = find_wiki(name, coord, code)
        # Un UIC documentado permite conciliar operadores que comparten estación. Entre códigos de la red estatal no: Wikidata
        # repite el UIC en estaciones distintas (Medina del Campo AV, Rubielos de Mora) y sus códigos ya las identifican.
        if not identity.startswith('adif:') and wiki and wiki.get('code') and 'adif:' + ALIASES.get(wiki['code'][-5:], wiki['code'][-5:]) in records:
            identity = 'adif:' + ALIASES.get(wiki['code'][-5:], wiki['code'][-5:])
        if identity not in records:
            geo_region, geo_province = geography(coord) if not region or not province else ('', '')
            if not (region or geo_region):
                identity_cache[original_identity] = None
                return None  # Hendaia y las estaciones extranjeras no forman parte del catálogo.
            record = {'id': identity, 'name': name, 'location': [round(n, 6) for n in coord], 'community': region or geo_region,
                      'province': province_name(province or geo_province), 'municipality': '', 'operators': [], 'services': [], 'lines': [],
                      'facts': [], 'nearby': [], 'schedules': [], 'wikiId': wiki['id'] if wiki else None}
            official = renfe.get(code, {})
            record['municipality'] = official.get('POBLACION', '').strip().title()
            address = official.get('DIRECION') or official.get('DIRECCION')
            if address:
                record['facts'].append(['Dirección', address.strip()])
            if official.get('CP'):
                record['facts'].append(['Código postal', official['CP']])
            if code:
                record['facts'].append(['Código ferroviario', code])
            if wiki:
                if wiki.get('opening'):
                    record['facts'].append(['Año de apertura documentado', wiki['opening'][:4]])
                if wiki.get('elevation'):
                    record['facts'].append(['Altitud', str(round(float(wiki['elevation']))) + ' m'])
                if wiki.get('platforms'):
                    record['facts'].append(['Vías con andén documentadas', wiki['platforms']])
                if wiki.get('image'):
                    record['photoCandidate'] = urllib.parse.unquote(wiki['image'].split('Special:FilePath/', 1)[-1])
            records[identity] = record
        identity_cache[original_identity] = identity
        record = records[identity]
        for field, value in [('operators', operator), ('services', service)]:
            if value and value not in record[field]:
                record[field].append(value)
        return identity

    index = {}
    for row in activity['rutas'].values():
        for i, calls in row['calls']:
            if not any(calls) or i in index:
                continue
            station = routes['estaciones'][i]
            if station.get('ca') in (None, '', 'Fuera de España'):
                continue
            code = ALIASES.get(station['k'], station['k'])
            index[i] = add('adif:' + code, station['n'], LOCATIONS.get(code, station.get('c')), '', '', code, station['ca'], station.get('pr', ''))
    for route in routes['rutas']:
        active = activity['rutas'].get(route['id'])
        if not active:
            continue
        for i, calls in active['calls']:
            if index.get(i) and any(calls):
                record = records[index[i]]
                if route['op'] not in record['operators']:
                    record['operators'].append(route['op'])
                service = route['fam'] if route['op'] == 'Renfe' else route['op']
                if service not in record['services']:
                    record['services'].append(service)
                if route.get('nuc') and route.get('marca'):
                    line = route['marca'] + ' · ' + route['nuc']
                    if line not in record['lines']:
                        record['lines'].append(line)
        for start, end, mask in active['links']:
            a, b = index.get(start), index.get(end)
            if mask and a and b and a != b:
                edges[a].add(b)
    for identity in dict.fromkeys(k for k in index.values() if k in offers):
        records[identity]['schedules'].append(offers[identity])
    provenance.append({'id': 'red-estatal', 'label': 'Renfe, OUIGO e iryo', 'reference': routes['referencia'], 'count': len(set(index.values()))})
    print('Base estatal:', len(records), flush=True)

    sources = [('fgc', 'FGC', 'Cataluña', ''), ('euskotren', 'Euskotren', 'País Vasco', ''),
               ('mallorca', 'SFM', 'Illes Balears', 'Illes Balears'), ('fgv', 'FGV', 'Comunitat Valenciana', 'Alicante')]
    for source, operator, default_region, default_province in sources:
        read = tables(source + '.zip')
        stops = {r['stop_id']: r for r in read('stops')}
        route_map = {r['route_id']: r for r in read('routes')}
        days = service_days(read)
        trips = {t['trip_id']: t for t in read('trips') if days[t['service_id']]}
        stop_times = defaultdict(list)
        for call in read('stop_times'):
            if call['trip_id'] in trips and (call.get('pickup_type', '0') != '1' or call.get('drop_off_type', '0') != '1'):
                stop_times[call['trip_id']].append(call)
        parent_cache = {}
        def parent(sid):
            if sid in parent_cache:
                return parent_cache[sid]
            current, seen = sid, set()
            while current in stops and stops[current].get('parent_station') and current not in seen:
                seen.add(current)
                current = stops[current]['parent_station']
            parent_cache[sid] = current
            return current
        made, nonrail, access, counts = set(), {}, {}, defaultdict(lambda: defaultdict(set))
        for tid, trip in trips.items():
            route = route_map[trip['route_id']]
            short = route.get('route_short_name', '')
            rail = route.get('route_type') == '2' or source == 'fgc' and short == 'MM'
            if source == 'fgv':
                # FGV documenta L9 como ferrocarril regional. Su GTFS usa tipo 0
                # para toda la explotación TRAM: no se incorporan las otras líneas.
                rail = short == '9'
            if source == 'euskotren' and short == 'L3':
                rail = False
            calls = sorted(stop_times.get(tid, []), key=lambda x: int(x.get('stop_sequence', 0)))
            seq = []
            for call in calls:
                root = parent(call['stop_id'])
                stop = stops.get(root) or stops.get(call['stop_id'])
                if not stop or not stop.get('stop_lat') or not stop.get('stop_lon'):
                    continue
                coord = [float(stop['stop_lon']), float(stop['stop_lat'])]
                if rail:
                    name = re.sub(r'\s*\(\d+\)$', '', stop['stop_name']).replace(' Estació', '').strip()
                    region = '' if source == 'euskotren' else default_region
                    identity = add(source + ':' + root, name, coord, operator, 'Cremallera' if short == 'MM' else 'Regional autonómico', region=region, province=default_province)
                    if not identity:
                        continue
                    made.add(identity)
                    record = records[identity]
                    if short not in record['lines']:
                        record['lines'].append(short)
                    wheelchair = stop.get('wheelchair_boarding') or stops.get(call['stop_id'], {}).get('wheelchair_boarding')
                    if wheelchair in ('1', '2'):
                        access[identity] = 'Acceso adaptado indicado en el horario' if wheelchair == '1' else 'El horario indica acceso no adaptado'
                    if not seq or seq[-1][0] != identity:
                        seq.append((identity, call.get('pickup_type') != '1', call.get('drop_off_type') != '1'))
                    for day in days[trip['service_id']]:
                        counts[identity][day].add(tid)
                else:
                    mode = 'Metro' if route.get('route_type') == '1' or source == 'euskotren' and short == 'L3' else 'Tranvía' if route.get('route_type') == '0' else 'Autobús' if route.get('route_type') in ('3', '715') else 'Funicular'
                    value = nonrail.setdefault(root, {'name': stop['stop_name'], 'mode': mode, 'location': coord, 'lines': set()})
                    value['lines'].add(short)
            if rail:
                for start, end in direct_pairs(seq):
                    edges[start].add(end)
        for identity in made:
            work = next((d for d in sorted(counts[identity]) if d.weekday() < 5), None)
            if work:
                records[identity]['schedules'].append({'operator': operator, 'date': work.isoformat(), 'calls': len(counts[identity][work])})
            if identity in access:
                records[identity]['facts'].append(['Accesibilidad', access[identity]])
        for value in nonrail.values():
            value['lines'] = sorted(value['lines'])
            transport.append(value)
        provenance.append({'id': source, 'label': operator, 'count': len(made), 'reference': {'from': TODAY.isoformat(), 'to': END.isoformat()}})
        print(operator + ':', len(made), flush=True)

    for line in load(Path(__file__).with_name('extra-lines.json')):
        calls = []
        for item in line['stations']:
            wiki = wikis[item['wikiId']]
            identity = add(line['id'] + ':' + item['id'], item['name'], wiki['location'], line['operator'], line['service'], region=line['community'], province=line['province'])
            if identity:
                calls.append(identity)
                if line['line'] not in records[identity]['lines']:
                    records[identity]['lines'].append(line['line'])
        for start in calls:
            edges[start].update(end for end in calls if end != start)
        provenance.append({'id': line['id'], 'label': line['line'], 'count': len(calls), 'source': line['source'], 'reference': TODAY.isoformat()})

    # Datos oficiales de metro del atlas: solo enlaces, nunca estaciones del catálogo.
    urban = load(ROOT / 'visor-ferroviario/capas/urbano.json')
    for feature in urban.get('stations', {}).get('features', []):
        props = feature['properties']
        transport.append({'name': props['name'], 'mode': 'Metro', 'location': feature['geometry']['coordinates'], 'lines': props.get('lines', [])})
    if (CACHE / 'transport.json').exists():
        locations = {}
        for row in load(CACHE / 'transport.json')['results']['bindings']:
            values = {k: v['value'] for k, v in row.items()}
            coord = re.search(r'Point\(([-.\d]+) ([-.\d]+)\)', values.get('coord', ''))
            # Sin nombre en español, catalán, euskera ni inglés Wikidata devuelve el código (Q…): no se publica.
            if not coord or re.fullmatch(r'Q\d+', values['itemLabel']) or (values['itemLabel'], values['mode']) in NOT_IN_SERVICE:
                continue
            key = values['item'] + values['mode']
            value = locations.setdefault(key, {'name': values['itemLabel'], 'mode': values['mode'], 'location': list(map(float, coord.groups())), 'lines': set()})
            if values.get('lineLabel'):
                value['lines'].add(values['lineLabel'])
        for value in locations.values():
            value['lines'] = sorted(value['lines'])
            transport.append(value)
    for record in records.values():
        closest = {}
        for value in transport:
            meters = distance(record['location'], value['location'])
            if meters <= 600:
                key = value['mode'] + '|' + norm(value['name'])
                if key not in closest or meters < closest[key]['distance']:
                    closest[key] = {k: value[k] for k in ('name', 'mode', 'lines')} | {'distance': round(meters / 10) * 10}
        record['nearby'] = sorted(closest.values(), key=lambda x: x['distance'])[:12]
        for other in records.values():
            if other['id'] != record['id'] and abs(record['location'][0] - other['location'][0]) < .007 and abs(record['location'][1] - other['location'][1]) < .005 and distance(record['location'], other['location']) <= 450:
                record['nearby'].append({'name': other['name'], 'mode': 'Ferrocarril', 'station': other['id'], 'distance': round(distance(record['location'], other['location']) / 10) * 10})
        record['operators'].sort()
        record['services'].sort()
        record['lines'].sort()
        record['facts'] = [list(pair) for pair in dict.fromkeys(tuple(x) for x in record['facts'])]
        record['schedules'] = list({(s['operator'], s['date']): s for s in record['schedules']}.values())
    if (ROOT / 'estaciones/catalogo.json').exists():
        keep_published(records, edges, load(ROOT / 'estaciones/catalogo.json')['stations'])
    stations = sorted(records.values(), key=lambda s: norm(s['name']))
    apply_notices(stations)
    ids = {station['id']: i for i, station in enumerate(stations)}
    commons = load(CACHE / 'commons.json') if (CACHE / 'commons.json').exists() else {}
    for station in stations:
        station['destinations'] = sorted(ids[k] for k in edges[station['id']] if k in ids and k != station['id'])
        filename = station.pop('photoCandidate', None)
        if filename:
            station['photoCandidate'] = filename
            if commons.get(filename):
                station['photo'] = dict(commons[filename])
                station['photo']['licenseUrl'] = re.sub(r'^http://', 'https://', station['photo']['licenseUrl'])
    polygons = atlas['boundary']['coordinates'] if atlas['boundary']['type'] == 'MultiPolygon' else [atlas['boundary']['coordinates']]
    paths = []
    for polygon in polygons:
        ring = polygon[0]
        if not any(-10 < point[0] < 5 and 35 < point[1] < 45 for point in ring):
            continue
        points = ring[::max(1, len(ring) // 500)]
        # Compensación de longitud próxima a cos(40°): conserva la forma del país.
        paths.append('M' + 'L'.join(f'{157.5 + (p[0] + 9.8) / 14.5 * 445:.1f},{(44.5 - p[1]) / 9.5 * 360:.1f}' for p in points) + 'Z')
    result = {'version': 1, 'updated': TODAY.isoformat(), 'scope': 'Estaciones de viajeros con servicio en España; red estatal y redes autonómicas. Se excluyen metro, tranvía, funiculares y estaciones históricas sin servicio.',
              'sources': provenance, 'count': len(stations), 'mapPath': ''.join(paths), 'stations': stations}
    CACHE.mkdir(parents=True, exist_ok=True)
    (CACHE / 'catalogue-draft.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(json.dumps({'stations': len(stations), 'networks': provenance, 'photo_candidates': sum(bool(s.get('photoCandidate')) for s in stations), 'photos': sum(bool(s.get('photo')) for s in stations), 'destinations': sum(len(s['destinations']) for s in stations)}, ensure_ascii=False), flush=True)
    if '--write' in sys.argv:
        public = {**result, 'stations': [{k: v for k, v in s.items() if k != 'photoCandidate'} for s in stations]}
        write_catalogue(public)
        from download import SOURCES
        snapshots = []
        for key, (filename, url) in SOURCES.items():
            path = CACHE / filename
            snapshots.append({'id': key, 'file': filename, 'source': url,
                              'bytes': path.stat().st_size, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
        for relative in ['visor-ferroviario/capas/rutas.json', 'visor-ferroviario/capas/rutas-actividad.json',
                         'visor-ferroviario/capas/estaciones-oferta.json', 'visor-ferroviario/capas/urbano.json',
                         'visor-ferroviario/datos.json', '.cache/estaciones/commons.json']:
            path = ROOT / relative
            snapshots.append({'file': relative, 'bytes': path.stat().st_size, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
        manifest = {'updated': TODAY.isoformat(), 'stations': len(stations), 'photos': sum(bool(s.get('photo')) for s in stations),
                    'destinations': sum(len(s['destinations']) for s in stations), 'inputs': snapshots}
        Path(__file__).with_name('sources.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
