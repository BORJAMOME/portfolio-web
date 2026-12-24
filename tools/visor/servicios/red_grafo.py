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
EN_OBRAS = ROOT / "../../../visor-ferroviario/capas/en-obras.json"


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


class Red:
    def __init__(self, path=ROOT / "fuentes" / "red-ign.geojson"):
        # Red IGN con 7 decimales y solo id, length_m y nominalgauge (datos.json, a 5 decimales, cambia los caminos).
        data = json.loads(path.read_text(encoding="utf-8"))
        self.nodes = {}
        self.coords = []
        self.adj = []
        self.edges = []
        cerrados = sin_abrir()
        for fid, feature in enumerate(data["features"]):
            if fid in cerrados:
                continue
            p = feature["properties"]
            line = feature["geometry"]["coordinates"]
            a, b = self._node(line[0]), self._node(line[-1])
            if a == b:
                continue
            length = p.get("length_m") or sum(haversine(x, y) for x, y in zip(line, line[1:]))
            gauge = p.get("nominalgauge") or p.get("ancho_mm")
            index = len(self.edges)
            self.edges.append({"a": a, "b": b, "len": length, "gauge": gauge, "line": line, "id": p.get("id"), "fid": fid})
            self.adj[a].append((b, index))
            self.adj[b].append((a, index))
        self._grid = {}
        for index, (lon, lat) in enumerate(self.coords):
            self._grid.setdefault((int(lon * 20), int(lat * 20)), []).append(index)

    def _node(self, point):
        k = key(point)
        if k not in self.nodes:
            self.nodes[k] = len(self.coords)
            self.coords.append(k)
            self.adj.append([])
        return self.nodes[k]

    def nearest(self, point, radius=1500, gauges=None):
        """Nodos de la red a menos de `radius` metros, del más próximo al más lejano."""
        cx, cy = int(point[0] * 20), int(point[1] * 20)
        found = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for n in self._grid.get((cx + dx, cy + dy), []):
                    if gauges and not any(self.edges[e]["gauge"] in gauges for _, e in self.adj[n]):
                        continue
                    d = haversine(point, self.coords[n])
                    if d <= radius:
                        found.append((d, n))
        found.sort()
        return [n for _, n in found[:12]]

    def route(self, a, b, weight, limit_factor=2.2, start=None):
        """Camino de menor coste entre dos puntos. Devuelve (coords, metros, edges) o None.
        start: nodo exacto de salida (el final de la etapa anterior), para encadenar etapas sin saltos entre vías paralelas."""
        starts, ends = ([start] if start is not None else self.nearest(a)), self.nearest(b)
        # Paradas a menos de ~3 km: los dos radios de enganche se solapan y un nodo cercano a ambas valía de salida y de
        # llegada, con lo que la etapa salía vacía y no se dibujaba (457 etapas). Cada nodo se queda con la parada más próxima.
        if starts and ends and haversine(a, b) > 50:
            if start is None:
                starts = [n for n in starts if haversine(self.coords[n], a) <= haversine(self.coords[n], b)]
            ends = [n for n in ends if haversine(self.coords[n], b) < haversine(self.coords[n], a)]
        ends = set(ends)
        if not starts or not ends:
            return None
        direct = haversine(a, b)
        best = {}
        heap = []
        # El enganche parada–vía cuenta en el coste (×SNAP): así el camino sale del nodo más próximo a cada parada y
        # no de uno a 1,5 km que acorte la etapa. La llegada se elige igual: coste del camino + enganche en destino.
        SNAP = 3.0
        for s in starts:
            best[s] = SNAP * haversine(a, self.coords[s])
            heapq.heappush(heap, (best[s], s, None))
        previous = {}
        target, target_cost = None, math.inf
        while heap:
            cost, node, via = heapq.heappop(heap)
            if cost > best.get(node, math.inf):
                continue
            if cost >= target_cost:
                break
            if node in ends:
                total = cost + SNAP * haversine(self.coords[node], b)
                if total < target_cost:
                    target, target_cost = node, total
            if cost > (direct * limit_factor + 30000) * 25:
                break
            for other, edge in self.adj[node]:
                c = cost + self.edges[edge]["len"] * weight(self.edges[edge])
                if c < best.get(other, math.inf):
                    best[other] = c
                    previous[other] = (node, edge)
                    heapq.heappush(heap, (c, other, edge))
        if target is None:
            return None
        chain = []
        node = target
        while node in previous:
            node, edge = previous[node]
            chain.append(edge)
        chain.reverse()
        coords = [list(self.coords[node])]  # `node` es ahora el nodo de salida
        for edge in chain:
            e = self.edges[edge]
            line = e["line"] if e["a"] == node else e["line"][::-1]
            node = e["b"] if e["a"] == node else e["a"]
            coords.extend(line[1:])
        metres = sum(self.edges[e]["len"] for e in chain)
        if direct > 2000 and metres > direct * limit_factor:
            return None
        return coords, metres, chain

    def between(self, n1, n2, max_m=5000):
        """Camino más corto entre dos nodos exactos (sin enganche), en orden de n1 a n2. Lista de aristas o None."""
        best, prev, heap = {n1: 0}, {}, [(0, n1)]
        while heap:
            cost, node = heapq.heappop(heap)
            if node == n2:
                break
            if cost > best.get(node, math.inf) or cost > max_m:
                continue
            for other, edge in self.adj[node]:
                c = cost + self.edges[edge]["len"]
                if c < best.get(other, math.inf):
                    best[other], prev[other] = c, (node, edge)
                    heapq.heappush(heap, (c, other))
        if n2 not in prev or best[n2] > max_m:
            return None
        chain, node = [], n2
        while node != n1:
            node, edge = prev[node]
            chain.append(edge)
        return chain[::-1]


def weight_for(kind):
    """Pesos por ancho: favorece la red por la que circula cada tipo de tren."""
    if kind == "highspeed":
        return lambda e: 1.0 if e["gauge"] == 1435 else 2.2
    if kind == "metric":
        # Muchos tramos de la red métrica no tienen ancho informado en el IGN.
        return lambda e: 1.0 if e["gauge"] == 1000 else (1.3 if e["gauge"] is None else 20.0)
    if kind == "conventional":
        return lambda e: 1.0 if e["gauge"] in (1668, None) else (1.6 if e["gauge"] == 1435 else 50.0)
    return lambda e: 1.0 if e["gauge"] != 1000 else 50.0
