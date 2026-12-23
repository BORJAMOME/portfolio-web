import datetime as dt
import hashlib
import json
import unittest
from pathlib import Path
from build import direct_pairs, service_days, TODAY, END, JALON, SORIA, KEEP, inside, datevalue

ROOT = Path(__file__).resolve().parents[2]


class Timetables(unittest.TestCase):
    def test_permissions_direction_and_no_transfer(self):
        outbound = [('A', True, False), ('B', False, True), ('C', True, True)]
        self.assertEqual(direct_pairs(outbound), {('A', 'B'), ('A', 'C')})
        onward = [('C', True, True), ('D', True, True)]
        self.assertNotIn(('A', 'D'), direct_pairs(outbound) | direct_pairs(onward))
        self.assertEqual(direct_pairs([('A', True, True), ('A', True, True)]), set())

    def test_calendar_exceptions_and_feed_whitespace(self):
        tomorrow = TODAY + dt.timedelta(days=1)
        rows = {'calendar': [{'service_id': 'normal', 'start_date': TODAY.strftime('%Y%m%d'),
                              'end_date': END.strftime('%Y%m%d'), **{d: '1' for d in ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']}}],
                'calendar_dates': [{'service_id': 'normal', 'date': TODAY.strftime('%Y%m%d'), 'exception_type': '2'},
                                   {'service_id': 'extra', 'date': tomorrow.strftime('%Y%m%d'), 'exception_type': '1'}]}
        days = service_days(lambda name: rows.get(name, []))
        self.assertNotIn(TODAY, days['normal'])
        self.assertIn(tomorrow, days['normal'])
        self.assertEqual(days['extra'], {tomorrow})
        self.assertEqual(datevalue(' 20261214 '), dt.date(2026, 12, 14))

    def test_polygon_holes_exclude_foreign_territory(self):
        polygon = {'type': 'Polygon', 'coordinates': [[[0,0],[4,0],[4,4],[0,4],[0,0]], [[1,1],[2,1],[2,2],[1,2],[1,1]]]}
        self.assertTrue(inside([3,3], polygon))
        self.assertFalse(inside([1.5,1.5], polygon))
        self.assertFalse(inside([5,5], polygon))


class PublishedCatalogue(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / 'estaciones/catalogo.json').read_text(encoding='utf-8'))
        cls.stations = cls.data['stations']
        cls.by_id = {s['id']: s for s in cls.stations}

    def test_unique_stations_and_valid_destinations(self):
        self.assertEqual(self.data['count'], len(self.stations))
        self.assertEqual(len(self.by_id), len(self.stations))
        for i, station in enumerate(self.stations):
            self.assertTrue(station['community'])
            self.assertTrue(station['province'])
            self.assertTrue(station['operators'])
            self.assertTrue(-10 < station['location'][0] < 5 and 35 < station['location'][1] < 45)
            self.assertEqual(len(station['destinations']), len(set(station['destinations'])))
            self.assertNotIn(i, station['destinations'])
            self.assertTrue(all(0 <= j < len(self.stations) for j in station['destinations']))
        self.assertNotIn('Hendaia', [s['name'] for s in self.stations])

    def test_all_networks_and_shared_uic(self):
        self.assertEqual({s['id'] for s in self.data['sources']}, {'red-estatal','fgc','fgv','euskotren','mallorca','nuria','soller'})
        for operator in ['Renfe','OUIGO','iryo','FGC','FGV','Euskotren','SFM','Ferrocarril de Sóller']:
            self.assertTrue(any(operator in s['operators'] for s in self.stations), operator)
        self.assertTrue({'Renfe', 'FGC'} <= set(self.by_id['adif:78400']['operators']))  # Lleida-Pirineus
        self.assertNotIn('adif:37700', self.by_id)  # Puertollano: alias del mismo recinto
        self.assertIn('adif:37300', self.by_id)
        self.assertTrue(any('Cremallera de Núria' in s['lines'] for s in self.stations))

    def test_photographs_have_author_license_and_safe_hosts(self):
        for s in self.stations:
            if not s.get('photo'):
                continue
            photo = s['photo']
            self.assertRegex(photo['url'], r'^https://(?:upload|thumb)\.wikimedia\.org/')
            self.assertTrue(photo['page'].startswith('https://commons.wikimedia.org/'))
            self.assertRegex(photo['licenseUrl'], r'^https://(?:creativecommons\.org|commons\.wikimedia\.org)/')
            self.assertTrue(photo['author'] and photo['license'])
        self.assertTrue(self.data['mapPath'].startswith('M'))

    def test_national_direct_destinations_are_preserved(self):
        routes = json.loads((ROOT / 'visor-ferroviario/capas/rutas.json').read_text(encoding='utf-8'))
        activity = json.loads((ROOT / 'visor-ferroviario/capas/rutas-actividad.json').read_text(encoding='utf-8'))
        expected = set()
        for row in activity['rutas'].values():
            for start, end, mask in row['links']:
                a, b = [routes['estaciones'][j]['k'] for j in (start, end)]
                a, b = [('37300' if k == '37700' else k) for k in (a, b)]
                a, b = 'adif:' + a, 'adif:' + b
                if mask and a != b and a in self.by_id and b in self.by_id:
                    expected.add((a,b))
        actual = {(s['id'],self.stations[i]['id']) for s in self.stations for i in s['destinations']}
        # El catálogo es una edición fechada (sources.json); rutas-actividad.json se regenera cada semana. Con la misma
        # instantánea deben estar todos los pares. Con otra semana, los cambios reales de horarios (festivos, trenes nuevos)
        # dejan algunos fuera hasta reconstruir el catálogo; un fallo del generador perdería muchos más que el 1 %.
        manifest = json.loads((ROOT / 'tools/estaciones/sources.json').read_text(encoding='utf-8'))
        built = next(i['sha256'] for i in manifest['inputs'] if i['file'] == 'visor-ferroviario/capas/rutas-actividad.json')
        current = hashlib.sha256((ROOT / 'visor-ferroviario/capas/rutas-actividad.json').read_bytes()).hexdigest()
        missing = expected - actual
        if built == current:
            self.assertFalse(missing, sorted(missing)[:10])
        else:
            self.assertLessEqual(len(missing), len(expected) // 100, f'{len(missing)} de {len(expected)} pares directos fuera del catálogo: {sorted(missing)[:10]}')
        self.assertGreater(len(expected), 50000)


    def test_service_notices_and_kept_stations(self):
        # Avisan toda la línea Zaragoza-Teruel-Sagunto, Guadalajara-Plasencia de Jalón y el ramal de Soria (sin trenes) y La Garriga y Figaró (tren solo hacia Puigcerdà), y ninguna otra.
        for station in self.stations:
            partial = station['id'] in ('adif:77102', 'adif:77103')
            self.assertEqual('notice' in station, partial or station['id'].startswith('adif:67') or station['id'] in JALON | SORIA, station['name'])
            if 'notice' in station:
                self.assertEqual(station['notice']['trains'], partial, station['name'])
        self.assertTrue(KEEP <= set(self.by_id))
        for identity in ['adif:70200', 'adif:70600']:  # Guadalajara y Calatayud conservan trenes
            self.assertNotIn(identity, JALON)
        for identity in ['adif:77102', 'adif:77103', 'adif:79005', 'adif:79011']:
            station = self.by_id[identity]
            self.assertTrue(station['destinations'], identity)
            position = self.stations.index(station)
            for i in station['destinations']:
                self.assertIn(position, self.stations[i]['destinations'], self.stations[i]['name'])

    def test_state_offer_matches_timetables_by_code(self):
        # Códigos distintos no se funden (Medina del Campo y su AV); el recinto único de Puertollano suma sus dos códigos.
        from oferta import OPERATOR, state_schedules
        offer = json.loads((ROOT / 'visor-ferroviario/capas/estaciones-oferta.json').read_text(encoding='utf-8'))
        expected = state_schedules(offer)
        calls = {offer['estaciones'][row[0]][0]: row[1] for row in offer['fichas']}
        self.assertEqual(expected['adif:37300']['calls'], calls['37300'] + calls['37700'])
        for identity in ['adif:10500', 'adif:08240', 'adif:67206', 'adif:67207']:
            self.assertIn(identity, self.by_id)
        for identity, value in expected.items():
            if identity in self.by_id:
                published = next(s for s in self.by_id[identity]['schedules'] if s['operator'] == OPERATOR)
                self.assertEqual(published, value, identity + ': python tools/estaciones/oferta.py')
        self.assertNotEqual(self.by_id['adif:08240'].get('photo'), self.by_id['adif:10500'].get('photo'))
        self.assertEqual(self.by_id['adif:12009']['municipality'], 'El Espinar')

    def test_nearby_stops_exist(self):
        # Ni códigos de Wikidata sin nombre ni paradas propuestas o cerradas (NOT_IN_SERVICE en build.py).
        from build import NOT_IN_SERVICE
        for station in self.stations:
            for link in station['nearby']:
                self.assertNotRegex(link['name'], r'^Q\d+$', station['name'])
                if not link.get('lines'):
                    self.assertNotIn((link['name'], link['mode']), NOT_IN_SERVICE, station['name'])


if __name__ == '__main__':
    unittest.main()
