"""Descarga explícita de fuentes; --only=transport para una sola entrada.

No se ejecuta en el navegador ni en los builds ordinarios. Los archivos originales
se conservan fuera de Git; sources.json registra la huella de la edición publicada.
"""
import hashlib
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / '.cache/estaciones'
SOURCES = {
    'fgc': ('fgc.zip', 'https://www.fgc.cat/google/google_transit.zip'),
    'euskotren': ('euskotren.zip', 'https://opendata.euskadi.eus/transport/moveuskadi/euskotren/gtfs_euskotren.zip'),
    'mallorca': ('mallorca.zip', 'https://www.tib.org/documents/20124/478141/ctm-mallorca-es.zip/8481f8a8-7907-5118-4934-5b428b458ae7?t=1796304097428'),
    'fgv': ('fgv.zip', 'https://www.tramalicante.es/google_transit_feed/google_transit.zip'),
    'renfe': ('renfe-estaciones.csv', 'https://ssl.renfe.com/ftransit/Fichero_estaciones/estaciones.csv'),
    'provinces': ('provinces.json', 'https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_03M_2024_4326_LEVL_3.geojson'),
    'wikidata': ('wikidata.json', 'stations.sparql'),
    'transport': ('transport.json', 'transport.sparql'),
}

def main():
    only = next((arg.split('=', 1)[1] for arg in sys.argv if arg.startswith('--only=')), None)
    CACHE.mkdir(parents=True, exist_ok=True)
    for key, (filename, url) in SOURCES.items():
        if only and key != only:
            continue
        if url.endswith('.sparql'):
            url = 'https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': (HERE / url).read_text(encoding='utf-8'), 'format': 'json'})
        request = urllib.request.Request(url, headers={'User-Agent': 'ManualFerroviario/1.0 (https://borjamora.es)', 'Accept': 'application/sparql-results+json, application/json, */*'})
        with urllib.request.urlopen(request, timeout=100) as response:
            payload = response.read()
        if key == 'provinces':
            data = json.loads(payload)
            data['features'] = [f for f in data['features'] if f['properties'].get('CNTR_CODE') == 'ES']
            payload = json.dumps(data, ensure_ascii=False).encode('utf-8')
        temporary = CACHE / (filename + '.tmp')
        temporary.write_bytes(payload)
        temporary.replace(CACHE / filename)
        print(key, len(payload), hashlib.sha256(payload).hexdigest(), flush=True)

if __name__ == '__main__':
    main()
