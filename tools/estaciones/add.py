"""Suma estaciones del borrador de build.py al catálogo publicado, sin tocar la oferta de las demás.

Sirve cuando una estación recupera el servicio y la semana de referencia no es buena para rehacerlo todo (festivos).
  python tools/estaciones/build.py && python tools/estaciones/commons.py && python tools/estaciones/build.py
  python tools/estaciones/add.py adif:77102 adif:77103
"""
import json
import sys
from pathlib import Path
from build import CACHE, ROOT, apply_notices, load, norm, write_catalogue


def merge(published, draft, wanted):
    """Une las estaciones pedidas; los destinos se guardan como posición, así que se recalculan todos."""
    source = {s['id']: s for s in draft}
    links = {s['id']: {published[i]['id'] for i in s['destinations']} for s in published}
    records = {s['id']: dict(s) for s in published}
    for i in links:
        links[i] -= wanted   # los sentidos de llegada también se rehacen con el borrador
    for identity in wanted:
        if identity not in source:
            raise SystemExit(identity + ' no está en el borrador')
        records[identity] = {k: v for k, v in source[identity].items() if k != 'photoCandidate'}
        links[identity] = {draft[i]['id'] for i in source[identity]['destinations']}
    for station in draft:
        for i in station['destinations']:
            if draft[i]['id'] in wanted and station['id'] in links:
                links[station['id']].add(draft[i]['id'])
    stations = sorted(records.values(), key=lambda s: norm(s['name']))
    position = {s['id']: i for i, s in enumerate(stations)}
    for station in stations:
        station['destinations'] = sorted(position[k] for k in links[station['id']] if k in position and k != station['id'])
    return stations


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    wanted = set(sys.argv[1:])
    data = load(ROOT / 'estaciones/catalogo.json')
    before = {s['id'] for s in data['stations']}
    data['stations'] = merge(data['stations'], load(CACHE / 'catalogue-draft.json')['stations'], wanted)
    apply_notices(data['stations'])
    data['count'] = len(data['stations'])
    next(s for s in data['sources'] if s['id'] == 'red-estatal')['count'] += len(wanted - before)
    write_catalogue(data)
    path = Path(__file__).with_name('sources.json')
    manifest = json.loads(path.read_text(encoding='utf-8'))
    manifest.update(stations=data['count'], photos=sum(bool(s.get('photo')) for s in data['stations']),
                    destinations=sum(len(s['destinations']) for s in data['stations']),
                    added=sorted(set(manifest.get('added', [])) | (wanted - before)))
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(data['count'], 'estaciones;', sum('notice' in s for s in data['stations']), 'con aviso')
