"""Prepara indicadores municipales oficiales para Cruzar datos. Solo biblioteca estándar.

python tools/visor/preparar-cruces.py [--refresh]
Descubre grupos y valores antes de formar tv; conserva nulos, fechas y fuentes.
No modifica las capas publicables hasta completar las validaciones de toda la descarga.
"""
import argparse
import gzip
import hashlib
import json
import math
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache' / 'analisis-ine'
API = 'https://servicios.ine.es/wstempus/js/ES/'
YEARS = list(range(2021, 2027))
CUTOFF = '2026-12-01'
REFRESH = False


def norm(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if not unicodedata.combining(c)).strip()


def get(endpoint, params=()):
    url = API + endpoint + ('?' + urllib.parse.urlencode(params) if params else '')
    target = CACHE / (hashlib.sha256(url.encode()).hexdigest() + '.json.gz')
    if target.exists() and not REFRESH:
        return json.loads(gzip.decompress(target.read_bytes()))
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Atlas ferroviario borjamora.es', 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=180) as response:
                raw = response.read()
                if response.headers.get('Content-Encoding') == 'gzip':
                    raw = gzip.decompress(raw)
            data = json.loads(raw)
            if isinstance(data, dict) and 'error' in data:
                raise ValueError(str(data['error']))
            target.write_bytes(gzip.compress(json.dumps(data, ensure_ascii=False).encode(), mtime=0))
            return data
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def pages(endpoint):
    out = []
    for page in range(1, 30):
        values = get(endpoint, [('det', 0), ('page', page)])
        assert isinstance(values, list), endpoint
        out.extend(values)
        if len(values) < 500:
            return out
    raise ValueError('Catálogo sin final: ' + endpoint)


def variables(table):
    return get('GRUPOS_TABLA/' + str(table))


def values(table, group):
    return get(f'VALORES_GRUPOSTABLA/{table}/{group}', [('det', 0)])


def group(table, name):
    return next(g for g in variables(table) if norm(g['Nombre']) == norm(name))


def pair(value):
    assert 'FK_Variable' in value and 'Id' in value
    return str(value['FK_Variable']) + ':' + str(value['Id'])


def choose(table, group_name, name):
    g = group(table, group_name)
    return next(v for v in values(table, g['Id']) if norm(v['Nombre']) == norm(name))


def series(table, filters, latest):
    data = get('DATOS_TABLA/' + str(table), [('tv', f) for f in filters] + [('nult', latest), ('tip', 'AM'), ('det', 2)])
    assert isinstance(data, list) and data, 'Tabla no descargable: ' + str(table) + ' · ' + str(data)[:160]
    return data


def municipal_code(item):
    for value in item.get('MetaData', []):
        if value.get('Variable', {}).get('Id') == 19 and re.fullmatch(r'\d{5}', value.get('Codigo', '')):
            return value['Codigo']
    return None


def observations(item):
    for value in item['Data']:
        year, amount = value['Anyo'], value.get('Valor')
        if year not in YEARS:
            continue
        if amount is not None:
            assert isinstance(amount, (int, float)) and math.isfinite(amount) and amount >= 0
        yield year, None if amount is None else int(amount) if amount == int(amount) else amount


def atomic(path, data):
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    tmp.replace(path)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    demo_path = ROOT / 'visor-ferroviario/capas/demografia.json'
    demo = json.loads(demo_path.read_text(encoding='utf-8'))
    features = demo['municipalities']['features']
    codes = {f['properties']['id'] for f in features}
    assert len(codes) == len(features) == 8132
    rows = {code: {'p': [None] * 6, 'o': [None] * 6, 'r': [None] * 6} for code in sorted(codes)}

    # Los pares se resuelven desde el objeto completo devuelto por VALORES_GRUPOSTABLA.
    table = 68535
    common = [pair(choose(table, 'Sexo', 'Total')), pair(choose(table, 'Nacionalidad', 'Total'))]
    ages = values(table, group(table, 'Edad')['Id'])
    all_ages = next(v for v in ages if v['Nombre'] == 'Todas las edades')
    older = [v for v in ages if v.get('Codigo') in {'Y65T69', 'Y70T74', 'Y75T79', 'Y80T84', 'Y85T89', 'Y90T94', 'Y95T99', 'Y-GE100'}]
    assert len(older) == 8
    municipal_values = [v for v in values(table, group(table, 'Municipios')['Id']) if v.get('Codigo') in codes and v['FK_Variable'] == 19]
    assert len(municipal_values) == len(codes)
    age_filters = [pair(v) for v in [all_ages] + older]
    batches = [municipal_values[i:i+100] for i in range(0, len(municipal_values), 100)]
    print('Descargando población y ocho grupos de 65 o más años…', flush=True)
    older_parts = {}
    with ThreadPoolExecutor(3) as pool:
        for index, items in enumerate(pool.map(lambda batch: series(table, common + age_filters + [pair(v) for v in batch], 6), batches)):
            if index % 10 == 0 or index == len(batches)-1:
                print(f'Censo · lote {index+1}/{len(batches)}', flush=True)
            for item in items:
                code = municipal_code(item)
                if code not in rows:
                    continue
                total_age = any(v['Id'] == all_ages['Id'] for v in item['MetaData'])
                for year, amount in observations(item):
                    if total_age:
                        rows[code]['p'][YEARS.index(year)] = amount
                    else:
                        older_parts.setdefault((code, year), []).append(amount)
    for (code, year), amounts in older_parts.items():
        rows[code]['o'][YEARS.index(year)] = sum(amounts) if len(amounts) == 8 and all(x is not None for x in amounts) else None
    assert sum(r['p'][-1] or 0 for r in rows.values()) == 49618622, 'El total municipal 2026 no coincide con el Censo'
    assert all(r['p'][-1] is not None for r in rows.values()), 'Faltan municipios del Censo 2026'
    assert sum(r['p'][-2] or 0 for r in rows.values()) == 49128297
    assert all(r['o'][-1] is not None and 0 <= r['o'][-1] <= r['p'][-1] for r in rows.values()), 'Cobertura incompleta de 65+'

    catalogue = pages('TABLAS_OPERACION/353')
    tables = sorted({t['Id'] for t in catalogue if norm(t['Nombre']) == 'indicadores de renta media y mediana' and 'MUN' in t.get('Codigo', '')})
    assert 50 <= len(tables) <= 60
    # La tabla municipal conjunta evita descargar distritos y secciones provinciales.
    # Se utiliza solo si sus códigos cubren exactamente el catálogo municipal del visor.
    if 30824 in tables:
        national_codes = set()
        for g in variables(30824):
            national_codes.update(v.get('Codigo') for v in values(30824, g['Id']) if v.get('FK_Variable') == 19)
        if codes <= national_codes:
            tables = [30824]
    print(f'Descargando renta municipal de {len(tables)} tablas territoriales…', flush=True)
    income_sources, income_filters = {}, {}

    def income(table_id):
        indicator, units = None, []
        for g in variables(table_id):
            candidates = values(table_id, g['Id'])
            indicator = next((v for v in candidates if norm(v['Nombre']) == 'renta neta media por persona'), indicator)
            units.extend(v for v in candidates if v.get('Codigo') in codes and v['FK_Variable'] == 19)
        assert indicator is not None, 'Indicador no disponible en tabla ' + str(table_id)
        filters = [pair(indicator)]
        result = []
        for i in range(0, len(units), 100):
            result.extend(series(table_id, filters + [pair(v) for v in units[i:i+100]], 4))
        result = [s for s in result if municipal_code(s) in rows]
        assert result, 'Sin municipios en renta: ' + str(table_id)
        print(f'Renta · tabla {table_id} · {len(result)} municipios', flush=True)
        return table_id, filters, result

    with ThreadPoolExecutor(3) as pool:
        for table_id, filters, items in pool.map(income, tables):
            income_filters[str(table_id)] = filters
            for item in items:
                code = municipal_code(item)
                income_sources.setdefault(code[:2], set()).add(table_id)
                for year, amount in observations(item):
                    slot = YEARS.index(year)
                    old = rows[code]['r'][slot]
                    assert old is None or amount is None or abs(old - amount) < .01, f'Renta contradictoria: {code}, {year}'
                    if amount is not None:
                        rows[code]['r'][slot] = amount
    income_count = sum(r['r'][3] is not None for r in rows.values())
    assert income_count >= 6500, f'Cobertura de renta insuficiente: {income_count}'
    coverage = {str(year): {key: sum(r[key][i] is not None for r in rows.values()) for key in ['p', 'o', 'r']} for i, year in enumerate(YEARS)}
    assert all(c['p'] >= 8100 and c['o'] >= 8100 for c in coverage.values()), 'Faltan años del corte censal: revisar la edición y sus filtros'
    assert all(coverage[str(year)]['r'] >= 6500 for year in range(2021, 2025)), 'Faltan años del corte de renta'
    output = {'meta': {'version': 1, 'consulted': CUTOFF, 'years': YEARS, 'municipalities': len(rows), 'coverage': coverage,
        'municipalValueIds': {v['Codigo']: v['Id'] for v in municipal_values},
        'population': {'operation': 463, 'table': table, 'url': 'https://www.ine.es/jaxiT3/Tabla.htm?t=68535', 'filters': common + [pair(all_ages)], 'date': '2026-01-01'},
        'older': {'operation': 463, 'table': table, 'url': 'https://www.ine.es/jaxiT3/Tabla.htm?t=68535', 'filters': common + [pair(v) for v in older], 'method': 'Suma de los ocho grupos quinquenales de 65 a 99 años y 100 o más; porcentaje sobre el total del mismo municipio y año.'},
        'income': {'operation': 353, 'year': 2024, 'tables': tables, 'filters': income_filters, 'tableByProvince': {k: sorted(v) for k, v in income_sources.items()}, 'url': 'https://www.ine.es/dyngs/Prensa/ADRH2024.htm', 'unit': 'Euros por persona y año. Renta nominal; los valores no publicados se conservan como nulos.'}}, 'rows': rows}
    for feature in features:
        p = feature['properties']
        p['population'] = rows[p['id']]['p'][-1]
        p['density'] = round(p['population'] / p['area'], 2)
        p['date'] = '2026-01-01'
    demo['meta'].update(consulted=CUTOFF, municipalityDate='2026-01-01',
        municipalitySource='https://www.ine.es/jaxiT3/Tabla.htm?t=68535', nationalMunicipalPopulation=49618622,
        municipalityGeometryDate='2025-01-01', municipalityGeometrySource=demo['meta'].get('municipalityGeometrySource', 'https://www.ine.es/servergis/rest/services/Hosted/Censo_2025___N%C3%BAmero_de_personas/FeatureServer/1'),
        densityMethod='Censo municipal 2026 / superficie municipal conservada de la cartografía INE 2025, anterior a generalizar, en km². Elaboración propia. Los 8.132 códigos municipales coinciden.')
    atomic(ROOT / 'visor-ferroviario/capas/cruces-ine.json', output)
    atomic(demo_path, demo)
    print(json.dumps({'municipalities': len(rows), 'population2026': 49618622, 'income2024': income_count, 'coverage': coverage}), flush=True)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--refresh', action='store_true', help='Volver a consultar la API en vez de utilizar las descargas locales.')
    REFRESH = args.parse_args().refresh
    main()
