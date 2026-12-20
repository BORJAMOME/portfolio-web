"""Pasajeros mensuales de los aeropuertos españoles de Aena (informes mensuales de aena.es).

python tools/inicio-analisis/aena.py            actualiza aena-pasajeros.json con el año en curso y el anterior
python tools/inicio-analisis/aena.py --check    solo valida el archivo, sin red

Aena publica el total de cada aeropuerto, sin separar nacional e internacional, y cuenta a quien vuela dentro de
España dos veces: al salir y al llegar. El INE cuenta ese viaje una sola vez. Por eso, en `international`:
    internacional = total Aena − 2 × interior INE (TV1098)
Contraste (diciembre de 2026) con Eurostat avia_paoc, INTL, PAS_CRD: +0,3 % cada año de 2022 a 2025 y entre +0,4 % y
+2,1 % de 2015 a 2019. El total de Aena incluye además tránsitos y tráfico no comercial, y por eso queda algo por encima.
"""
import io
import json
import re
import sys
import urllib.request
import zipfile
from datetime import date
from pathlib import Path
from xml.etree import ElementTree

STORE = Path(__file__).with_name('aena-pasajeros.json')
PAGE = 'https://www.aena.es/es/estadisticas/informes-mensuales.html'
BLOB = 'https://www.aena.es/sites/Satellite?blobcol=urldata&blobkey=id&blobtable=MungoBlobs&blobwhere={}&ssbinary=true'
MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; ManualFerroviario/1.0)'})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read(), response.headers.get('content-disposition') or ''


def monthly_total(payload):
    """(pasajeros, variación interanual publicada) del total de aeropuertos españoles; la hoja del acumulado no cuenta."""
    with zipfile.ZipFile(io.BytesIO(payload)) as book:
        names = book.namelist()
        shared = []
        if 'xl/sharedStrings.xml' in names:
            shared = [''.join(t.text or '' for t in item.iter('{%s}t' % NS['m'])) for item in ElementTree.fromstring(book.read('xl/sharedStrings.xml')).findall('m:si', NS)]
        targets = {r.get('Id'): r.get('Target') for r in ElementTree.fromstring(book.read('xl/_rels/workbook.xml.rels'))}
        for sheet in ElementTree.fromstring(book.read('xl/workbook.xml')).find('m:sheets', NS):
            if 'acum' in sheet.get('name').lower():
                continue
            target = targets[sheet.get(REL)].lstrip('/')
            for row in ElementTree.fromstring(book.read(target if target.startswith('xl/') else 'xl/' + target)).iter('{%s}row' % NS['m']):
                cells = []
                for cell in row.findall('m:c', NS):
                    value = cell.find('m:v', NS)
                    if value is None or not value.text:
                        continue
                    cells.append(shared[int(value.text)] if cell.get('t') == 's' else value.text if cell.get('t') in ('str', 'e') else float(value.text))
                if len(cells) > 2 and isinstance(cells[0], str) and re.fullmatch(r'(?i)total( aeropuertos españoles)?', cells[0].strip()) and isinstance(cells[1], float):
                    return int(cells[1]), cells[2] if isinstance(cells[2], float) else None
    return None


def refresh(points, years):
    for year in years:
        html = fetch(f'{PAGE}?anio={year}')[0].decode('utf-8', 'replace')
        for blob in dict.fromkeys(re.findall(r'blobwhere=(\d+)&(?:amp;)?ssbinary=true', html)):
            payload, disposition = fetch(BLOB.format(blob))
            month = next((i + 1 for i, name in enumerate(MONTHS) if name in disposition.lower()), None)
            if payload[:2] != b'PK' or month is None:
                continue  # el PDF del mismo mes
            found = monthly_total(payload)
            if found is None:
                raise ValueError(f'Aena: no encuentro el total de {year}-{month:02d}; puede haber cambiado el formato')
            points[f'{year}-{month:02d}'] = found
    return points


def validate(points):
    keys = sorted(points)
    for previous, current in zip(keys, keys[1:]):
        y, m = map(int, previous.split('-'))
        if current != (f'{y + 1}-01' if m == 12 else f'{y}-{m + 1:02d}'):
            raise ValueError('Aena: falta algún mes entre ' + previous + ' y ' + current)
    for key in keys:
        value, published = points[key]
        if not isinstance(value, int) or not 0 < value < 60_000_000:
            raise ValueError('Aena: total no válido en ' + key)
        before = points.get(f'{int(key[:4]) - 1}{key[4:]}')
        # La variación que publica el propio informe debe salir de los dos totales guardados (los datos se revisan: ±1 punto).
        if before and published is not None and abs(value / before[0] - 1 - published) > .01:
            raise ValueError(f'Aena: {key} no cuadra con la variación interanual publicada')


def international(total, domestic):
    """Millones de pasajeros internacionales por mes; sin una de las dos fuentes no hay dato."""
    inside = dict(domestic)
    return [[key, None if inside.get(key) is None else round(value / 1e6 - 2 * inside[key], 3)] for key, value in total]


def load_store():
    return {row[0]: (row[1], row[2]) for row in json.loads(STORE.read_text(encoding='utf-8'))['points']}


def series(domestic):
    points = load_store()
    validate(points)
    total = [[key, points[key][0]] for key in sorted(points)]
    return {'source': PAGE, 'total': [[key, round(value / 1e6, 3)] for key, value in total], 'international': international(total, domestic)}


def save(points):
    rows = ',\n'.join('  ' + json.dumps([key, points[key][0], None if points[key][1] is None else round(points[key][1], 5)]) for key in sorted(points))
    STORE.write_text('{\n "source": ' + json.dumps(PAGE) + ',\n "fields": ["mes", "pasajeros (llegadas + salidas, total aeropuertos españoles)", "variación interanual publicada"],\n "points": [\n'
                     + rows + '\n ]\n}\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    if '--check' in sys.argv:
        stored = load_store()
        validate(stored)
        print('OK ·', len(stored), 'meses ·', min(stored), '–', max(stored))
    else:
        stored = refresh(load_store(), [date.today().year - 1, date.today().year])
        validate(stored)
        save(stored)
        print('Aena ·', len(stored), 'meses · hasta', max(stored))
