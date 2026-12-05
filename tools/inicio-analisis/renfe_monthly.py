"""Consulta las medidas de los cuatro informes públicos de puntualidad de Renfe.

No usa credenciales de Power BI. La clave es el identificador de publicación
anónima del iframe oficial. Solo pide las mismas medidas y filtros del informe.
"""
import copy
import datetime as dt
import hashlib
import gzip
import json
import re
import sys
import urllib.request
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE.parents[1] / '.cache/inicio-analisis'
ENDPOINT = 'https://wabi-north-europe-l-primary-api.analysis.windows.net/public/reports/querydata?synchronous=true'
MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']


def response_json(response):
    raw = response.read()
    if raw.startswith(b'\x1f\x8b'):
        raw = gzip.decompress(raw)
    return json.loads(raw.decode('utf-8-sig'))


def command(query):
    return query['Query']['Commands'][0]['SemanticQueryDataShapeCommand']


def execute(template, queries):
    payload = {'version': '1.0.0', 'queries': queries, 'cancelQueries': [], 'modelId': template['modelId']}
    cache_id = hashlib.sha256(json.dumps([template['resource'], template['refreshed'], payload], sort_keys=True).encode()).hexdigest()
    cached = CACHE / ('renfe-monthly-' + cache_id + '.json')
    if cached.exists():
        return json.loads(cached.read_text(encoding='utf-8'))
    request = urllib.request.Request(ENDPOINT, data=json.dumps(payload, ensure_ascii=False).encode(), headers={
        'Content-Type': 'application/json', 'X-PowerBI-ResourceKey': template['resource'],
        'Origin': 'https://app.powerbi.com', 'ActivityId': str(uuid.uuid4()), 'RequestId': str(uuid.uuid4())})
    with urllib.request.urlopen(request, timeout=45) as response:
        result = response_json(response)
    for row in result.get('results', []):
        data = row.get('result', {}).get('data', {})
        if not data.get('dsr', {}).get('DS'):
            raise ValueError('El informe no devuelve las medidas esperadas: ' + json.dumps(row)[:400])
    if len(result.get('results', [])) != len(queries):
        raise ValueError('Respuesta mensual incompleta')
    values = [row['result']['data'] for row in result['results']]
    cached.write_text(json.dumps(values, ensure_ascii=False), encoding='utf-8')
    return values


def rows(data):
    dataset = data['dsr']['DS'][0]
    schema, previous, result = [], {}, []
    dictionaries = dataset.get('ValueDicts', {})
    for row in dataset['PH'][0]['DM0']:
        schema = row.get('S', schema)
        values, cursor, decoded = row.get('C', []), 0, {}
        for i, field in enumerate(schema):
            name = field['N']
            if name in row:
                value = row[name]
            elif row.get('R', 0) & (1 << i):
                value = previous.get(name)
            elif row.get('Ø', 0) & (1 << i):
                value = None
            else:
                value = values[cursor]
                cursor += 1
            if field.get('DN') and isinstance(value, int):
                value = dictionaries[field['DN']][value]
            decoded[name] = value
        result.append(decoded)
        previous = decoded
    return result


def scalar(data):
    result = rows(data)[0]
    return [None if result.get('M' + str(i)) is None else float(result['M' + str(i)]) for i in range(7)]


def all_nuclei_query(template, year, month):
    query = monthly_query(template, year, month)
    c = command(query)
    c['Query']['Where'] = [w for w in c['Query']['Where'] if 'Nucleo_ES' not in json.dumps(w)]
    c['Query']['Select'].insert(0, {'Column': {'Expression': {'SourceRef': {'Source': 'd'}}, 'Property': 'Nucleo_ES'},
                                   'Name': 'DimNucleos.Nucleo_ES', 'NativeReferenceName': 'nucleus'})
    c['Binding'] = {'Primary': {'Groupings': [{'Projections': list(range(8))}]}, 'Version': 1}
    query['CacheKey'] = json.dumps(query['Query'], ensure_ascii=False, separators=(',', ':'))
    return query


def monthly_query(template, year, month, nucleus=None):
    query = copy.deepcopy(template['query'])
    conditions = command(query)['Query']['Where']
    for condition in conditions:
        inside = condition.get('Condition', {}).get('In')
        if not inside:
            continue
        column = inside['Expressions'][0].get('Column', {})
        prop = column.get('Property')
        if prop == 'Año':
            inside['Values'] = [[{'Literal': {'Value': str(year) + 'L'}}]]
        if prop == 'Mes_ES':
            inside['Values'] = [[{'Literal': {'Value': "'" + MONTHS[month - 1] + "'"}}]]
        if prop == 'Nucleo_ES' and nucleus:
            inside['Values'] = [[{'Literal': {'Value': "'" + nucleus.replace("'", "''") + "'"}}]]
    query['CacheKey'] = json.dumps(query['Query'], ensure_ascii=False, separators=(',', ':'))
    return query


def nuclei(template):
    query = copy.deepcopy(template['query'])
    c = command(query)
    c['Query']['Select'] = [{'Column': {'Expression': {'SourceRef': {'Source': 'd'}}, 'Property': 'Nucleo_ES'}, 'Name': 'DimNucleos.Nucleo_ES'}]
    c['Query']['Where'] = [w for w in c['Query']['Where'] if 'Nucleo_ES' not in json.dumps(w)]
    c['Binding'] = {'Primary': {'Groupings': [{'Projections': [0]}]}, 'DataReduction': {'DataVolume': 3, 'Primary': {'Window': {'Count': 200}}}, 'Version': 1}
    data = execute(template, [query])[0]
    (CACHE / 'renfe-nuclei.json').write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    dataset = data['dsr']['DS'][0]
    dictionary = dataset.get('ValueDicts', {}).get('D0', [])
    values = []
    for row in dataset['PH'][0]['DM0']:
        value = row.get('G0', row.get('C', [None])[0])
        if isinstance(value, int) and dictionary:
            value = dictionary[value]
        if value and not str(value).startswith('.'):
            values.append(str(value))
    return sorted(set(values))


def main():
    templates = json.loads((HERE / 'renfe-queries.json').read_text(encoding='utf-8'))
    if '--refresh-templates' in sys.argv:
        for key, template in templates.items():
            url = ENDPOINT.split('/public/reports/')[0] + '/public/reports/' + template['resource'] + '/modelsAndExploration?preferReadOnlySession=true'
            request = urllib.request.Request(url, headers={'X-PowerBI-ResourceKey': template['resource'], 'User-Agent': 'ManualFerroviario/1.0'})
            with urllib.request.urlopen(request, timeout=30) as response:
                metadata = response_json(response)
            cutoffs = set(re.findall(r"datetime'(\d{4}-\d{2}-\d{2})T", json.dumps(metadata['exploration'], ensure_ascii=False)))
            if len(cutoffs) != 1:
                raise ValueError('Revisar el límite de fechas del informe ' + key)
            cutoff = next(iter(cutoffs))
            template['modelId'] = metadata['models'][0]['id']
            template['refreshed'] = metadata['models'][0]['LastRefreshTime']
            template['cutoff'] = cutoff
            for where in command(template['query'])['Query']['Where']:
                comparison = where.get('Condition', {}).get('Comparison')
                if comparison and comparison.get('Left', {}).get('Column', {}).get('Property') == 'Fecha Tren Produccion':
                    comparison['Right']['DateSpan']['Expression']['Literal']['Value'] = "datetime'" + cutoff + "T00:00:00'"
        (HERE / 'renfe-queries.json').write_text(json.dumps(templates, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    groups = {'av': 'AVE y Larga Distancia', 'avant': 'Avant', 'regional': 'Regional'}
    # La fecha límite es la misma que aplica la publicación oficial, no la fecha
    # de descarga. En la edición inicial: datos hasta octubre de 2026.
    cutoffs = [template.get('cutoff') or next(re.finditer(r"datetime'(\d{4}-\d{2}-\d{2})T", json.dumps(template)))[1] for template in templates.values()]
    latest = dt.date.fromisoformat(min(cutoffs)) - dt.timedelta(days=1)
    periods = [(latest.year, m) for m in range(1, latest.month + 1)]
    result = []
    for kind in templates:
        names = ['Cercanías'] if kind == 'cercanias' else [groups[kind]]
        print(kind, flush=True)
        tasks = [(year, month, name) for year, month in periods for name in names]
        for offset in range(0, len(tasks), 5):
            batch = tasks[offset:offset + 5]
            queries = [(all_nuclei_query if kind == 'cercanias' else monthly_query)(templates[kind], year, month) for year, month, name in batch]
            raw = execute(templates[kind], queries)
            for (year, month, name), data in zip(batch, raw):
                for decoded in rows(data):
                    values = [None if decoded.get('M' + str(i)) is None else float(decoded['M' + str(i)]) for i in range(7)]
                    if values[0] is None or values[0] <= 0:
                        continue
                    total, *rest = values
                    counts = rest[:4]
                    if any(v is None or v < 0 or v > total for v in counts) or counts != sorted(counts):
                        raise ValueError('Umbrales de puntualidad no coherentes: ' + str(values))
                    nucleus = decoded.get('G0') if kind == 'cercanias' else None
                    result.append({'month': f'{year}-{month:02d}', 'kind': kind, 'scope': 'nucleus' if nucleus else 'service',
                                   'name': nucleus or name,
                                   'trains': int(total), 'onTime': [int(v) for v in counts], 'meanDelayed': rest[4], 'meanAll': rest[5]})
            print(kind, min(offset + 5, len(tasks)), '/', len(tasks), flush=True)
    output = {'source': 'Renfe · informes mensuales de puntualidad', 'thresholds': [5, 15, 30, 60],
              'refreshed': {k: v['refreshed'] for k, v in templates.items()}, 'rows': result}
    (CACHE / 'renfe-monthly.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('Monthly rows:', len(result), flush=True)


if __name__ == '__main__':
    main()
