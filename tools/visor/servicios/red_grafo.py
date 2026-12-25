"""Grafo de la red ferroviaria IGN para inferir el trazado de un servicio entre paradas.

El trazado resultante es el camino de menor coste por la red IGN entre paradas
consecutivas acreditadas por el horario. No es un dato del operador: se publica
siempre como «trazado inferido sobre la red IGN» y se descarta si no hay camino
o si el rodeo frente a la distancia en línea recta es anómalo.
"""
import heapq
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CAPAS = ROOT / "../../../visor-ferroviario/capas"
EN_OBRAS = CAPAS / "en-obras.json"
CONEXIONES = ROOT / "fuentes" / "conexiones-red.json"   # uniones que faltan en el IGN, con su evidencia


def sin_abrir(path=EN_OBRAS):
    """Tramos (posición en la red) de las líneas en obras de tools/visor/obras.json: el IGN las dibuja como vía, pero ningún
    tren puede pasar por ellas. Los índices van guardados como saltos acumulados."""
    out = set()
    if path.exists():
        for obra in json.loads(path.read_text(encoding="utf-8"))["obras"]:
            i = 0
            for salto in obra["tramos"]:
                i += salto
                out.add(i)
    return out


def haversine(a, b):
    lat1, lat2 = math.radians(a[1]), math.radians(b[1])
    dlat, dlon = lat2 - lat1, math.radians(b[0] - a[0])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371008.8 * 2 * math.asin(min(1, math.sqrt(h)))


def key(point):
    # Los extremos de los tramos IGN coinciden al centímetro; se redondea a ~1 cm.
    return (round(point[0], 7), round(point[1], 7))


def anchos(path=CAPAS / "ancho.json"):
    """Ancho de los tramos a los que el IGN no se lo da (la mitad de la red), el mismo que usa el visor: id -> 1435, 1668,
    1000 o "mixed" (tercer carril o las dos vías). "narrow" son redes métricas y tranvías sin ancho documentado."""
    out = {}
    if path.exists():
        for clave, ids in json.loads(path.read_text(encoding="utf-8"))["groups"].items():
            ancho = clave.split("|")[0]
            if ancho != "unknown":
                valor = int(ancho) if ancho.isdigit() else 1000 if ancho == "narrow" else ancho
                out.update(("FFCC_TR" + i, valor) for i in ids)
    return out


SNAP = 3.0          # la distancia parada–vía cuenta tres veces: el tren sale de la vía más próxima
FORBIDDEN = 50.0    # peso de las vías por las que ese tren no puede circular


class Red:
    def __init__(self, path=ROOT / "fuentes" / "red-ign.geojson"):
        # Red IGN con 7 decimales y solo id, length_m y nominalgauge (datos.json, a 5 decimales, cambia los caminos).
        data = json.loads(path.read_text(encoding="utf-8"))
        self.nodes = {}
        self.coords = []
        self.adj = []
        self.edges = []
        cerrados, ancho = sin_abrir(), anchos()
        for fid, feature in enumerate(data["features"]):
            if fid in cerrados:
                continue
            p = feature["properties"]
            line = feature["geometry"]["coordinates"]
            a, b = self._node(line[0]), self._node(line[-1])
            if a == b:
                continue
            length = p.get("length_m") or sum(haversine(x, y) for x, y in zip(line, line[1:]))
            gauge = ancho.get(p.get("id")) or p.get("nominalgauge") or p.get("ancho_mm")
            index = len(self.edges)
            self.edges.append({"a": a, "b": b, "len": length, "gauge": gauge, "line": line, "id": p.get("id"), "fid": fid})
            self.adj[a].append((b, index))
            self.adj[b].append((a, index))
        for c in json.loads(CONEXIONES.read_text(encoding="utf-8"))["conexiones"]:
            a, b = (self.nodes[key(p)] for p in c["nodos"])   # sin tramo propio: une dos que ya existen (fid None)
            self.adj[a].append((b, len(self.edges)))
            self.adj[b].append((a, len(self.edges)))
            self.edges.append({"a": a, "b": b, "len": haversine(*c["nodos"]), "gauge": "mixed", "line": c["nodos"], "id": c["id"], "fid": None})
        self._cells = {}   # celda de 0,02° -> tramos que la cruzan, para enganchar una parada a mitad de un tramo
        for index, e in enumerate(self.edges):
            if e["fid"] is None:
                continue
            for (x1, y1), (x2, y2) in zip(e["line"], e["line"][1:]):
                n = int(max(abs(x2 - x1), abs(y2 - y1)) / 0.01) + 1
                for i in range(n + 1):
                    self._cells.setdefault((math.floor((x1 + (x2 - x1) * i / n) * 50), math.floor((y1 + (y2 - y1) * i / n) * 50)), set()).add(index)
        self._stops, self._half, self._legs = {}, {}, {}

    def _node(self, point):
        # El IGN escribe a veces el mismo extremo con la última cifra distinta en cada tramo (1 cm): es el mismo nodo.
        # Son 13 uniones en toda la red; los siguientes extremos más próximos sin unir ya están a 74 cm.
        k = key(point)
        if k not in self.nodes:
            near = next((c for dx in (0, -1e-7, 1e-7) for dy in (0, -1e-7, 1e-7) for c in [key((k[0] + dx, k[1] + dy))] if c in self.nodes), None)
            if near is None:
                self.nodes[k] = len(self.coords)
                self.coords.append(k)
                self.adj.append([])
            else:
                self.nodes[k] = self.nodes[near]
        return self.nodes[k]

    def _snap(self, point, index):
        """Distancia de la parada a un tramo y metros desde ese punto hasta cada extremo, siguiendo la vía."""
        kx, best, run = math.cos(math.radians(point[1])), (math.inf, 0), 0
        line = self.edges[index]["line"]
        for p, q in zip(line, line[1:]):
            dx, dy = (q[0] - p[0]) * kx, q[1] - p[1]
            length = math.hypot(dx, dy)
            t = max(0, min(1, ((point[0] - p[0]) * kx * dx + (point[1] - p[1]) * dy) / length ** 2)) if length else 0
            d = math.hypot((p[0] - point[0]) * kx + t * dx, p[1] - point[1] + t * dy)
            if d < best[0]:
                best = (d, run + t * length)
            run += length
        return best[0] * 111195, best[1] * 111195, (run - best[1]) * 111195

    def stops(self, point, kind, radius=1500):
        """Nodos por los que puede pasar un tren que para en `point`: nodo -> coste. Solo cuentan las vías de su ancho, y la
        parada puede caer a mitad de un tramo (muchas lo hacen: el IGN solo tiene nodos en los extremos)."""
        k = (tuple(point), kind)
        if k not in self._stops:
            weight, found, half = weight_for(kind), {}, {}
            cx, cy = math.floor(point[0] * 50), math.floor(point[1] * 50)
            near = {i for dx in (-1, 0, 1) for dy in (-1, 0, 1) for i in self._cells.get((cx + dx, cy + dy), ())}
            for i in near:
                if weight(self.edges[i]) >= FORBIDDEN:
                    continue
                d, to_a, to_b = self._snap(point, i)
                if d <= radius:
                    for n, along in ((self.edges[i]["a"], to_a), (self.edges[i]["b"], to_b)):
                        cost = 2 * (SNAP * d + along)   # ida y vuelta: es lo que recorre un tren que da la vuelta en la parada
                        if cost < found.get(n, math.inf):
                            found[n] = cost
                            half[n] = i if along > (to_a + to_b) / 2 else None
            order = sorted(found, key=found.get)
            self._stops[k] = {n: found[n] for n in order[:24]}
            self._half[k] = half
        return self._stops[k]

    def _leg(self, starts, b, kind, direct):
        """Dijkstra desde todos los nodos de salida a la vez. Nodo de llegada -> (coste, nodo de salida, aristas)."""
        base = min(starts.values())
        k = (tuple(sorted((n, round(c - base)) for n, c in starts.items())), tuple(b), kind)
        if k not in self._legs:
            weight, ends = weight_for(kind), self.stops(b, kind)
            best, previous, heap, left, limit = {}, {}, [], set(ends), (direct * 4 + 30000) * 3
            for n, c in starts.items():
                best[n] = c - base
                heapq.heappush(heap, (c - base, n))
            done = {}
            while heap and left:
                cost, node = heapq.heappop(heap)
                if cost > best[node]:
                    continue
                if cost > limit:
                    break
                if node in left:
                    left.discard(node)
                    done[node] = cost
                    limit = min(limit, cost + 30000)   # las demás vías de la estación, si quedan a un rodeo razonable
                for other, edge in self.adj[node]:
                    c = cost + self.edges[edge]["len"] * weight(self.edges[edge])
                    if c < best.get(other, math.inf):
                        best[other], previous[other] = c, (node, edge)
                        heapq.heappush(heap, (c, other))
            out = {}
            for n, cost in done.items():
                chain, node = [], n
                while node in previous:
                    node, edge = previous[node]
                    chain.append(edge)
                out[n] = (cost + ends[n], node, chain[::-1])
            self._legs[k] = out
        return {n: (c + base, s, chain) for n, (c, s, chain) in self._legs[k].items()}

    def journey(self, points, kind):
        """Trazado continuo de un tren por todas sus paradas: cada etapa sale del nodo donde terminó la anterior, porque se
        minimiza el coste del viaje completo y no el de cada etapa por separado. Devuelve (coste, etapas en aristas) o el
        índice de la primera etapa sin camino."""
        costs, steps = dict(self.stops(points[0], kind)), []
        if not costs:
            return 0
        for i, (a, b) in enumerate(zip(points, points[1:])):
            leg = self._leg(costs, b, kind, haversine(a, b))
            if not leg:
                return i
            steps.append(leg)
            costs = {n: c for n, (c, _, _) in leg.items()}
        node = min(costs, key=costs.get)
        total, legs, at = costs[node], [], [node]
        for leg in reversed(steps):
            _, start, chain = leg[node]
            legs.append(list(chain))
            node = start
            at.append(node)
        legs.reverse()
        # Parada a mitad de un tramo por el que el tren no sigue (origen, destino o cambio de sentido, como el Sevilla–Málaga
        # en Córdoba): si recorre más de la mitad de ese tramo, también es suyo, a la ida y a la vuelta.
        used = [set(leg) for leg in legs]
        for i, (point, n) in enumerate(zip(points, at[::-1])):
            e = self._half[(tuple(point), kind)].get(n)
            if e is None or any(e in u for u in used[max(0, i - 1):i + 1]):
                continue
            if i:
                legs[i - 1].append(e)
            if i < len(legs):
                legs[i].insert(0, e)
        return total, legs


def weight_for(kind):
    """Pesos por ancho: favorece la red por la que circula cada tipo de tren."""
    if kind == "highspeed":
        return lambda e: 1.0 if e["gauge"] in (1435, "mixed") else 2.2
    if kind == "metric":
        # Muchos tramos de la red métrica no tienen ancho informado en el IGN.
        return lambda e: 1.0 if e["gauge"] == 1000 else (1.3 if e["gauge"] is None else 50.0)
    if kind == "iberian":
        # Media Distancia: trenes de ancho ibérico, que no pueden pasar por una vía de alta velocidad de 1.435 mm.
        return lambda e: 1.0 if e["gauge"] in (1668, "mixed") else (1.3 if e["gauge"] is None else 50.0)
    return lambda e: 1.0 if e["gauge"] != 1000 else 50.0
