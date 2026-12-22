"""Comprueba que el informe mensual de Renfe cuadra antes de usarlo (las mismas reglas que build.py).

    python check_monthly.py <renfe-monthly.json>    sale con 1 y lista los meses que no cuadran

La tarea semanal lo usa para conservar el informe publicado si el nuevo no cuadra (decisión de Borja, 22-12-2026):
el 22-12 la suma de los núcleos de Cercanías dejó de dar el total en algún mes y build.py paraba toda la publicación."""
import json
import sys


def problems(monthly):
    out = []
    kinds = {row['kind'] for row in monthly['rows']}
    if kinds != {'av', 'avant', 'regional', 'cercanias'}:
        out.append('informe incompleto: ' + ', '.join(sorted(kinds)))
    for month in sorted({row['month'] for row in monthly['rows']}):
        commuter = [row for row in monthly['rows'] if row['month'] == month and row['kind'] == 'cercanias']
        totals = [row for row in commuter if row['scope'] == 'service']
        nuclei = [row for row in commuter if row['scope'] == 'nucleus']
        if len(totals) != 1:
            out.append(f'{month}: {len(totals)} filas de total de Cercanías')
            continue
        total = totals[0]
        trains = sum(row['trains'] for row in nuclei)
        if trains != total['trains']:
            out.append(f"{month}: núcleos {trains} trenes, total {total['trains']}")
        elif [sum(row['onTime'][i] for row in nuclei) for i in range(4)] != total['onTime']:
            out.append(f'{month}: umbrales de puntualidad por núcleo distintos del total')
    return out


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    found = problems(json.loads(open(sys.argv[1], encoding='utf-8').read()))
    for line in found:
        print(line)
    sys.exit(1 if found else 0)
