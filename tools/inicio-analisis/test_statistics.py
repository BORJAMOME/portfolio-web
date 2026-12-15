import datetime as dt
import unittest
from scheduled import connection_spans, connections, deduplicate
from statistics import jsonstat, number
from ciudades_tren import cities_rail

def call(code, at, board=True, alight=True):
    return {'code': code, 'arr': at, 'dep': at, 'board': board, 'alight': alight}

def train(number, calls, operator='Renfe'):
    return {'operator': operator, 'number': number, 'calls': calls, 'days': {'2026-12-09'}}


class Data(unittest.TestCase):
    def test_jsonstat_indices_nulls_and_zero(self):
        data = {'id': ['geo', 'time'], 'size': [2, 2], 'dimension': {'geo': {'category': {'index': {'ES': 0, 'FR': 1}}}, 'time': {'category': {'index': {'2024': 0, '2025': 1}}}}, 'value': {'0': 0, '2': 9, '3': 12}}
        self.assertEqual(jsonstat(data, {'geo': 'ES', 'time': '2024'}), 0)
        self.assertIsNone(jsonstat(data, {'geo': 'ES', 'time': '2025'}))
        self.assertEqual(jsonstat(data, {'geo': 'FR', 'time': '2025'}), 12)
        with self.assertRaises(ValueError):
            jsonstat(data, {'geo': 'ES'})

    def test_spanish_numbers_not_missing_as_zero(self):
        self.assertEqual(number('53.248'), 53248)
        self.assertEqual(number('1.234,5'), 1234.5)
        self.assertEqual(number('0'), 0)
        for value in ['', '..', '...']:
            self.assertIsNone(number(value))

    def test_direct_pairs_permissions_direction_and_dwell(self):
        calls = [call('a', 100), call('b', 120, False, True), call('c', 150)]
        caps = {'a': 'A', 'b': 'B', 'c': 'C'}
        self.assertEqual(connections(calls, caps), {('A', 'B'): 20, ('A', 'C'): 50})
        self.assertNotIn(('C', 'A'), connections(calls, caps))
        calls[0]['arr'] = 90
        self.assertEqual(connections(calls, caps)['A', 'C'], 50)  # salida, no llegada al origen

    def test_spans_give_boarding_and_alighting_positions(self):
        calls = [call('a', 100), call('x', 110), call('y', 120), call('c', 150)]
        self.assertEqual(connection_spans(calls, {'a': 'A', 'c': 'C'}), {('A', 'C'): (50, 0, 3)})

    def test_same_capital_is_not_two_trains(self):
        calls = [call('a', 100), call('a2', 110), call('b', 130)]
        self.assertEqual(connections(calls, {'a': 'A', 'a2': 'A', 'b': 'B'}), {('A', 'B'): 20})

    def test_two_feeds_same_number_same_progress_are_one_train(self):
        a = train('12345', [call('a', 100), call('b', 120), call('c', 140)])
        b = train('12345', [call('a', 100), call('b', 120), call('extra', 130), call('c', 140)])
        groups = deduplicate([a, a, b], '2026-12-09')
        self.assertEqual(len(groups), 1)
        self.assertEqual(len(groups[0]), 2)

    def test_reused_number_or_one_shared_stop_does_not_merge(self):
        a = train('12345', [call('a', 100), call('b', 120)])
        different_time = train('12345', [call('a', 200), call('b', 220)])
        other_line = train('12345', [call('b', 120), call('c', 140)])
        other_operator = train('12345', [call('a', 100), call('b', 120)], 'iryo')
        self.assertEqual(len(deduplicate([a, different_time, other_line, other_operator], '2026-12-09')), 4)



class CitiesRail(unittest.TestCase):
    def test_spatial_assignment_homonyms_and_own_destinations(self):
        square = lambda x0, y0: {'type': 'Polygon', 'coordinates': [[[x0, y0], [x0 + 1, y0], [x0 + 1, y0 + 1], [x0, y0 + 1], [x0, y0]]]}
        demography = {'meta': {'municipalityDate': '2026-01-01', 'municipalitySource': 'ine'}, 'municipalities': {'features': [
            {'properties': {'id': '1', 'name': 'Torrent', 'province': 'Girona', 'population': 200, 'area': 1, 'density': 200}, 'geometry': square(10, 10)},
            {'properties': {'id': '2', 'name': 'Torrent', 'province': 'Valencia', 'population': 80000, 'area': 1, 'density': 80000}, 'geometry': square(0, 0)},
            {'properties': {'id': '3', 'name': 'Elche/Elx', 'province': 'Alicante', 'population': 230000, 'area': 1, 'density': 1}, 'geometry': square(5, 5)}]}}
        catalog = {'updated': 'x', 'stations': [
            {'location': [0.5, 0.5], 'operators': ['Renfe'], 'destinations': [1, 2], 'schedules': [{'operator': 'R', 'date': 'd', 'calls': 10}]},
            {'location': [0.6, 0.6], 'operators': ['FGV'], 'destinations': [0], 'schedules': [{'operator': 'F', 'date': 'd', 'calls': 5}]},
            {'location': [5.5, 5.5], 'operators': ['Renfe'], 'destinations': [0], 'schedules': [{'operator': 'R', 'date': 'd', 'calls': 7}]},
            {'location': [3, 3], 'operators': ['Renfe'], 'destinations': [], 'schedules': []}]}
        cities = {'groups': {'Ambos Sexos|Total': [{'name': 'Torrent', 'public': 10.0}, {'name': 'Elx/Elche', 'public': 5.0}]}}
        result = cities_rail(catalog, demography, cities)
        torrent = next(r for r in result['rows'] if r['name'] == 'Torrent')
        self.assertEqual((torrent['code'], torrent['stations'], torrent['calls'], torrent['destinations']), ('2', 2, 15, 1))
        self.assertEqual(torrent['networks'], ['FGV', 'Renfe'])
        self.assertEqual(result['assignedStations'], 3)
        with self.assertRaises(ValueError):
            cities_rail(catalog, demography, {'groups': {'Ambos Sexos|Total': [{'name': 'Inexistente', 'public': 1}]}})


if __name__ == '__main__':
    unittest.main()
