"""Renueva el calendario, los recorridos y las paradas de las redes urbanas del visor con los GTFS que publica cada titular.

    python tools/visor/renovar-urbanas.py              descarga, comprueba y actualiza transit-catalog.json y capas/urbano.json
    python tools/visor/renovar-urbanas.py --simular    igual, sin escribir nada
    … --archivos=carpeta                               usa carpeta/<fuente>.zip en vez de descargar
    … --solo=ets,fgc                                   solo esas fuentes

La tarea semanal (.github/workflows/rutas-semanal.yml) lo ejecuta cada lunes. A mano, después: node tools/build-cabina.mjs, node tools/visor/versionar.mjs y node tools/version-assets.mjs.

- Solo renueva: no añade ni quita líneas, y conserva nombre, modo y color de las publicadas. Si a un archivo le falta una
  línea publicada, esa fuente no se toca y sale el motivo, salvo las de SIN_TREN y las que van solo por carretera, que lo
  dicen en su ficha. Tampoco se aplica un archivo que ya ha vencido o que termina antes que el publicado.
- valid_from y valid_to son el primer y el último día con algún viaje de las líneas publicadas, no las fechas del archivo
  entero: el de Zaragoza llega al 31-12-2026, pero su último tranvía programado es del 27-12-2026.
- Una línea conserva las paradas que se quedan sin trenes en el periodo (obras; Fira València solo abre con ferias) y los
  trazados que llegan a ellas: solo se retiran las paradas de CERRADAS.
- Un trazado nuevo que se aleja más de 10 km de las paradas de su línea es un error del archivo y se descarta (Euskotren,
  25-12-2026: cinco viajes de E3 y L3 con el trazado de otra línea). Los buenos no pasan de 6 km.
- Fuera de la lista: TMB (concede la licencia al registrarse en su portal), Mallorca (vigente hasta 2036), Metro de Madrid (el CRTM retiró el
  archivo público) y Metro de Málaga (su web no admite descargas automáticas).
"""
import csv
import hashlib
import io
import json
import math
import os
import sys
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile

V = Path(__file__).resolve().parents[2] / 'visor-ferroviario'
MDB = 'https://files.mobilitydatabase.org/mdb-%d/latest.zip'  # réplica pública del archivo del NAP
TENERIFE = 'https://datos.tenerife.es/ckan/dataset/4b83e018-37d9-40a6-b6d1-1df2b91c8117/resource/7b7bbd1f-f53a-4413-a6b4-ea411e18c66d/download/fichero-zip-de-google-transit.zip'
# None: la dirección es la «url» de la fuente en el catálogo.
FUENTES = {
    'renfe': None, 'light': None, 'fgc': None, 'ets': None, 'metro-bilbao': None, 'fgv-valencia': None, 'fgv-alicante': None,
    'tram-barcelona-tbx': None, 'tram-barcelona-tbs': None, 'tenerife': TENERIFE, 'zaragoza-tranvia': MDB % 2801, 'murcia-tranvia': MDB % 2729,
    'sevilla-metro': MDB % 2781, 'granada-metro': MDB % 2784, 'tussam-metrocentro': MDB % 2770,
    'parla-tranvia': None,  # mismo archivo que «light»
}
# Líneas publicadas que pueden faltar en el archivo, comprobadas el 25-12-2026, y lo que dice entonces su ficha.
R2 = 'En el archivo vigente, Renfe incluye estos trenes en la R2.'
SIN_TREN = {'renfe-51-r2n': R2, 'renfe-51-r2s': R2}
# Paradas cerradas, con su fuente.
CERRADAS = {'ets:ES:Euskotren:StopPlace:2581:'}  # Amara, terminal de Easo Plaza: cerró al abrir la variante del Topo el 21-11-2026 (orain.eus, 21-11-2026)
FERROVIARIOS = {'0', '1', '2', '900'}
DIAS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def filas(z, nombre):
    if nombre + '.txt' not in z.namelist():
        return []
    with io.TextIOWrapper(z.open(nombre + '.txt'), encoding='utf-8-sig', newline='') as f:
        return [{k.strip(): (v or '').strip() for k, v in r.items() if k} for r in csv.DictReader(f)]


def fecha(s):
    return date(int(s[:4]), int(s[4:6]), int(s[6:8]))


def dias_con_servicio(z, servicios):
    """Días en los que circula algún servicio de la lista: calendario semanal más y menos sus excepciones."""
    activos = defaultdict(set)
    for c in filas(z, 'calendar'):
        if c['service_id'] in servicios:
            d, fin = fecha(c['start_date']), fecha(c['end_date'])
            while d <= fin:
                if c[DIAS[d.weekday()]] == '1':
                    activos[c['service_id']].add(d)
                d += timedelta(1)
    for e in filas(z, 'calendar_dates'):
        if e['service_id'] in servicios:
            (activos[e['service_id']].add if e['exception_type'] == '1' else activos[e['service_id']].discard)(fecha(e['date']))
    return set().union(*activos.values()) if activos else set()


def leer(crudo, lineas, es_renfe=False):
    """Lo que dice el archivo de las líneas publicadas: rutas, trazados, paradas y días con servicio."""
    with ZipFile(io.BytesIO(crudo)) as z:
        rutas, bus = defaultdict(list), set()
        for r in filas(z, 'routes'):
            clave = (r['route_id'][:2] if es_renfe else '', r.get('route_short_name') or r['route_id'])
            if r['route_type'] in FERROVIARIOS:
                rutas[clave].append(r['route_id'])
            else:
                bus.add(clave)
        # Renfe repite códigos entre núcleos (hay catorce C1): el núcleo son los dos primeros dígitos de la ruta.
        por_linea = {l['id']: rutas.get((l['network_id'][6:] if es_renfe else '', l['code']), []) for l in lineas}
        de_ruta = {r: i for i, rs in por_linea.items() for r in rs}
        viajes = {t['trip_id']: t for t in filas(z, 'trips') if t['route_id'] in de_ruta}
        trazados = defaultdict(set)
        for t in viajes.values():
            if t.get('shape_id'):
                trazados[de_ruta[t['route_id']]].add(t['shape_id'])
        usados, puntos = set().union(*trazados.values()) if trazados else set(), defaultdict(list)
        for p in filas(z, 'shapes'):
            if p['shape_id'] in usados:
                puntos[p['shape_id']].append((int(p['shape_pt_sequence']), float(p['shape_pt_lon']), float(p['shape_pt_lat'])))
        paradas = {s['stop_id']: s for s in filas(z, 'stops')}
        en_linea = defaultdict(set)
        for st in filas(z, 'stop_times'):
            if t := viajes.get(st['trip_id']):
                en_linea[de_ruta[t['route_id']]].add(paradas.get(st['stop_id'], {}).get('parent_station') or st['stop_id'])
        info = filas(z, 'feed_info')
        return {'carretera': {l['id'] for l in lineas if es_renfe and (l['network_id'][6:], l['code']) in bus}, 'rutas': por_linea, 'con_viajes': {de_ruta[t['route_id']] for t in viajes.values()}, 'paradas': paradas, 'en_linea': en_linea,
                'trazados': {i: sorted(s for s in ss if s in puntos) for i, ss in trazados.items()},
                'puntos': {s: [[x, y] for _, x, y in sorted(p)] for s, p in puntos.items()},
                'dias': dias_con_servicio(z, {t['service_id'] for t in viajes.values()}), 'version': info[0].get('feed_version') if info else None}


def municipio(punto, municipios):
    def dentro(anillo):
        x, y, c = punto[0], punto[1], False
        for (x1, y1), (x2, y2) in zip(anillo, anillo[1:] + anillo[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                c = not c
        return c
    for f in municipios:
        g = f['geometry']
        if any(dentro(p[0]) for p in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']])):
            return f['properties']['name']


def lejos(puntos, paradas):
    """Kilómetros del punto del trazado más alejado de cualquier parada de su línea."""
    km = lambda a, b: math.hypot((a[0] - b[0]) * 111.3 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 111.3)
    return max(min(km(p, q) for q in paradas) for p in puntos)


def sustituir(lista, es_mio, nuevos):
    """Cambia los elementos de una fuente en el mismo sitio que ocupaban."""
    i = next((n for n, f in enumerate(lista) if es_mio(f)), len(lista))
    lista[:] = lista[:i] + nuevos + [f for f in lista[i:] if not es_mio(f)]


def renovar(k, crudo, cat, urb, hoy, municipios):
    fuente, lineas = cat['sources'][k], [l for l in cat['lines'] if l['source_id'] == k]
    sha = hashlib.sha256(crudo).hexdigest()
    try:
        g = leer(crudo, lineas, k == 'renfe')
    except Exception as e:  # aún no se ha cambiado nada de esta fuente
        return 'SIN TOCAR: el archivo no se puede leer (' + repr(e) + ')'
    notas = {i: f'En el archivo vigente, Renfe solo programa la {l["code"]} por carretera, sin trenes.' for l in lineas if (i := l['id']) in g['carretera']} | SIN_TREN
    faltan = {l['id'] for l in lineas} - g['con_viajes'] - set(notas)
    if faltan:
        return 'SIN TOCAR: el archivo no trae viajes de ' + ', '.join(sorted(faltan))
    if not g['dias']:
        return 'SIN TOCAR: el archivo no tiene ningún día con servicio'
    ini, fin = min(g['dias']).isoformat(), max(g['dias']).isoformat()
    if sha == fuente['sha256'] and (ini, fin) == (fuente['valid_from'], fuente['valid_to']):
        return f'igual que el publicado (hasta el {fin})'
    if sha != fuente['sha256'] and fin < fuente['valid_to']:
        return f'SIN TOCAR: el archivo termina el {fin}, antes que el publicado ({fuente["valid_to"]})'
    if sha != fuente['sha256'] and fin < hoy:
        return f'SIN TOCAR: el archivo nuevo ya venció el {fin}'
    antes = fuente['valid_to']
    fuente.update(valid_from=ini, valid_to=fin, status='current' if fin >= hoy else 'calendar-expired')
    if sha == fuente['sha256']:
        return f'mismo archivo; calendario corregido: {antes} → {fin}'
    fuente.update(sha256=sha, retrieved=hoy)
    fuente.pop('file', None)  # apuntaba a la copia local del archivo anterior
    fuente.pop('calendar_note', None)  # explicaba por qué no había archivo nuevo
    if 'version' in fuente:
        fuente['version'] = g['version']
    cambios, propia = [], k in ('renfe', 'light')
    for l in lineas:
        l.pop('calendar_note', None)
        if l['id'] not in g['con_viajes']:
            l['calendar_note'] = notas[l['id']]
            continue
        l['route_ids'] = sorted(g['rutas'][l['id']]) if propia else g['rutas'][l['id']]
        l['source_date'], l['status'] = (g['version'] or ini) if propia else hoy, fuente['status']
    feats = cat['geometry']['features']
    if propia:
        # Renfe y CRTM: un trazado por recorrido distinto. Se comparan las coordenadas y se avisa: hoy no cambia ninguno.
        for l in lineas:
            pub = {json.dumps(min(c, c[::-1])) for f in feats if f['properties']['line_id'] == l['id'] for c in [f['geometry']['coordinates']]}
            nue = {json.dumps(min(c, c[::-1])) for s in g['trazados'].get(l['id'], []) for c in [g['puntos'][s]] if len({tuple(p) for p in c}) > 1}
            if l['id'] in g['con_viajes'] and pub != nue:
                cambios.append(f'{l["code"]}: trazado distinto, sin aplicar')
        for f in feats:
            if f['properties']['source_id'] == k and f['properties']['line_id'] in g['con_viajes']:
                f['properties']['source_date'] = (g['version'] or ini)
    else:
        nuevos, ests = [], urb['stations']['features']
        viejas = {f['properties']['code']: f for f in ests if f['properties'].get('source_id') == k}
        por_parada = defaultdict(set)
        for i, ss in g['en_linea'].items():
            for s in ss:
                if g['paradas'].get(s, {}).get('stop_lat'):
                    por_parada[s].add(i)
        conservadas = defaultdict(list)  # línea → paradas publicadas sin trenes en este periodo
        for c, f in viejas.items():
            if perdidas := set(f['properties']['lines']) - por_parada.get(c, set()):
                cerrada = f['properties']['sid'] in CERRADAS
                cambios.append(f'{f["properties"]["name"]} ({", ".join(sorted(perdidas))}): ' + ('cerrada, se retira' if cerrada else 'sin trenes en este periodo, se conserva'))
                if not cerrada:
                    por_parada[c] |= perdidas
                    for i in perdidas:
                        conservadas[i].append(f['geometry']['coordinates'])
        for l in lineas:
            suyos = [f for f in feats if f['properties']['line_id'] == l['id']]
            ids, xy = [], [[float(p['stop_lon']), float(p['stop_lat'])] for s in g['en_linea'][l['id']] if (p := g['paradas'].get(s)) and p.get('stop_lat')]
            for s in g['trazados'].get(l['id'], []):
                if k + ':' + s not in l['shape_ids'] and (d := lejos(g['puntos'][s], xy)) > 10:
                    cambios.append(f'{l["code"]}: descartado un trazado a {d:.0f} km de sus paradas ({s})')
                else:
                    ids.append(s)
            if not ids or l.get('trace'):  # el archivo no publica la forma: se conserva el trazado inferido
                nuevos += suyos
                continue
            # Trazados publicados que ya no vienen pero llegan a una parada conservada.
            quedan = [f for f in suyos if f['properties']['shape_ids'][0] not in ids and any(lejos([p], f['geometry']['coordinates']) < .3 for p in conservadas[l['id']])]
            prefijados = [k + ':' + s for s in ids] + [k + ':' + f['properties']['shape_ids'][0] for f in quedan]
            base = suyos[0]['properties'] if suyos else {x: l[y] for x, y in (('line_id', 'id'), ('network_id', 'network_id'), ('network', 'network'), ('operator', 'operator'), ('mode', 'mode'), ('code', 'code'), ('name', 'code'), ('color', 'color'), ('source_id', 'source_id'))}
            if set(prefijados) != set(l['shape_ids']):
                cambios.append(f'{l["code"]}: {len(l["shape_ids"])} → {len(prefijados)} trazados')
            l['shape_ids'] = prefijados
            nuevos += [{'type': 'Feature', 'geometry': {'type': 'LineString', 'coordinates': [[round(x, 5), round(y, 5)] for x, y in g['puntos'][s]]},
                        'properties': {**base, 'status': l['status'], 'shape_ids': [s]}} for s in ids] + quedan
        sustituir(feats, lambda f: f['properties']['source_id'] == k, nuevos)
        nuevas = []
        for s in [c for c in viejas if c in por_parada] + sorted(set(por_parada) - set(viejas)):
            p, vieja = g['paradas'].get(s), viejas.get(s)
            if not p:  # conservada y ausente del archivo
                nuevas.append(vieja)
                continue
            xy = [round(float(p['stop_lon']), 6), round(float(p['stop_lat']), 6)]
            pr = {**vieja['properties']} if vieja else {'sid': k + ':' + s, 'code': s, 'network': fuente['label'].replace(' · GTFS oficial', '')}
            pr.update(name=p['stop_name'], lines=sorted(por_parada[s]), source_id=k)
            if not pr.get('municipio') and (m := municipio(xy, municipios)):
                pr['municipio'] = m
            if not vieja:
                cambios.append('parada nueva: ' + p['stop_name'])
            elif (pr['name'], pr['lines']) != (vieja['properties']['name'], vieja['properties']['lines']):
                cambios.append(f'parada: {vieja["properties"]["name"]} {vieja["properties"]["lines"]} → {pr["name"]} {pr["lines"]}')
            nuevas.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': xy}, 'properties': pr})
        sustituir(ests, lambda f: f['properties'].get('source_id') == k, nuevas)
        for l in lineas:
            l['stations'] = sum(l['id'] in f['properties']['lines'] for f in nuevas)
    return f'{antes} → {fin}' + (' · ' + '; '.join(cambios) if cambios else ' · mismos recorridos y paradas')


def descargar(url):
    pet = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; visor-ferroviario/1.0)'})
    for intento in (1, 2):
        try:
            # El límite de urlopen es por lectura: sin otro total, una descarga a goteo frenaría a todas las redes.
            with urllib.request.urlopen(pet, timeout=30) as r:
                limite, trozos = time.monotonic() + 75, []
                while trozo := r.read(1 << 18):
                    trozos.append(trozo)
                    if time.monotonic() > limite:
                        raise TimeoutError('descarga demasiado lenta')
                return b''.join(trozos)
        except OSError:
            if intento == 2:
                raise
            time.sleep(5)


def main():
    op = dict(a[2:].partition('=')[::2] for a in sys.argv[1:] if a.startswith('--'))
    solo = set(op['solo'].split(',')) if op.get('solo') else set(FUENTES)
    rutas = V / 'transit-catalog.json', V / 'capas/urbano.json'
    cat, urb = (json.loads(r.read_text(encoding='utf-8')) for r in rutas)
    municipios = json.loads((V / 'capas/demografia.json').read_text(encoding='utf-8'))['municipalities']['features']
    hoy, fallos = date.today().isoformat(), 0

    def traer(k):
        try:
            return (Path(op['archivos']) / (k + '.zip')).read_bytes() if op.get('archivos') else descargar(FUENTES[k] or cat['sources'][k]['url'])
        except Exception as e:
            return e
    ids = [k for k in FUENTES if k in solo]
    with ThreadPoolExecutor(6) as ex:
        for k, crudo in zip(ids, ex.map(traer, ids)):
            # Un fallo a mitad de renovar() corta la ejecución sin escribir nada: mejor que publicar una red a medias.
            res = 'SIN TOCAR: no se ha podido descargar (' + repr(crudo) + ')' if isinstance(crudo, Exception) else renovar(k, crudo, cat, urb, hoy, municipios)
            fallo = res.startswith('SIN TOCAR')
            fallos += fallo
            print(('::warning::Redes urbanas · ' if fallo and os.environ.get('GITHUB_ACTIONS') else '') + f'{k}: {res}', flush=True)
    if 'simular' not in op:
        for r, d in zip(rutas, (cat, urb)):
            r.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
    sys.exit(1 if fallos else 0)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
