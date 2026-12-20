"""Transformaciones estadísticas: unidades, denominadores y ausencias explícitos."""
import csv
import json
import math
from collections import defaultdict
from pathlib import Path


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def jsonstat(data, selections, status=False):
    index = 0
    for dimension, size in zip(data['id'], data['size']):
        value = selections.get(dimension)
        categories = data['dimension'][dimension]['category']['index']
        if value is None:
            if size != 1:
                raise ValueError('Dimensión sin elegir: ' + dimension)
            position = 0
        elif value not in categories:
            return None
        else:
            position = categories[value]
        index = index * size + position
    values = data.get('status' if status else 'value', {})
    result = values[index] if isinstance(values, list) and index < len(values) else values.get(str(index)) if isinstance(values, dict) else None
    if not status and result is not None and (not isinstance(result, (int, float)) or not math.isfinite(result)):
        raise ValueError('Observación estadística no numérica')
    return result


def eurostat(cache):
    passengers = load(cache / 'euro-passengers.json')
    population = load(cache / 'euro-population.json')
    network = load(cache / 'euro-highspeed.json')
    years = sorted(passengers['dimension']['time']['category']['index'])
    countries = []
    for code, label in passengers['dimension']['geo']['category']['label'].items():
        if len(code) != 2 or code == 'EU':
            continue
        points = []
        for year in years:
            trips = jsonstat(passengers, {'geo': code, 'time': year})
            residents = jsonstat(population, {'geo': code, 'time': year})
            flags = [jsonstat(source, {'geo': code, 'time': year}, True) or '' for source in (passengers, population)]
            flag = ''.join(dict.fromkeys(''.join(flags)))
            value = round(trips * 1000 / residents, 3) if trips is not None and residents and residents > 0 else None
            points.append([year, value, flag])
        countries.append({'code': code, 'name': label, 'points': points})
    spain = next(c for c in countries if c['code'] == 'ES')
    latest = next(year for year, value, _ in reversed(spain['points']) if value is not None and
                  sum(any(y == year and v is not None for y, v, _ in c['points']) for c in countries) >= 20)
    annual = [[year, None if (v := jsonstat(passengers, {'geo': 'ES', 'time': year})) is None else v / 1000,
               jsonstat(passengers, {'geo': 'ES', 'time': year}, True) or ''] for year in years]
    highspeed = []
    for year in sorted(network['dimension']['time']['category']['index']):
        dedicated = jsonstat(network, {'tra_infr': 'RL_DHSPD', 'time': year})
        upgraded = jsonstat(network, {'tra_infr': 'RL_UHSPD', 'time': year})
        flag = ''.join(sorted(set((jsonstat(network, {'tra_infr': 'RL_DHSPD', 'time': year}, True) or '') +
                                   (jsonstat(network, {'tra_infr': 'RL_UHSPD', 'time': year}, True) or ''))))
        # Una categoría ausente no equivale a cero kilómetros.
        total = dedicated + upgraded if dedicated is not None and upgraded is not None else None
        highspeed.append([year, total, dedicated, upgraded, flag])
    return {'countries': countries, 'comparisonYear': latest, 'passengers': annual, 'highspeed': highspeed,
            'updated': {'passengers': passengers['updated'], 'population': population['updated'], 'highspeed': network['updated']}}


EU27 = ['BE', 'BG', 'CZ', 'DK', 'DE', 'EE', 'IE', 'EL', 'ES', 'FR', 'HR', 'IT', 'CY', 'LV', 'LT', 'LU', 'HU', 'MT', 'NL', 'AT', 'PL', 'PT', 'RO', 'SI', 'SK', 'FI', 'SE']


def europe(cache):
    """Comparaciones homogéneas con Europa. Alta velocidad: solo líneas dedicadas (RL_DHSPD); media simple de los
    Estados de la UE-27 con más de 0 km y dato ese año (España incluida). Reparto modal: % del tren en los
    pasajeros-km terrestres (tran_hv_psmod), España frente al agregado UE-27 que publica Eurostat."""
    network = load(cache / 'euro-highspeed-all.json')
    modal = load(cache / 'euro-modal.json')
    highspeed = []
    for year in sorted(network['dimension']['time']['category']['index']):
        values = [(code, jsonstat(network, {'geo': code, 'time': year})) for code in EU27]
        positive = [v for _, v in values if v is not None and v > 0]
        spain = dict(values).get('ES')
        if not positive:
            continue
        highspeed.append([year, None if spain is None else round(spain, 3), round(sum(positive) / len(positive), 3), len(positive)])
    years = sorted(modal['dimension']['time']['category']['index'])
    share = [[year, jsonstat(modal, {'geo': 'ES', 'time': year}), jsonstat(modal, {'geo': 'EU27_2020', 'time': year})] for year in years]
    share = [row for row in share if row[1] is not None or row[2] is not None]
    return {'highspeedDedicated': highspeed, 'modalShare': share,
            'updated': {'highspeed': network['updated'], 'modal': modal['updated']}}


def ine(cache):
    result = {}
    names = {'TV1102': 'total', 'TV1316': 'av', 'TV1311': 'rest_ld', 'TV1100': 'md', 'TV1099': 'ld', 'TV1324': 'air_peninsula', 'TV1323': 'air_mainland_islands', 'TV1322': 'air_interisland', 'TV1098': 'air_domestic'}
    for code, key in names.items():
        data = load(cache / ('ine-' + code + '.json'))
        points = []
        for observation in data['Data']:
            month = observation['FK_Periodo']
            if not isinstance(month, int) or not 1 <= month <= 12:
                raise ValueError('Periodo mensual inesperado en ' + code)
            amount = observation.get('Valor')
            if amount is not None and (not isinstance(amount, (int, float)) or not math.isfinite(amount) or amount < 0):
                raise ValueError('Valor INE no válido: ' + code)
            points.append([f"{observation['Anyo']:04d}-{month:02d}", None if amount is None else amount / 1000])
        points.sort()
        if len({point[0] for point in points}) != len(points):
            raise ValueError('Meses duplicados en ' + code)
        result[key] = {'code': code, 'name': data.get('Nombre', ''), 'points': points}
    av, rest, ld = [dict(result[key]['points']) for key in ['av', 'rest_ld', 'ld']]
    for month in av.keys() & rest.keys() & ld.keys():
        if all(value is not None for value in (av[month], rest[month], ld[month])) and abs(av[month] + rest[month] - ld[month]) > .0021:
            raise ValueError('Larga distancia ya incluye AV; discrepancia INE en ' + month)
    # Avión insular = península–islas + interinsular; con el peninsular tiene que sumar el total interior que publica el INE.
    inside, mainland, crossing, between = [dict(result[key]['points']) for key in ['air_domestic', 'air_peninsula', 'air_mainland_islands', 'air_interisland']]
    islands = []
    for month in sorted(crossing.keys() & between.keys()):
        amount = None if crossing[month] is None or between[month] is None else round(crossing[month] + between[month], 3)
        if amount is not None and mainland.get(month) is not None and inside.get(month) is not None and abs(amount + mainland[month] - inside[month]) > .0021:
            raise ValueError('El avión peninsular e insular no suman el interior; discrepancia INE en ' + month)
        islands.append([month, amount])
    del result['air_mainland_islands'], result['air_interisland']
    result['air_islands'] = {'code': 'TV1323+TV1322', 'name': 'Aéreo: Península–resto del territorio + interinsular. Viajeros transportados. Total Nacional.', 'points': islands}
    return result


def number(text):
    value = text.strip().replace('\u00a0', '')
    if not value or value in {'.', '..', '...', '-', 'NA', 'N/A'}:
        return None
    amount = float(value.replace('.', '').replace(',', '.'))
    if not math.isfinite(amount) or amount < 0:
        raise ValueError('Valor municipal no válido')
    return amount


def cities(cache):
    tables = {}
    dimensions = {'modes': 'Medio de transporte', 'vehicle': 'Tipo de vehículo', 'time': 'Tiempo diario'}
    names, sexes, ages = set(), set(), set()
    for kind, dimension in dimensions.items():
        values = {}
        with (cache / ('ece-' + kind + '.csv')).open(encoding='utf-8-sig', newline='') as source:
            for row in csv.DictReader(source, delimiter=';'):
                city, sex, age = row['Municipios'], row['Sexo'], row['Edad']
                names.add(city); sexes.add(sex); ages.add(age)
                key = city, sex, age
                if row[dimension] in values.setdefault(key, {}):
                    raise ValueError('Categoría municipal repetida')
                values[key][row[dimension]] = number(row['Total'])
        tables[kind] = values
    def share(values, categories):
        total = values.get('Total')
        amounts = [values.get(category) for category in categories]
        if total is None or total <= 0 or any(v is None for v in amounts):
            return None
        return round(sum(amounts) * 100 / total, 4)
    groups = {}
    for sex in sorted(sexes):
        for age in sorted(ages):
            rows = []
            for city in sorted(names):
                key = city, sex, age
                modes, vehicle, time = [tables[kind].get(key, {}) for kind in ['modes', 'vehicle', 'time']]
                rows.append({'name': city, 'public': share(modes, ['Público']), 'walking': share(modes, ['Andando']),
                             'car': share(vehicle, ['Coche']), 'long': share(time, ['Entre 60 y 89 minutos', '90 minutos o más']),
                             'bases': [modes.get('Total'), vehicle.get('Total'), time.get('Total')]})
            groups[sex + '|' + age] = rows
    return {'year': 2021, 'count': len(names), 'sexes': sorted(sexes), 'ages': sorted(ages), 'groups': groups}


# Corredores CNMC → aeropuertos del otro extremo (desde Madrid-Barajas, LEMD).
AIR_CORRIDORS = [('Madrid-Barcelona', 'Madrid–Barcelona', ['LEBL']), ('Madrid-Valencia', 'Madrid–Valencia', ['LEVC']),
                 ('Madrid-Alicante', 'Madrid–Alicante', ['LEAL']), ('Madrid-Sevilla', 'Madrid–Sevilla', ['LEZL']),
                 ('Madrid-Málaga/Granada', 'Madrid–Málaga/Granada', ['LEMG', 'LEGR'])]


def corridors(cache, cnmc_path):
    """Viajeros de AV (CNMC, millones) y de avión (Eurostat avia_par_es, millones) por corredor y año común.
    Sin el fichero o sin la serie por corredor devuelve None: la tarjeta sigue con la vista nacional."""
    air_file, cnmc_file = cache / 'euro-air-pairs.json', Path(cnmc_path)
    if not air_file.exists() or not cnmc_file.exists():
        return None
    air, cnmc = load(air_file), load(cnmc_file)
    rail = cnmc.get('anual_corredor')
    if not rail:
        return None
    years = sorted(air['dimension']['time']['category']['index'])
    rows = []
    for key, name, airports in AIR_CORRIDORS:
        points = []
        for year in years:
            values = [jsonstat(air, {'airp_pr': 'ES_LEMD_ES_' + code, 'time': year}) for code in airports]
            plane = None if any(v is None for v in values) else round(sum(values) / 1e6, 3)
            train = rail.get(key, {}).get(year)
            if plane is not None or train is not None:
                points.append([year, train, plane])
        rows.append({'key': key, 'name': name, 'airports': ['LEMD'] + airports, 'points': points})
    common = [y for y in years if all(any(p[0] == y and p[1] is not None and p[2] is not None for p in r['points']) for r in rows)]
    return {'rows': rows, 'years': common, 'cnmcQuarter': cnmc.get('ultimo_trimestre')}
