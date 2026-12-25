"""Reglas de renovar-urbanas.py con una red inventada: lo que se renueva y, sobre todo, lo que no se toca.

    python tools/visor/test-renovar-urbanas.py
"""
import copy
import importlib.util
import io
import json
import unittest
from pathlib import Path
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location('renovar', Path(__file__).with_name('renovar-urbanas.py'))
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)
HOY = '2027-01-04'
PARADAS = {'A': (-3.0, 40.0), 'B': (-3.0, 40.01), 'C': (-3.0, 40.02)}


def gtfs(viajes, desde='20270101', hasta='20270131', formas=None, tipo='1', rutas=('L1',)):
    """viajes: {trazado: paradas}; formas: {trazado: puntos} si no son las propias paradas."""
    t = {'routes': 'route_id,route_short_name,route_type\n' + ''.join(f'{r},{r},{tipo}\n' for r in rutas),
         'trips': 'route_id,service_id,trip_id,shape_id\n' + ''.join(f'{rutas[0]},S,v{s},{s}\n' for s in viajes),
         'stops': 'stop_id,stop_name,stop_lon,stop_lat\n' + ''.join(f'{p},{p},{x},{y}\n' for p, (x, y) in PARADAS.items()),
         'stop_times': 'trip_id,stop_id,stop_sequence\n' + ''.join(f'v{s},{p},{n}\n' for s, ps in viajes.items() for n, p in enumerate(ps)),
         'shapes': 'shape_id,shape_pt_sequence,shape_pt_lon,shape_pt_lat\n' + ''.join(
             f'{s},{n},{x},{y}\n' for s, ps in viajes.items() for n, (x, y) in enumerate((formas or {}).get(s) or [PARADAS[p] for p in ps])),
         'calendar': f'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nS,1,1,1,1,1,0,0,{desde},{hasta}\n'}
    b = io.BytesIO()
    with ZipFile(b, 'w') as z:
        for n, c in t.items():
            z.writestr(n + '.txt', c)
    return b.getvalue()


def publicado(k='red', net='red'):
    comun = {'network_id': net, 'network': 'Red', 'operator': 'Red', 'mode': 'metro', 'code': 'L1', 'color': None, 'source_id': k}
    cat = {'sources': {k: {'label': 'Red · GTFS oficial', 'sha256': '', 'valid_from': '2026-12-01', 'valid_to': '2026-12-31', 'retrieved': '2026-12-01',
                           'status': 'current', 'calendar_note': 'No había archivo.'}},
           'lines': [{'id': 'red-l1', 'name': 'Línea 1', 'route_ids': ['L1'], 'shape_ids': [k + ':todo'], 'stations': 3, 'status': 'current', 'source_date': '2026-12-01', **comun}],
           'geometry': {'features': [{'type': 'Feature', 'geometry': {'type': 'LineString', 'coordinates': [list(p) for p in PARADAS.values()]},
                                      'properties': {'line_id': 'red-l1', 'name': 'L1', 'status': 'current', 'shape_ids': ['todo'], **comun}}]}}
    urb = {'stations': {'features': [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': list(xy)},
                                      'properties': {'sid': k + ':' + p, 'code': p, 'name': p, 'network': 'Red', 'lines': ['red-l1'], 'source_id': k}} for p, xy in PARADAS.items()]}}
    return cat, urb


class Reglas(unittest.TestCase):
    def pasa(self, crudo, **o):
        cat, urb = publicado(**o)
        antes = copy.deepcopy((cat, urb))
        return R.renovar(next(iter(cat['sources'])), crudo, cat, urb, HOY, []), cat, urb, antes

    def intacto(self, crudo, motivo, **o):
        res, cat, urb, antes = self.pasa(crudo, **o)
        self.assertTrue(res.startswith('SIN TOCAR'), res)
        self.assertIn(motivo, res)
        self.assertEqual((cat, urb), antes)

    def test_renueva_con_los_dias_de_servicio(self):
        _, cat, urb, _ = self.pasa(gtfs({'todo': 'ABC'}))
        f = cat['sources']['red']
        self.assertEqual((f['valid_from'], f['valid_to'], f['retrieved']), ('2027-01-01', '2027-01-29', HOY))  # el 30 y el 31 son fin de semana
        self.assertNotIn('calendar_note', f)
        self.assertEqual(cat['lines'][0]['stations'], 3)

    def test_no_toca_nada_si_el_archivo_no_sirve(self):
        self.intacto(b'<html>403</html>', 'no se puede leer')
        self.intacto(gtfs({'todo': 'ABC'}, rutas=('L9',)), 'no trae viajes')
        self.intacto(gtfs({'todo': 'ABC'}, tipo='3'), 'no trae viajes')
        self.intacto(gtfs({'todo': 'ABC'}, '20261201', '20261215'), 'antes que el publicado')
        self.intacto(gtfs({'todo': 'ABC'}, '20261201', '20270102'), 'ya venció')

    def test_una_linea_recortada_conserva_paradas_y_trazado(self):
        res, cat, urb, _ = self.pasa(gtfs({'corto': 'AB'}))
        self.assertIn('se conserva', res)
        self.assertEqual([f['properties']['name'] for f in urb['stations']['features']], ['A', 'B', 'C'])
        self.assertEqual(cat['lines'][0]['shape_ids'], ['red:corto', 'red:todo'])
        self.assertEqual(len(cat['geometry']['features']), 2)

    def test_descarta_un_trazado_de_otra_linea(self):
        res, cat, _, _ = self.pasa(gtfs({'todo': 'ABC', 'malo': 'ABC'}, formas={'malo': [(-3.0, 40.0), (-2.5, 40.0)]}))
        self.assertIn('descartado', res)
        self.assertEqual(cat['lines'][0]['shape_ids'], ['red:todo'])

    def test_cercanias_por_carretera_lo_dice_en_la_ficha(self):
        cat, urb = publicado('renfe', 'renfe-10')
        cat['lines'][0]['code'] = 'C1'
        otra = copy.deepcopy(cat['lines'][0]) | {'id': 'renfe-10-c9', 'code': 'C9'}
        cat['lines'].append(otra)
        con_bus = gtfs({'todo': 'ABC'}, rutas=('10T1C1', '10T2C9'))
        b = io.BytesIO()
        with ZipFile(io.BytesIO(con_bus)) as a, ZipFile(b, 'w') as z:
            for n in a.namelist():
                z.writestr(n, 'route_id,route_short_name,route_type\n10T1C1,C1,2\n10T2C9,C9,3\n' if n == 'routes.txt' else a.read(n))
        res = R.renovar('renfe', b.getvalue(), cat, urb, HOY, [])
        self.assertFalse(res.startswith('SIN TOCAR'), res)
        self.assertIn('la C9 por carretera', otra['calendar_note'])
        self.assertNotIn('calendar_note', cat['lines'][0])


if __name__ == '__main__':
    unittest.main()
