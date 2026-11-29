"""Red ferroviaria francesa de SNCF Réseau (formes-des-lignes-du-rfn, ODbL) para trazar las etapas francesas de las
relaciones internacionales (especificación v3, MAP 04, R24 y R25).

- Solo líneas «Exploitée» (y la única «en travaux»); las neutralizadas, cerradas o desclasificadas no se usan.
- Grafo por vértices: consecutivos unidos; el extremo de cada línea se une al vértice más próximo de otra línea a
  ≤ 50 m (empalmes). Nunca se une por una recta entre estaciones.
- Una etapa se traza si sus dos extremos quedan a ≤ 1.000 m de un vértice de la red y existe camino con un desvío
  plausible (≤ 1,6 veces la distancia en línea recta). Si no, sigue pendiente.
- Tramo fronterizo de la concesión LFP Perthus (no es RFN): se usan los tramos IGN de la concesión en el lado español
  y, si la red francesa no llega a la frontera, la etapa queda pendiente.
"""
import heapq
import json
import math
from pathlib import Path

USABLE = {"Exploitée", "S9A3 - Ligne en travaux"}
# Excepciones registradas (especificación v3, sección 8): empalmes entre extremos de líneas explotadas que el conjunto
# de 2022 deja separados. Cada una con entidad, causa, fuente y comprobación; no se amplía ningún umbral general.
EMPALMES = [{
    "id": "sete", "lineas": ("810000", "640000"), "max_m": 1000,
    "causa": "La 810000 (Bordeaux–Sète) y la 640000 (Tarascon–Sète), ambas «Exploitée», terminan en Sète con sus extremos a 382 m (el empalme mide la distancia real entre extremos).",
    "fuente": "SNCF Réseau · formes-des-lignes-du-rfn (modificado el 24-03-2022)",
    "comprobacion": "Las relaciones Madrid–Marsella y Barcelona–Lyon paran en Narbonne y Montpellier: el tren pasa por Sète."}]


def metres(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111320


def osm_features(path):
    """Vías de OpenStreetMap (Overpass, «out geom») como entidades de este grafo. Fuente COMUNITARIA (ODbL)."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    out = []
    for e in data.get("elements", []):
        if e.get("type") != "way" or len(e.get("geometry") or []) < 2:
            continue
        t = e.get("tags", {})
        out.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": [[g["lon"], g["lat"]] for g in e["geometry"]]},
                    "properties": {"libelle": "Exploitée", "code_ligne": "osm:" + str(e["id"]), "name": t.get("name")}})
    return {"features": out, "osm_base": data.get("osm3s", {}).get("timestamp_osm_base")}


class RedFrancia:
    def __init__(self, path=None, features=None):
        data = {"features": features} if features is not None else json.loads(Path(path).read_text(encoding="utf-8"))
        self.lines = [f for f in data["features"] if f["properties"].get("libelle") in USABLE]
        self.pts, self.adj, self.cell = [], {}, {}
        key = {}

        def node(p):
            k = (round(p[0], 6), round(p[1], 6))
            if k not in key:
                key[k] = len(self.pts)
                self.pts.append(k)
                self.adj[key[k]] = []
                self.cell.setdefault((math.floor(k[0] * 100), math.floor(k[1] * 100)), []).append(key[k])
            return key[k]

        ends, by_line = [], {}
        for f in self.lines:
            g = f["geometry"]
            for line in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
                ids = [node(p) for p in line]
                for a, b in zip(ids, ids[1:]):
                    if a != b:
                        w = metres(self.pts[a], self.pts[b])
                        self.adj[a].append((b, w))
                        self.adj[b].append((a, w))
                ends += [(ids[0], ids), (ids[-1], ids)]
                by_line.setdefault(f["properties"]["code_ligne"], []).append(ids)
        self.joins = 0
        for e, own in ends:
            best = self.nearest(self.pts[e], 50, exclude=set(own))
            if best is not None:
                w = metres(self.pts[e], self.pts[best])
                self.adj[e].append((best, w))
                self.adj[best].append((e, w))
                self.joins += 1
        self.exceptions = []
        for e in EMPALMES:
            la = [i for ids in by_line.get(e["lineas"][0], []) for i in (ids[0], ids[-1])]
            lb = [i for ids in by_line.get(e["lineas"][1], []) for i in (ids[0], ids[-1])]
            pair = min(((metres(self.pts[x], self.pts[y]), x, y) for x in la for y in lb), default=None)
            if pair and pair[0] <= e["max_m"]:
                self.adj[pair[1]].append((pair[2], pair[0]))
                self.adj[pair[2]].append((pair[1], pair[0]))
                self.exceptions.append({**{k: v for k, v in e.items() if k != "lineas"}, "lineas": list(e["lineas"]), "metros": round(pair[0]),
                                        "nodos": [list(self.pts[pair[1]]), list(self.pts[pair[2]])]})
        self.exception_nodes = {tuple(n) for x in self.exceptions for n in x["nodos"]}

    def nearest(self, p, radius, exclude=()):
        cx, cy = math.floor(p[0] * 100), math.floor(p[1] * 100)
        best, bd = None, radius
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for i in self.cell.get((cx + dx, cy + dy), ()):
                    if i in exclude:
                        continue
                    d = metres(p, self.pts[i])
                    if d <= bd:
                        best, bd = i, d
        return best

    def route(self, a, b, snap=1000, detour=1.6):
        sa, sb = self.nearest(a, snap), self.nearest(b, snap)
        if sa is None or sb is None:
            return None
        straight = metres(a, b)
        dist, prev, heap = {sa: 0}, {}, [(0, sa)]
        while heap:
            d, u = heapq.heappop(heap)
            if u == sb:
                break
            if d > dist.get(u, 1e18) or d > detour * straight + 5000:
                continue
            for v, w in self.adj[u]:
                nd = d + w
                if nd < dist.get(v, 1e18):
                    dist[v], prev[v] = nd, u
                    heapq.heappush(heap, (nd, v))
        if sb not in dist or dist[sb] > detour * straight + 5000:
            return None
        path, u = [sb], sb
        while u != sa:
            u = prev[u]
            path.append(u)
        coords = [list(self.pts[i]) for i in reversed(path)]
        used = [x["id"] for x in self.exceptions if all(tuple(n) in {tuple(c) for c in coords} for n in x["nodos"])]
        return {"exceptions": used, "coordinates": [[round(x, 5), round(y, 5)] for x, y in coords], "metres": round(dist[sb]),
                "snap_m": [round(metres(a, self.pts[sa])), round(metres(b, self.pts[sb]))]}
