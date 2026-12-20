"""Edición reproducible de las tarjetas de análisis; construir no accede a la red."""
import datetime as dt
import hashlib
import json
import sys
from pathlib import Path
from download import SOURCES, filename
from statistics import eurostat, europe, ine, cities, corridors, load
from scheduled import build as schedules, update_archive, reference_week
from ciudades_tren import compute as cities_rail
from aena import series as aena

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/inicio-analisis'
TODAY = dt.date.fromisoformat(next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--date=')), '2026-12-05'))


def main():
    monthly = load(CACHE / 'renfe-monthly.json')
    assert {row['kind'] for row in monthly['rows']} == {'av', 'avant', 'regional', 'cercanias'}, 'Informe mensual incompleto'
    for month in {row['month'] for row in monthly['rows']}:
        commuter = [row for row in monthly['rows'] if row['month'] == month and row['kind'] == 'cercanias']
        total = next(row for row in commuter if row['scope'] == 'service')
        nuclei = [row for row in commuter if row['scope'] == 'nucleus']
        assert sum(row['trains'] for row in nuclei) == total['trains'], 'No sumar dos veces el total de Cercanías'
        assert [sum(row['onTime'][i] for row in nuclei) for i in range(4)] == total['onTime'], 'Umbrales por núcleo incompatibles'
    dates = reference_week(CACHE, TODAY)
    offer, live = schedules(ROOT, CACHE, dates)
    # Archivo semanal (inicio-analisis/oferta-semanas.json): permite medias mensuales y anuales con semanas reales.
    weeks = update_archive(ROOT / 'inicio-analisis' / 'oferta-semanas.json', offer)
    result = {'version': 1, 'updated': TODAY.isoformat(), 'eurostat': eurostat(CACHE), 'europe': europe(CACHE), 'ine': ine(CACHE),
              'cities': cities(CACHE), 'corridors': corridors(CACHE, ROOT / 'visor-ferroviario/capas/cnmc.json'), 'offer': offer, 'offerWeeks': weeks, 'monthly': monthly, 'live': live}
    result['aena'] = aena(result['ine']['air_domestic']['points'])
    result['citiesRail'] = cities_rail(result['cities'], result['offer'])  # última clave: ciudades_tren.py la sustituye sola
    output = ROOT / 'inicio-analisis'
    output.mkdir(exist_ok=True)
    text = json.dumps(result, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('>', '\\u003e')
    (output / 'datos.json').write_text(text + '\n', encoding='utf-8', newline='\n')
    (output / 'datos.js').write_text('window.FerroAnalysisData=' + text + ';\n', encoding='utf-8', newline='\n')
    inputs = [{'id': key, 'url': url, 'file': filename(key), 'sha256': hashlib.sha256((CACHE / filename(key)).read_bytes()).hexdigest()}
              for key, url in SOURCES.items()]
    manifest = {'updated': TODAY.isoformat(), 'offerDates': dates, 'inputs': inputs,
                'reports': {k: {'resource': v['resource'], 'refreshed': monthly['refreshed'][k]} for k, v in load(Path(__file__).with_name('renfe-queries.json')).items()}}
    Path(__file__).with_name('sources.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(json.dumps({'bytes': len(text.encode()), 'cities': result['cities']['count'], 'comparisonYear': result['eurostat']['comparisonYear'],
                      'monthlyRows': len(monthly['rows']), 'liveNational': len(live['national']), 'liveCommuter': len(live['commuter'])}), flush=True)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
