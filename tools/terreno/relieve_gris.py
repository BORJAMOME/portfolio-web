"""Relieve en grises para los mapas del Manual de ferrocarriles → img/mapa/

    py tools/terreno/relieve_gris.py CARPETA        (necesita numpy, scipy, contourpy y Pillow)

· relieve-espana.webp  España y lo que cae en su recuadro (Portugal, sur de Francia, norte de Marruecos), ≈ 580 m por píxel.
· relieve-europa.webp  Europa y norte de África, ≈ 2,5 km por píxel; se funde con la anterior en el borde del recuadro.
· tierra.json          contorno de la tierra sin España: [polígono: [anillo exterior, huecos…]], en milésimas de grado y por diferencias.

Las imágenes son solo sombreado: sombra = negro con transparencia, luz = blanco con transparencia. Así valen para cualquier color de
tierra, en claro y en oscuro. Proyección Web Mercator; las extensiones que imprime al acabar están en manual-estudio/relieve.js.

Altitud: en España, el MDT del IGN que ya está en visor-ferroviario/terrain-ign; fuera, Terrain Tiles (Mapzen/AWS). Costa: Natural
Earth 1:10M (dominio público). Lo que falte se descarga en CARPETA (≈ 30 MB), que no se versiona.
"""
import json, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from contourpy import contour_generator, FillType
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(sys.argv[1])
CERCA = (8, 121, 131, 93, 100)                     # zoom y teselas: Península y Baleares
LEJOS = (6, 26, 37, 17, 28)                        # de las Azores orientales al mar Negro y de Escandinavia al Sáhara
FUNDIDO = 60                                       # píxeles de z8 en los que una imagen da paso a la otra
TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'
COSTA = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson'


def baja(url, nombre):
    f = CACHE / nombre
    if not f.exists():
        f.write_bytes(urllib.request.urlopen(url, timeout=90).read())
    return f


def lonlat(x, y, z):
    n = 2 ** z * 256
    return x / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))


def pixel(lon, lat, m, k=1):
    n = 2 ** m[0] * 256
    return ((lon + 180) / 360 * n - m[1] * 256) * k, ((1 - math.asinh(math.tan(math.radians(max(-85, min(85, lat))))) / math.pi) / 2 * n - m[3] * 256) * k


def altitudes(m, archivo):
    z, x0, x1, y0, y1 = m
    a = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            f = archivo(z, x, y)
            if f.exists():
                t = np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
                a[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    return a


def pinta(features, m, k):   # máscara con k píxeles por píxel de tesela
    im = Image.new('L', (round((m[2] - m[1] + 1) * 256 * k), round((m[4] - m[3] + 1) * 256 * k)), 0)
    d = ImageDraw.Draw(im)
    for f in features:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for i, anillo in enumerate(poly):
                d.polygon([pixel(p[0], p[1], m, k) for p in anillo], fill=0 if i else 255)
    return np.asarray(im) > 0


def fuera_de(esp, tierra):   # tierra menos España, sin las astillas que deja la costa de una fuente sobre la otra
    f = tierra & ~esp
    lejos_de_esp = distance_transform_edt(~esp)
    dentro = distance_transform_edt(f)
    abierta = distance_transform_edt(~(dentro > 3)) <= 3
    f = f & (abierta | (lejos_de_esp > 9))
    return f | (esp & (distance_transform_edt(~f) <= 5))   # pasa un poco por debajo de España: sin rendija en la frontera


def reduce(b, k):
    return b.reshape(b.shape[0] // k, k, b.shape[1] // k, k).mean((1, 3))


def luz(a, realce, metros):   # sombreado con tres focos: el del noroeste manda y los otros dos evitan laderas planas
    gy, gx = np.gradient(a * realce / metros)
    n = np.sqrt(gx * gx + gy * gy + 1)
    s = np.zeros_like(a)
    for az, peso in ((315, .6), (270, .2), (360, .2)):
        t = math.radians(az)
        s += peso * (-gx * math.sin(t) * .707 + gy * math.cos(t) * .707 + .707) / n
    return (s - .707) / .707                        # 0 = llano, < 0 = sombra, > 0 = luz


def guarda(nombre, s, m, mapa, escala):
    alfa = np.where(s < 0, np.clip(-s * .95, 0, .72), np.clip(s * 1.1, 0, .85)) * m
    rgba = np.zeros(s.shape + (4,), np.uint8)
    rgba[..., :3] = np.where(s < 0, 0, 255)[..., None]
    rgba[..., 3] = np.uint8(alfa * 255)
    im = Image.fromarray(rgba, 'RGBA').resize((round(s.shape[1] * escala), round(s.shape[0] * escala)), Image.LANCZOS)
    f = ROOT / 'img/mapa' / nombre
    im.save(f, quality=10, alpha_quality=30, method=6)
    z, x0, x1, y0, y1 = mapa
    (o, n), (e, su) = lonlat(x0 * 256, y0 * 256, z), lonlat((x1 + 1) * 256, (y1 + 1) * 256, z)
    print(f'{nombre}: {im.width}x{im.height}, {f.stat().st_size / 1024:.0f} KB; [oeste, norte, este, sur] = [{o}, {n:.6f}, {e}, {su:.6f}]')


def simplifica(p, tol):   # Douglas-Peucker sin recursión
    deja, pila = np.zeros(len(p), bool), [(0, len(p) - 1)]
    deja[[0, -1]] = True
    while pila:
        i, j = pila.pop()
        if j - i < 2:
            continue
        a, d, q = p[i], p[j] - p[i], p[i + 1:j] - p[i]
        l = np.hypot(*d)
        r = np.abs(d[0] * q[:, 1] - d[1] * q[:, 0]) / l if l else np.hypot(q[:, 0], q[:, 1])
        k = int(r.argmax())
        if r[k] > tol:
            deja[i + 1 + k] = True
            pila += [(i, i + 1 + k), (i + 1 + k, j)]
    return p[deja]


def contorno(f, k):   # f: máscara a k píxeles por píxel de LEJOS
    g = contour_generator(z=gaussian_filter(np.pad(f, 1).astype(np.float32), .8), fill_type=FillType.OuterOffset)
    polis, zoom = [], LEJOS[0]
    for pts, off in zip(*g.filled(.5, 2)):
        out = []
        for i in range(len(off) - 1):
            r = pts[off[i]:off[i + 1]] - .5
            area = abs(np.sum(r[:-1, 0] * r[1:, 1] - r[1:, 0] * r[:-1, 1])) / 2
            if area < 20:
                if i: continue
                break
            c, ant, plano = simplifica(r, .55), (0, 0), []
            for x, y in c:
                lon, lat = lonlat(x / k + LEJOS[1] * 256, y / k + LEJOS[3] * 256, zoom)
                v = (round(lon * 1e3), round(lat * 1e3))
                plano += [v[0] - ant[0], v[1] - ant[1]]
                ant = v
            out.append(plano)
        if out:
            polis.append(out)
    t = ROOT / 'img/mapa/tierra.json'
    t.write_text(json.dumps(polis, separators=(',', ':')), 'utf8')
    print(f'tierra.json: {len(polis)} polígonos, {t.stat().st_size / 1024:.0f} KB')


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    todas = [(m[0], x, y) for m in (CERCA, LEJOS) for x in range(m[1], m[2] + 1) for y in range(m[3], m[4] + 1)]
    with ThreadPoolExecutor(8) as p:
        list(p.map(lambda t: baja(TERRAIN % t, '%d-%d-%d.png' % t), todas))
    costa = json.loads(baja(COSTA, 'ne_10m_land.geojson').read_text('utf8'))['features']
    provincias = json.loads((ROOT / 'visor-ferroviario/capas/demografia.json').read_text('utf8'))['provinces']['features']
    aws = lambda *t: CACHE / ('%d-%d-%d.png' % t)
    (ROOT / 'img/mapa').mkdir(parents=True, exist_ok=True)

    # 1) recuadro de España
    esp, fuera = pinta(provincias, CERCA, 2), None
    fuera = fuera_de(reduce(esp, 2) > .5, reduce(pinta(costa, CERCA, 2), 2) > .5)
    e = reduce(esp, 2)
    ign, ext = altitudes(CERCA, lambda z, x, y: ROOT / f'visor-ferroviario/terrain-ign/{z}/{x}/{y}.png'), altitudes(CERCA, aws)
    a = np.where((ign == 0) & (e < .5), ext, ign)
    a = np.maximum(a, 0)                             # el fondo del mar no se dibuja
    s = .55 * luz(a, 2.4, 460) + .75 * luz(gaussian_filter(a, 3), 5, 460)   # detalle + formas grandes, que son las que se ven de lejos
    h, w = s.shape
    y, x = np.mgrid[0:h, 0:w]
    borde = np.clip(np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / FUNDIDO, 0, 1)
    guarda('relieve-espana.webp', s, np.maximum(e, gaussian_filter(fuera.astype(np.float32), .7)) * np.maximum(borde, e > 0), CERCA, .8)

    # 2) Europa y norte de África
    k = 2                                            # la costa se saca al doble de resolución que el relieve
    F = fuera_de(pinta(provincias, LEJOS, k), pinta(costa, LEJOS, k))
    contorno(F, k)
    a = np.maximum(altitudes(LEJOS, aws), 0)
    s = .6 * luz(a, 5, 1840) + .7 * luz(gaussian_filter(a, 2), 8, 1840)
    q = 4                                            # píxeles de z8 por píxel de z6
    hueco = np.zeros_like(s)
    yy, xx = CERCA[3] * 256 // q - LEJOS[3] * 256, CERCA[1] * 256 // q - LEJOS[1] * 256
    hueco[yy:yy + h // q, xx:xx + w // q] = reduce(borde, q)
    guarda('relieve-europa.webp', s, reduce(F.astype(np.float32), k) * (1 - hueco), LEJOS, .75)


main()
