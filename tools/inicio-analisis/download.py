"""Fuentes oficiales de las nuevas tarjetas del inicio. Caché inmutable por defecto.

python tools/inicio-analisis/download.py [--refresh] [--only=<nombre>]
"""
import concurrent.futures
import hashlib
import json
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parents[2]
# www.ine.es (los CSV «ece-*») envía solo su certificado y no el intermedio de la FNMT
# («AC Componentes Informáticos»). Los navegadores y Windows lo descargan solos (extensión AIA); Python con OpenSSL, como el
# runner de GitHub (Linux), no: «CERTIFICATE_VERIFY_FAILED: unable to get local issuer certificate». Se añade ese
# intermedio, y solo para ese host: la raíz «AC RAIZ FNMT-RCM» ya está en el almacén del sistema. Origen del certificado:
# http://www.cert.fnmt.es/certs/ACCOMP.crt (URL AIA del certificado de www.ine.es); SHA-256
# F0:38:42:1F:07:F2:0D:63:A2:0D:36:91:E5:A1:78:AB:84:59:EB:E5:70:C1:64:7B:76:90:55:4E:F2:38:76:AB; caduca el 24-06-2028.
# Con truststore instalado (Windows o macOS) la verificación la hace el sistema operativo, que sí descarga el intermedio, y
# este certificado extra no cambia nada; sin truststore (el runner de GitHub) es lo que hace que funcione.
EXTRA_CA = {'www.ine.es': Path(__file__).resolve().parent / 'certs' / 'fnmt-ac-componentes-informaticos.pem'}

def ssl_context(url, base_cafile=None):
    """Contexto TLS con el intermedio que falta para ese host, o None (el predeterminado) si no hace falta.
    `base_cafile` sustituye al almacén del sistema (solo en las pruebas)."""
    extra = EXTRA_CA.get(urllib.parse.urlsplit(url).hostname)
    if extra is None:
        return None
    context = ssl.create_default_context(cafile=base_cafile)
    context.load_verify_locations(cafile=str(extra))
    return context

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
for code in ['TV1102', 'TV1316', 'TV1311', 'TV1100', 'TV1099', 'TV1324', 'TV1323', 'TV1322', 'TV1098']:
    SOURCES['ine-' + code] = 'https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/' + code + '?nult=400'

def filename(key):
    return key + ('.zip' if key.endswith('gtfs') else '.csv' if key.startswith('ece-') else '.json')

def download(key):
    target = CACHE / filename(key)
    if target.exists() and '--refresh' not in sys.argv:
        return {'source': key, 'status': 'cached', 'bytes': target.stat().st_size}
    request = urllib.request.Request(SOURCES[key], headers={'User-Agent': 'ManualFerroviario/1.0 (https://borjamora.es)', 'Accept': '*/*'})
    host = urllib.parse.urlsplit(SOURCES[key]).hostname
    try:
        with urllib.request.urlopen(request, timeout=45, context=ssl_context(SOURCES[key])) as response:
            payload = response.read()
    except urllib.error.URLError as error:
        # urlopen envuelve los fallos TLS en URLError (reason = ssl.SSLError).
        if host in EXTRA_CA and isinstance(error.reason, ssl.SSLError):
            raise urllib.error.URLError(f'{error.reason}. Si {host} cambió de certificado intermedio, hay que actualizar '
                                        f'tools/inicio-analisis/certs/{EXTRA_CA[host].name} (ver el comentario de download.py)') from error
        raise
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
