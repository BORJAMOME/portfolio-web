"""Ferrocarril en las grandes ciudades: municipios de la ECEPOV 2021 × catálogo de estaciones × población del INE.

Sin red. build.py lo llama al final (clave citiesRail de inicio-analisis/datos.json). Para actualizar solo esta clave
sin regenerar el resto (por ejemplo, tras cambiar el catálogo de estaciones):
    python tools/inicio-analisis/ciudades_tren.py [--check]

Método
· Municipio de cada estación: punto de la estación dentro del polígono municipal del INE (geometría generalizada
  a 0,001°, unos 100 m). No se deduce del nombre de la estación.
· Municipio ECEPOV → código INE por nombre (cada parte de los nombres bilingües); con homónimos, el más poblado
  (la ECEPOV solo publica municipios de más de 50.000 habitantes y capitales de provincia).
· Paradas: suma de las paradas programadas en el laborable de referencia de cada red del catálogo. Un tren que para
  en dos estaciones del municipio cuenta dos veces: mide actividad en estaciones, no trenes distintos.
· Destinos directos: estaciones alcanzables sin transbordo desde alguna estación del municipio, sin contar las suyas.
"""
import json
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _norm(text):
    text = unicodedata.normalize('NFD', str(text or ''))
    text = ''.join(c for c in text if unicodedata.category(c) != 'Mn').lower()
    return ' '.join(''.join(c if c.isalnum() else ' ' for c in text).split())


def _in_ring(x, y, ring):
    inside, j = False, len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _polygons(geometry):
    if geometry['type'] == 'Polygon':
        return [geometry['coordinates']]
    return geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else []


def _inside(x, y, polygons):
    return any(_in_ring(x, y, p[0]) and not any(_in_ring(x, y, h) for h in p[1:]) for p in polygons)


def _stations_in(feature, stations):
    polygons = _polygons(feature['geometry'])
    xs = [pt[0] for p in polygons for pt in p[0]]
    ys = [pt[1] for p in polygons for pt in p[0]]
    out = []
    for i, s in enumerate(stations):
        location = s.get('location') or []
        if len(location) >= 2 and min(xs) <= location[0] <= max(xs) and min(ys) <= location[1] <= max(ys) and _inside(location[0], location[1], polygons):
            out.append(i)
    return out


def capitals_map(catalog, demography, offer):
    """Posición de cada capital con oferta para el mapa de conectividad: su estación con más trenes sin Cercanías
    (el mismo universo que la matriz de capitales; no el centro del término, que puede caer lejos de la vía)."""
    codes = sorted({c[k].split(':', 1)[1] for day in offer['days'].values() for c in day['connections'] for k in ('a', 'b')})
    by_id = {f['properties']['id']: f for f in demography['municipalities']['features']}
    stations, out = catalog['stations'], {}
    # Trenes sin Cercanías por estación (código Adif), el máximo de los días de la semana de referencia.
    trains = {}
    for day in offer['days'].values():
        for st in day['stations']:
            trains[st['id']] = max(trains.get(st['id'], 0), st['trains'])
    for code in codes:
        if code not in by_id:
            raise ValueError('Capital sin término municipal: ' + code)
        own = [i for i in _stations_in(by_id[code], stations) if trains.get(str(stations[i].get('id', '')).split(':')[-1], 0) > 0]
        if not own:
            raise ValueError('Capital sin estación con oferta: ' + code)
        main = max(own, key=lambda i: (trains[str(stations[i]['id']).split(':')[-1]], -i))
        out[code] = {'station': stations[main]['name'], 'location': stations[main]['location']}
    return out


def cities_rail(catalog, demography, cities, offer=None):
    features = demography['municipalities']['features']
    by_name = {}
    for f in features:
        name = f['properties']['name']
        for n in [name] + name.split('/'):
            bucket = by_name.setdefault(_norm(n), [])
            if f not in bucket:
                bucket.append(f)
    total_key = next((k for k in cities['groups'] if _norm(k.split('|')[0]) == 'ambos sexos' and _norm(k.split('|')[1]) == 'total'), None)
    if total_key is None:
        raise ValueError('No hay grupo «Ambos Sexos | Total» en la ECEPOV')

    matched, unmatched = [], []
    for row in cities['groups'][total_key]:
        candidates = []
        for part in [p for p in row['name'].split('/') if p.strip()]:
            for f in by_name.get(_norm(part), []):
                if f not in candidates:
                    candidates.append(f)
        if not candidates:
            unmatched.append(row['name'])
            continue
        f = max(candidates, key=lambda c: c['properties']['population'])
        polygons = _polygons(f['geometry'])
        xs = [pt[0] for p in polygons for pt in p[0]]
        ys = [pt[1] for p in polygons for pt in p[0]]
        matched.append((row, f, polygons, (min(xs), min(ys), max(xs), max(ys))))
    if unmatched:
        raise ValueError('Municipios ECEPOV sin código INE: ' + ', '.join(unmatched))

    stations = catalog['stations']
    owner = [None] * len(stations)
    for ci, (_, _, polygons, box) in enumerate(matched):
        for si, s in enumerate(stations):
            location = s.get('location') or []
            if len(location) < 2:
                continue
            x, y = location[0], location[1]
            if box[0] <= x <= box[2] and box[1] <= y <= box[3] and _inside(x, y, polygons):
                owner[si] = ci

    rows = []
    for ci, (row, f, _, _) in enumerate(matched):
        own = [i for i, o in enumerate(owner) if o == ci]
        own_set = set(own)
        reach = {d for i in own for d in stations[i].get('destinations') or [] if d not in own_set}
        calls = sum(x.get('calls') or 0 for i in own for x in stations[i].get('schedules') or [])
        p = f['properties']
        rows.append({'name': row['name'], 'code': p['id'], 'province': p['province'], 'population': p['population'],
                     'area': p['area'], 'density': p['density'], 'stations': len(own), 'calls': calls,
                     'destinations': len(reach),
                     'networks': sorted({n for i in own for n in stations[i].get('operators') or []}, key=_norm)})
    rows.sort(key=lambda r: _norm(r['name']))
    days = sorted({x['operator'] + ' · ' + x['date'] for s, o in zip(stations, owner) if o is not None for x in s.get('schedules') or []})
    return {'version': 1, 'catalogUpdated': catalog['updated'], 'populationDate': demography['meta']['municipalityDate'],
            'populationSource': demography['meta']['municipalitySource'], 'ecepovGroup': total_key,
            'scheduleDays': days, 'assignedStations': sum(o is not None for o in owner), 'rows': rows,
            'capitals': capitals_map(catalog, demography, offer) if offer else None, 'mapPath': catalog.get('mapPath') if offer else None}


def compute(cities, offer):
    load = lambda path: json.loads((ROOT / path).read_text(encoding='utf-8-sig'))
    return cities_rail(load('estaciones/catalogo.json'), load('visor-ferroviario/capas/demografia.json'), cities, offer)


def _dump(value):
    # Mismo formato que build.py.
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('>', '\\u003e')


def main():
    output = ROOT / 'inicio-analisis'
    text = (output / 'datos.json').read_text(encoding='utf-8').rstrip('\n')
    data = json.loads(text)
    result = compute(data['cities'], data['offer'])
    if '--check' in sys.argv:
        if data.get('citiesRail') != result:
            sys.exit('✗ citiesRail desactualizado: python tools/inicio-analisis/ciudades_tren.py')
        print('✓ citiesRail al día (%d municipios, %d estaciones asignadas).' % (len(result['rows']), result['assignedStations']))
        return
    # citiesRail es la última clave de build.py: se sustituye (o se añade) al final sin tocar el resto del texto.
    marker = ',"citiesRail":'
    if not text.endswith('}'):
        raise ValueError('datos.json inesperado')
    base = text[:text.index(marker)] if marker in text else text[:-1]
    new = base + marker + _dump(result) + '}'
    if {k: v for k, v in json.loads(new).items() if k != 'citiesRail'} != {k: v for k, v in data.items() if k != 'citiesRail'}:
        raise ValueError('La sustitución ha alterado otras claves')
    (output / 'datos.json').write_text(new + '\n', encoding='utf-8', newline='\n')
    (output / 'datos.js').write_text('window.FerroAnalysisData=' + new + ';\n', encoding='utf-8', newline='\n')
    print(json.dumps({'municipios': len(result['rows']), 'estacionesAsignadas': result['assignedStations'],
                      'conEstacion': sum(1 for r in result['rows'] if r['stations'])}))


if __name__ == '__main__':
    main()
