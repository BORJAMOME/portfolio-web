"""Fuentes oficiales de las nuevas tarjetas del inicio. Caché inmutable por defecto.

python tools/inicio-analisis/download.py [--refresh] [--only=<nombre>]
"""
import concurrent.futures
import hashlib
import json
import sys
import urllib.request
from pathlib import Path
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/inicio-analisis'
EUROSTAT = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'
SOURCES = {
    'euro-passengers': EUROSTAT + 'rail_pa_total?lang=EN&freq=A&unit=THS_PAS&sinceTimePeriod=2000',
    'euro-highspeed': EUROSTAT + 'rail_if_line_sp?lang=EN&freq=A&geo=ES&unit=KM&sinceTimePeriod=1990',
    # Todos los países: comparación europea solo con líneas dedicadas (las «adaptadas» no se definen igual en cada país).
    'euro-highspeed-all': EUROSTAT + 'rail_if_line_sp?lang=EN&freq=A&unit=KM&tra_infr=RL_DHSPD&sinceTimePeriod=1990',
    'euro-modal': EUROSTAT + 'tran_hv_psmod?lang=EN&freq=A&unit=PC&vehicle=TRN&geo=ES&geo=EU27_2020&sinceTimePeriod=2000',
    'euro-population': EUROSTAT + 'demo_pjan?lang=EN&freq=A&age=TOTAL&sex=T&unit=NR&sinceTimePeriod=2000',
    # Pasajeros de avión entre Madrid-Barajas y los aeropuertos de los cinco corredores de AV de la CNMC (ruta, ambos sentidos).
    'euro-air-pairs': EUROSTAT + 'avia_par_es?lang=EN&freq=A&unit=PAS&tra_meas=PAS_CRD&sinceTimePeriod=2015'
        + ''.join('&airp_pr=ES_LEMD_ES_' + code for code in ['LEBL', 'LEVC', 'LEAL', 'LEZL', 'LEMG', 'LEGR']),
    'ece-modes': 'https://www.ine.es/jaxi/files/tpx/es/csv_bdsc/55377.csv',
    'ece-time': 'https://www.ine.es/jaxi/files/tpx/es/csv_bdsc/55379.csv',
    'ece-vehicle': 'https://www.ine.es/jaxi/files/tpx/es/csv_bdsc/55378.csv',
    'renfe-gtfs': 'https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip',
    'cercanias-gtfs': 'https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip',
    'iryo-gtfs': 'https://deryclem.github.io/iryo-gtfs/gtfs-iryo.zip',
}
for code in ['TV1102', 'TV1316', 'TV1311', 'TV1100', 'TV1099', 'TV1324', 'TV1098']:
    SOURCES['ine-' + code] = 'https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/' + code + '?nult=400'

def filename(key):
    return key + ('.zip' if key.endswith('gtfs') else '.csv' if key.startswith('ece-') else '.json')

def download(key):
    target = CACHE / filename(key)
    if target.exists() and '--refresh' not in sys.argv:
        return {'source': key, 'status': 'cached', 'bytes': target.stat().st_size}
    request = urllib.request.Request(SOURCES[key], headers={'User-Agent': 'ManualFerroviario/1.0 (https://borjamora.es)', 'Accept': '*/*'})
    with urllib.request.urlopen(request, timeout=45) as response:
        payload = response.read()
    if target.suffix == '.json':
        json.loads(payload.decode('utf-8-sig'))
    temporary = target.with_suffix(target.suffix + '.tmp')
    temporary.write_bytes(payload)
    temporary.replace(target)
    return {'source': key, 'status': 'downloaded', 'bytes': len(payload), 'sha256': hashlib.sha256(payload).hexdigest()}

if __name__ == '__main__':
    CACHE.mkdir(parents=True, exist_ok=True)
    only = next((v.split('=', 1)[1] for v in sys.argv if v.startswith('--only=')), None)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        futures = {executor.submit(download, key): key for key in SOURCES if (not only or key == only) and not ('--statistics-only' in sys.argv and key.endswith('gtfs'))}
        failed = False
        for future in concurrent.futures.as_completed(futures):
            try:
                print(json.dumps(future.result()), flush=True)
            except Exception as error:
                print(json.dumps({'source': futures[future], 'error': str(error)}), flush=True)
                failed = True
        if failed:
            sys.exit(1)
