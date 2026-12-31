"""OUIGO en preparar_horarios.py: trenes que siguen en una suspensión («salvo»), cierres que el PDF olvida en alguna página,
trayectos que no se venden como directos, días cambiados y filas del PDF con erratas.

    python tools/visor/test-horarios-ouigo.py
"""
import importlib.util
import json
import unittest
from datetime import date
from pathlib import Path

AQUI = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('horarios', AQUI / 'servicios' / 'preparar_horarios.py')
H = importlib.util.module_from_spec(spec)
spec.loader.exec_module(H)
CORTES = json.loads((AQUI.parents[1] / 'visor-ferroviario/capas/cortes.json').read_text(encoding='utf-8'))
PDF = json.loads((AQUI / 'servicios/fuentes/ouigo-horario-2026-2027.json').read_text(encoding='utf-8'))
ANDALUCIA = {'CÓRDOBA', 'SEVILLA', 'MÁLAGA'}


def circulan(origen, destino, dia):
    """Horas de salida de los trayectos origen > destino ese día, con las mismas reglas que el generador."""
    out = []
    for r in H.trayectos_ouigo(PDF):
        p, c = r['paradas'], r['calendario']
        rangos = [(set(x['days']), date.fromisoformat(x['from']), date.fromisoformat(x['to'])) for x in c['closed_ranges']] + H.cierres_pdf(p)
        if ((p[0][0], p[-1][0]) == (origen, destino) and dia.weekday() in c['weekdays'] and dia.isoformat() not in c['closed']
                and dia.isoformat() >= (c['start'] or '')
                and not any(dia.weekday() in d and a <= dia <= b for d, a, b in rangos)
                and not any(a <= dia <= b for a, b in H.dias_suspendidos(p, H.suspensiones(CORTES, 'ouigo')))):
            out.append(p[0][2])
    return sorted(out)


class Ouigo(unittest.TestCase):
    # Lo que vendía ventas.ouigo.com el 31-12-2026.
    def test_servicio_reducido(self):
        for dia in (date(2027, 1, 11), date(2027, 1, 13), date(2027, 1, 15), date(2027, 1, 17), date(2027, 2, 4)):
            self.assertEqual(circulan('MADRID', 'SEVILLA', dia), ['13:30', '19:55'], dia)
            self.assertEqual(circulan('SEVILLA', 'MADRID', dia), ['10:02', '17:02'], dia)
            self.assertEqual(circulan('MADRID', 'MÁLAGA', dia), ['09:55', '17:35'], dia)
            self.assertEqual(circulan('MÁLAGA', 'MADRID', dia), ['13:46', '21:10'], dia)
            self.assertEqual(circulan('CÓRDOBA', 'MÁLAGA', dia), ['11:43', '19:23'], dia)

    def test_vuelta_el_5_de_febrero(self):
        self.assertEqual(circulan('MADRID', 'SEVILLA', date(2027, 2, 5)), ['06:25', '11:40', '13:30', '19:55'])
        self.assertEqual(circulan('SEVILLA', 'MADRID', date(2027, 2, 5)), ['07:13', '10:02', '15:07', '17:02'])
        self.assertEqual(circulan('MÁLAGA', 'MADRID', date(2027, 2, 5)), ['06:23', '13:46', '21:10'])

    def test_cierres_que_el_pdf_olvida(self):
        for dia in (date(2027, 2, 6), date(2027, 2, 8)):  # sábado y lunes
            self.assertEqual(circulan('MADRID', 'SEVILLA', dia), ['06:25', '13:30', '19:55'], dia)
            self.assertEqual(circulan('SEVILLA', 'MADRID', dia), ['07:13', '10:02', '17:02'], dia)
        self.assertEqual(circulan('MADRID', 'MÁLAGA', date(2027, 2, 8)), ['09:55', '17:35', '19:05'])
        self.assertEqual(circulan('MADRID', 'MÁLAGA', date(2027, 2, 10)), ['09:55', '17:35'])  # miércoles
        self.assertEqual(circulan('CÓRDOBA', 'MÁLAGA', date(2027, 2, 10)), ['11:43', '19:23'])
        self.assertEqual(H.cierres_pdf([['MADRID', None, '20:50'], ['VALENCIA', '22:40', None]]), [])

    def test_directos_de_barcelona_y_zaragoza(self):
        for dia in (date(2027, 1, 13), date(2027, 1, 15), date(2027, 2, 5), date(2027, 4, 12)):
            self.assertEqual(circulan('BARCELONA', 'SEVILLA', dia), ['15:47'], dia)
            self.assertEqual(circulan('ZARAGOZA', 'SEVILLA', dia), ['17:28'], dia)
            self.assertEqual(circulan('ZARAGOZA', 'CÓRDOBA', dia), ['17:28'], dia)
            self.assertEqual(circulan('ZARAGOZA', 'MÁLAGA', dia), [], dia)
        self.assertEqual(circulan('SEVILLA', 'BARCELONA', date(2027, 1, 13)), [])
        self.assertEqual(circulan('SEVILLA', 'BARCELONA', date(2027, 1, 14)), ['17:02'])

    def test_barcelona_0750(self):
        for dia, sale in ((date(2027, 1, 11), True), (date(2027, 1, 13), False), (date(2027, 1, 14), False), (date(2027, 1, 15), True),
                          (date(2027, 1, 16), True), (date(2027, 1, 17), False), (date(2027, 2, 9), False), (date(2027, 4, 11), False), (date(2027, 4, 12), True)):
            self.assertEqual('07:50' in circulan('BARCELONA', 'MADRID', dia), sale, dia)
            self.assertEqual('09:19' in circulan('ZARAGOZA', 'MADRID', dia), sale, dia)

    def test_valladolid_y_segovia(self):
        for dia, ida, vuelta in ((date(2027, 1, 11), ['08:32', '10:45'], ['10:55', '12:57']), (date(2027, 1, 12), ['08:32'], ['10:55']),
                                 (date(2027, 1, 13), [], []), (date(2027, 1, 14), ['08:32', '10:45'], ['10:55', '12:57']),
                                 (date(2027, 1, 16), ['08:32', '10:45'], ['10:55', '12:57']), (date(2027, 2, 24), [], []),
                                 (date(2027, 3, 3), ['08:32'], ['10:55']), (date(2027, 3, 10), ['08:32'], ['10:55']),
                                 (date(2027, 4, 14), ['08:32', '10:45'], ['10:55', '12:57'])):
            self.assertEqual(circulan('MADRID', 'VALLADOLID', dia), ida, dia)
            self.assertEqual(circulan('MADRID', 'SEGOVIA', dia), ida, dia)
            self.assertEqual(circulan('VALLADOLID', 'MADRID', dia), vuelta, dia)
        for dia, sale in ((date(2027, 1, 12), []), (date(2027, 1, 13), []), (date(2027, 1, 14), ['06:35'])):
            self.assertEqual(circulan('MURCIA', 'VALLADOLID', dia), sale, dia)

    def test_valencia(self):
        diario, v = ['07:15', '12:15', '17:45', '21:15'], ['06:09', '10:27', '14:57', '20:54']
        for dia, ida, vuelta in ((date(2027, 1, 13), ['07:15', '17:45', '21:15'], ['06:09', '10:27', '20:54']), (date(2027, 1, 14), diario, v),
                                 (date(2027, 1, 15), sorted(diario + ['13:15']), sorted(v + ['15:57'])), (date(2027, 1, 16), diario, v),
                                 (date(2027, 1, 17), sorted(diario + ['13:15']), sorted(v + ['15:57'])), (date(2027, 3, 3), diario, v),
                                 (date(2027, 4, 15), diario, v), (date(2027, 4, 17), diario, v)):
            self.assertEqual(circulan('MADRID', 'VALENCIA', dia), ida, dia)
            self.assertEqual(circulan('VALENCIA', 'MADRID', dia), vuelta, dia)
        self.assertEqual(circulan('MADRID', 'CUENCA', date(2027, 1, 13)), ['07:15', '18:45', '21:15'])

    def test_alicante_murcia_y_elche(self):
        for dia, sale in ((date(2027, 1, 12), False), (date(2027, 1, 13), False), (date(2027, 1, 16), True), (date(2027, 1, 18), True), (date(2027, 3, 10), False)):
            self.assertEqual(circulan('MADRID', 'ALICANTE', dia), ['08:15', '14:15', '18:45'] if sale else ['08:15', '18:45'], dia)
            self.assertEqual(circulan('ALICANTE', 'MADRID', dia), ['07:51', '13:39', '17:57'] if sale else ['07:51', '13:39'], dia)
        self.assertEqual(circulan('MADRID', 'ALICANTE', date(2027, 3, 17)), ['08:15', '14:15', '18:45'])
        for dia, sale in ((date(2027, 1, 9), True), (date(2027, 1, 12), True), (date(2027, 1, 13), True), (date(2027, 1, 16), False), (date(2027, 1, 17), True),
                          (date(2027, 2, 9), True), (date(2027, 2, 10), True), (date(2027, 2, 13), False), (date(2027, 2, 27), False), (date(2027, 3, 6), True)):
            self.assertEqual(circulan('MADRID', 'MURCIA', dia), ['08:15', '17:15', '18:45'] if sale else ['08:15', '18:45'], dia)
            self.assertEqual(circulan('MURCIA', 'MADRID', dia), ['06:35', '12:35', '21:00'] if sale else ['06:35', '12:35'], dia)
        self.assertEqual(circulan('MADRID', 'ELCHE', date(2027, 1, 14)), ['08:15', '17:15', '18:45'])
        self.assertEqual(circulan('ELCHE', 'MADRID', date(2027, 1, 14)), ['07:03', '12:58', '21:24'])

    def test_corte_completo_y_otros_corredores(self):
        self.assertEqual(circulan('MADRID', 'SEVILLA', date(2026, 11, 20)), [])
        sin = [r for r in PDF['trayectos'] if not ANDALUCIA & {p[0] for p in r['paradas']}]
        self.assertTrue(sin)
        for r in sin:
            self.assertEqual(H.dias_suspendidos(r['paradas'], H.suspensiones(CORTES, 'ouigo')), [])
            if {'BARCELONA', 'ZARAGOZA', 'TARRAGONA'} & {p[0] for p in r['paradas']}:
                self.assertEqual(H.cierres_pdf(r['paradas']), [], r['paradas'])


if __name__ == '__main__':
    unittest.main()
