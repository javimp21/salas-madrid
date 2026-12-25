"""Color del suelo. PNOA del IGN si hay acceso; si no, Sentinel-2 L2A (Copernicus) a 10 m."""
from __future__ import annotations

import json
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
import io

import numpy as np
from PIL import Image

from geo import CACHE, E0, N0, SALIDA, X0, X1, Y0, Y1

ESCENA = "sentinel-s2-l2a-cogs/30/T/VK/2026/9/S2A_30TVK_20260914_1_L2A"
LEJOS = 20000.0
PNOA = "https://www.ign.es/wms-inspire/pnoa-ma"


def sentinel(x0, y0, x1, y1, lado):
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    # UTM 30N sobre WGS84: a 10 m por píxel coincide con ETRS89 (diferencia inferior al metro)
    url = f"https://sentinel-cogs.s3.us-west-2.amazonaws.com/{ESCENA}/TCI.tif"
    with rasterio.open(url) as f:
        w = from_bounds(x0 + E0, y0 + N0, x1 + E0, y1 + N0, f.transform)
        return np.moveaxis(f.read(window=w, out_shape=(3, lado, lado), resampling=Resampling.cubic), 0, -1)


def pnoa(x0, y0, x1, y1, lado):
    q = dict(SERVICE="WMS", REQUEST="GetMap", VERSION="1.3.0", LAYERS="OI.OrthoimageCoverage", STYLES="", CRS="EPSG:25830",
             BBOX=f"{x0+E0},{y0+N0},{x1+E0},{y1+N0}", WIDTH=lado, HEIGHT=lado, FORMAT="image/jpeg")
    p = urllib.request.Request(f"{PNOA}?{urllib.parse.urlencode(q)}", headers={"User-Agent": "DesveloMadrid/1.0 (preparacion cartografica)"})
    with urllib.request.urlopen(p, timeout=90) as r:
        return np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB"))


def mosaico_pnoa(x0, y0, x1, y1, lado, n):
    destino = CACHE / "pnoa"
    destino.mkdir(parents=True, exist_ok=True)
    paso, px = (x1 - x0) / n, lado // n

    def uno(k):
        i, j = k % n, k // n
        f = destino / f"{int(x0)}_{int(y0)}_{int(x1)}_{lado}_{k}.png"
        if not f.exists():
            Image.fromarray(pnoa(x0 + i * paso, y1 - (j + 1) * paso, x0 + (i + 1) * paso, y1 - j * paso, px)).save(f)
        return i, j, np.asarray(Image.open(f))
    sale = np.zeros((lado, lado, 3), np.uint8)
    with ThreadPoolExecutor(3) as g:
        for i, j, a in g.map(uno, range(n * n)):
            sale[j * px:(j + 1) * px, i * px:(i + 1) * px] = a
    return sale


def guardar(a, nombre, calidad):
    f = SALIDA / nombre
    Image.fromarray(a).save(f, quality=calidad, method=6)
    print(nombre, a.shape, f"{f.stat().st_size/1e6:.2f} MB")


if __name__ == "__main__":
    fuente = sys.argv[1] if len(sys.argv) > 1 else "sentinel"
    if fuente == "pnoa":
        l = mosaico_pnoa(-LEJOS, -LEJOS, LEJOS, LEJOS, 2048, 2)
        guardar(l, "orto-lejos.webp", 70)
        guardar(np.asarray(Image.fromarray(l).resize((1280, 1280), Image.LANCZOS)), "orto-lejos-m.webp", 55)
        c = mosaico_pnoa(X0, Y0, X1, Y1, 4096, 4)
        guardar(c, "orto-centro.webp", 48)
        guardar(np.asarray(Image.fromarray(c).resize((1792, 1792), Image.LANCZOS)), "orto-centro-m.webp", 42)
        nota = {"fuente": "PNOA máxima actualidad, IGN", "resolucion": round((X1 - X0) / 4096, 2), "centro": True}
    else:
        a = sentinel(-LEJOS, -LEJOS, LEJOS, LEJOS, 2048)
        guardar(a, "orto-lejos.webp", 74)
        guardar(np.asarray(Image.fromarray(a).resize((1280, 1280), Image.LANCZOS)), "orto-lejos-m.webp", 55)
        nota = {"fuente": "Copernicus Sentinel-2 L2A", "escena": ESCENA.split("/")[-1], "resolucion": 10, "centro": False}
    nota["lejos"] = LEJOS
    (CACHE / "resumen" / "orto.json").write_text(json.dumps(nota, ensure_ascii=False))
