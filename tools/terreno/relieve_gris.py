"""Relieve en grises de España para los mapas del Manual de ferrocarriles → img/mapa/relieve-espana.webp

    py tools/terreno/relieve_gris.py        (necesita numpy, scipy y Pillow)

Sale de las teselas z8 del MDT del IGN que ya están en visor-ferroviario/terrain-ign (no descarga nada) y se recorta con el
contorno de las provincias (capas/demografia.json). Es solo sombreado: sombra = negro con transparencia, luz = blanco con
transparencia. Así vale para cualquier color de tierra, en claro y en oscuro. Fuera de España no hay MDT, así que queda transparente.
Proyección Web Mercator; la extensión (LIMITES) la usan incidencias-mapa.js, estaciones-mapa.js y estaciones-3d.js.
"""
import json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter

ROOT = Path(__file__).resolve().parents[2]
Z, X0, X1, Y0, Y1 = 8, 121, 131, 93, 100          # teselas de la Península y Baleares
W, H = (X1 - X0 + 1) * 256, (Y1 - Y0 + 1) * 256
N = 2 ** Z * 256


def lonlat(x, y):
    return x / N * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / N))))


def pixel(lon, lat):
    return (lon + 180) / 360 * N - X0 * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N - Y0 * 256


def altitudes():
    a = np.zeros((H, W))
    for x in range(X0, X1 + 1):
        for y in range(Y0, Y1 + 1):
            f = ROOT / 'visor-ferroviario' / 'terrain-ign' / str(Z) / str(x) / f'{y}.png'
            if f.exists():
                t = np.asarray(Image.open(f).convert('RGB')).astype(float)
                a[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    return a


def mascara():
    im = Image.new('L', (W * 2, H * 2), 0)
    d = ImageDraw.Draw(im)
    for f in json.loads((ROOT / 'visor-ferroviario/capas/demografia.json').read_text('utf8'))['provinces']['features']:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            d.polygon([tuple(2 * v for v in pixel(*p[:2])) for p in poly[0]], fill=255)
    return np.asarray(im.resize((W, H), Image.LANCZOS)) / 255


def luz(a, realce):   # sombreado con tres focos: el del noroeste manda y los otros dos evitan laderas planas
    gy, gx = np.gradient(a * realce / 460)
    n = np.sqrt(gx * gx + gy * gy + 1)
    s = np.zeros_like(a)
    for az, peso in ((315, .6), (270, .2), (360, .2)):
        t = math.radians(az)
        s += peso * (-gx * math.sin(t) * .707 + gy * math.cos(t) * .707 + .707) / n
    return s - .707                                 # 0 = llano, < 0 = sombra, > 0 = luz


def main():
    a, m = altitudes(), mascara()
    i = distance_transform_edt(a == 0, return_distances=False, return_indices=True)
    a = np.where((a == 0) & (m < .5), a[tuple(i)], a)   # sin escalón falso en la frontera, donde acaba el MDT
    s = .55 * luz(a, 2.4) + .75 * luz(gaussian_filter(a, 3), 5)   # detalle + formas grandes, que son las que se ven de lejos
    s = s / .707
    alfa = np.where(s < 0, np.clip(-s * .95, 0, .72), np.clip(s * 1.1, 0, .85)) * m
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :3] = np.where(s < 0, 0, 255)[..., None]
    rgba[..., 3] = np.uint8(alfa * 255)
    out = ROOT / 'img/mapa/relieve-espana.webp'
    out.parent.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray(rgba, 'RGBA').resize((round(W * .8), round(H * .8)), Image.LANCZOS)   # ≈ 580 m por píxel: medio mega
    im.save(out, quality=10, alpha_quality=30, method=6)
    o, n = lonlat(X0 * 256, Y0 * 256)
    e, su = lonlat((X1 + 1) * 256, (Y1 + 1) * 256)
    print(f'{out.name}: {im.width}x{im.height}, {out.stat().st_size / 1024:.0f} KB; LIMITES = [{o}, {su:.6f}, {e}, {n:.6f}]')


main()
