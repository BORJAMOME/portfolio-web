"""Resuelve fotografías libres y créditos de Commons. Guarda progreso por lote.

No descarga imágenes ni sustituye fotografías ausentes por imágenes de otra
estación. El navegador recibe únicamente URLs validadas de Wikimedia.
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/estaciones'
UA = 'ManualFerroviario/1.0 (https://borjamora.es; educational station catalogue)'


def plain(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', str(value or '')))).strip()


def main():
    cache_file = CACHE / 'commons.json'
    data = json.loads(cache_file.read_text(encoding='utf-8')) if cache_file.exists() else {}
    stations = json.loads((CACHE / 'catalogue-draft.json').read_text(encoding='utf-8'))['stations']
    names = list(dict.fromkeys(s['photoCandidate'] for s in sorted(stations, key=lambda s: -len(s['destinations'])) if s.get('photoCandidate')))
    missing = [name for name in names if name not in data or '--retry-missing' in sys.argv and not data[name]]
    print(json.dumps({'pending': len(missing), 'cached': len(data)}), flush=True)
    for offset in range(0, len(missing), 20):
        batch = missing[offset:offset + 20]
        query = {'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|mime',
                 'iiurlwidth': '900', 'titles': '|'.join('File:' + name for name in batch), 'redirects': '1', 'maxlag': '5'}
        url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(query)
        result = None
        for attempt in range(3):
            try:
                request = urllib.request.Request(url, headers={'User-Agent': UA})
                result = json.load(urllib.request.urlopen(request, timeout=30))
                if 'error' in result:
                    raise ValueError(result['error'].get('info', 'Error Commons'))
                break
            except Exception as error:
                print('Retry Commons:', offset, str(error)[:100], flush=True)
                time.sleep(2 + attempt * 3)
        if not result or 'query' not in result:
            continue
        found = {}
        for page in result['query'].get('pages', {}).values():
            info = next(iter(page.get('imageinfo', [])), None)
            if not info or not re.match(r'^https://(?:upload|thumb)\.wikimedia\.org/', info.get('thumburl', '')):
                continue
            if info.get('mime') not in ('image/jpeg', 'image/png', 'image/webp', 'image/tiff'):
                continue
            meta = {key: plain(value.get('value', '')) for key, value in info.get('extmetadata', {}).items()}
            license_name, license_url = meta.get('LicenseShortName', ''), meta.get('LicenseUrl', '')
            author = meta.get('Artist', '')
            if not (re.search(r'CC BY(?:-SA)?', license_name, re.I) or re.search(r'CC0|public domain', license_name, re.I)):
                continue
            if re.search(r'CC BY', license_name, re.I) and not author:
                continue
            if license_url.startswith('//'):
                license_url = 'https:' + license_url
            license_url = re.sub(r'^http://', 'https://', license_url)
            if not license_url:
                license_url = 'https://commons.wikimedia.org/wiki/Commons:Licensing#Public_domain'
            if not re.match(r'^https://(?:creativecommons\.org|commons\.wikimedia\.org)/', license_url):
                continue
            title = page['title'].removeprefix('File:')
            found[title.replace('_', ' ')] = {'url': info['thumburl'], 'page': info['descriptionurl'],
                                            'author': author or 'Wikimedia Commons', 'license': license_name,
                                            'licenseUrl': license_url}
        redirects = {row['from'].removeprefix('File:').replace('_', ' '): row['to'].removeprefix('File:').replace('_', ' ') for row in result['query'].get('redirects', [])}
        normalized = {row['from'].removeprefix('File:').replace('_', ' '): row['to'].removeprefix('File:').replace('_', ' ') for row in result['query'].get('normalized', [])}
        for name in batch:
            title = name.replace('_', ' ')
            title = normalized.get(title, title)
            title = redirects.get(title, title)
            data[name] = found.get(title)
        temporary = cache_file.with_suffix('.tmp')
        temporary.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        temporary.replace(cache_file)
        if offset % 100 == 0 or offset + 20 >= len(missing):
            print(json.dumps({'processed': min(offset + 20, len(missing)), 'available': sum(bool(value) for value in data.values())}), flush=True)
        time.sleep(.25)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
