"""Lo que cambia cada semana en el catálogo del inicio: oferta de la red estatal (paradas, primer y último tren de la semana de
referencia del visor) y municipio, que sale de la tabla de estaciones (estaciones/renfe.js) ya revisado.

  python tools/estaciones/oferta.py            → actualiza estaciones/catalogo.{js,json}
  python tools/estaciones/oferta.py --check    → no escribe; falla si no están al día

Lo ejecuta cada semana .github/workflows/rutas-semanal.yml, después de tools/build-rutas.mjs y
tools/estaciones-renfe/build.mjs. Cruza por código de estación.
Los códigos de ALIASES son el mismo recinto (Puertollano): sus paradas se suman. Una estación sin trenes esa semana
conserva su última oferta, que siempre lleva la fecha. Las redes autonómicas no cambian: salen de build.py.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OPERATOR = 'Renfe / OUIGO / iryo'
ALIASES = {'37700': '37300'}


def state_schedules(offer):
    """{identidad: oferta}. Primer tren: el primero en el que se puede subir; el día empieza a las 04:00."""
    result = {}
    for row in offer['fichas']:
        code = offer['estaciones'][row[0]][0]
        identity = 'adif:' + ALIASES.get(code, code)
        value = result.setdefault(identity, {'operator': OPERATOR, 'date': offer['referencia']['laborable'], 'calls': 0, 'first': None, 'last': None})
        value['calls'] += row[1]
        value['first'] = min((n for n in (value['first'], row[4]) if n is not None), default=None)
        value['last'] = max((n for n in (value['last'], row[5]) if n is not None), default=None)
    return result


SMALL = {'de', 'del', 'la', 'las', 'los', 'el', 'y', 'i', 'e', 'do', 'da', 'dos', 'das', 'les', 'els', 'dels', 'en', 'o', 'a'}


def place_name(value):
    """«CHICLANA DE LA FRONTERA» → «Chiclana de la Frontera»; «ERCINA, LA» → «Ercina, La»."""
    words = re.split(r"([\s\-/'(]+)", value.lower())
    return ''.join(w if i and w in SMALL and words[i - 1] == ' ' and not words[i - 2].endswith(',') else w[:1].upper() + w[1:] for i, w in enumerate(words))


def municipalities():
    text = (ROOT / 'estaciones/renfe.js').read_text(encoding='utf-8')
    data = json.loads(text[text.index('window.RenfeEstaciones') :].split('=', 1)[1].strip().rstrip(';'))
    column = data['cols'].index('poblacion')
    return {'adif:' + row[0]: place_name(row[column]) for row in data['rows'] if row[column]}


def refresh(stations, offer, places):
    current, touched = state_schedules(offer), 0
    for station in stations:
        place = places.get(station['id'])
        if place and place != station['municipality']:
            station['municipality'] = place
            touched += 1
        value = current.get(station['id'])
        if not value:
            continue
        position = next((i for i, s in enumerate(station['schedules']) if s['operator'] == OPERATOR), None)
        if position is None:
            station['schedules'].insert(0, value)
        elif station['schedules'][position] == value:
            continue
        else:
            station['schedules'][position] = value
        touched += 1
    return touched


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    from build import load, write_catalogue
    data = load(ROOT / 'estaciones/catalogo.json')
    touched = refresh(data['stations'], load(ROOT / 'visor-ferroviario/capas/estaciones-oferta.json'), municipalities())
    if '--check' in sys.argv:
        if touched:
            raise SystemExit(f'✗ {touched} ofertas o municipios desactualizados: python tools/estaciones/oferta.py')
        print('✓ oferta y municipios del catálogo al día')
        return
    if touched:
        write_catalogue(data)
    print(touched, 'ofertas o municipios actualizados')


if __name__ == '__main__':
    main()
