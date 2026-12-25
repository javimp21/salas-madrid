"""Sistema de coordenadas común: ETRS89 / UTM 30N con origen local en la Puerta del Sol."""
from __future__ import annotations

import gzip
import io
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer

RAIZ = Path(__file__).resolve().parents[2]
CACHE = RAIZ / ".cache"
SALIDA = RAIZ / "web" / "datos" / "ciudad"

E0, N0, Z0 = 440300.0, 4474260.0, 600.0
CELDA = 1200.0
X0, Y0, NX, NY = -3600.0, -3600.0, 8, 8          # dominio detallado: 9,6 × 9,6 km
X1, Y1 = X0 + CELDA * NX, Y0 + CELDA * NY

_a_utm = Transformer.from_crs(4326, 25830, always_xy=True)
_a_geo = Transformer.from_crs(25830, 4326, always_xy=True)


def a_local(lon, lat):
    e, n = _a_utm.transform(np.asarray(lon, float), np.asarray(lat, float))
    return e - E0, n - N0


def a_lonlat(x, y):
    return _a_geo.transform(np.asarray(x, float) + E0, np.asarray(y, float) + N0)


def guardar_gz(ruta: Path, crudo: bytes) -> int:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    datos = gzip.compress(crudo, 9, mtime=0)
    ruta.write_bytes(datos)
    return len(datos)


def planos(v, bits=16) -> bytes:
    """Columna → diferencias en zigzag, con cada byte en su propio plano. Lo deshace web/js/ciudad/columnas.js."""
    v = np.asarray(v).astype(np.int64)
    m = 1 << bits
    d = (np.diff(v, prepend=0) + m // 2) % m - m // 2
    z = (d << 1) ^ (d >> 63)
    return b"".join(((z >> s) & 255).astype(np.uint8).tobytes() for s in range(0, bits, 8))


# ---------------------------------------------------------------- relieve
def _tesela(z, x, y) -> np.ndarray:
    destino = CACHE / "terrarium" / f"{z}-{x}-{y}.png"
    if not destino.exists():
        destino.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
        with urllib.request.urlopen(url, timeout=60) as r:
            datos = r.read()
        parcial = destino.with_suffix(f".{os.getpid()}")
        parcial.write_bytes(datos)
        parcial.replace(destino)
    a = np.asarray(Image.open(destino).convert("RGB"), dtype=np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def alturas_terrarium(lon, lat, z) -> np.ndarray:
    """Muestreo bilineal del mosaico abierto Terrarium (Mapzen/AWS)."""
    lon, lat = np.asarray(lon, float), np.asarray(lat, float)
    n = 2 ** z * 256
    px = (lon + 180) / 360 * n - 0.5
    s = np.sin(np.radians(lat))
    py = (0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)) * n - 0.5
    tx0, tx1 = int(px.min() // 256), int((px.max() + 1) // 256)
    ty0, ty1 = int(py.min() // 256), int((py.max() + 1) // 256)
    claves = [(z, x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(8) as g:
        t = list(g.map(lambda k: _tesela(*k), claves))
    ancho = tx1 - tx0 + 1
    mosaico = np.vstack([np.hstack(t[i * ancho:(i + 1) * ancho]) for i in range(ty1 - ty0 + 1)])
    px, py = px - tx0 * 256, py - ty0 * 256
    ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
    fx, fy = px - ix, py - iy
    m = mosaico
    return ((m[iy, ix] * (1 - fx) + m[iy, ix + 1] * fx) * (1 - fy)
            + (m[iy + 1, ix] * (1 - fx) + m[iy + 1, ix + 1] * fx) * fy)


class Relieve:
    """Malla regular de 40 m que comparten el render, los edificios y las rutas."""
    PASO = 40.0
    X0, Y0, N = -7000.0, -7000.0, 400              # 15,96 km de lado

    def __init__(self):
        ruta = CACHE / "relieve-centro.npy"
        self.fuente = "Terrarium (Mapzen/AWS Open Data)"
        oficial = CACHE / "ign" / "mdt25-centro.npy"
        if oficial.exists():
            self.z = np.load(oficial)
            self.fuente = "MDT25 IGN"
        elif ruta.exists():
            self.z = np.load(ruta)
        else:
            ejes = np.arange(self.N) * self.PASO
            gx, gy = np.meshgrid(self.X0 + ejes, self.Y0 + ejes)
            z = alturas_terrarium(*a_lonlat(gx, gy), 13).astype(np.float32)
            # quita el ruido de tejados del modelo de superficie
            nucleo = np.array([1, 4, 7, 4, 1], np.float32) / 17
            for _ in range(3):
                b = np.pad(z, 2, mode="edge")
                b = sum(k * b[:, i:i + z.shape[1]] for i, k in enumerate(nucleo))
                z = sum(k * b[i:i + z.shape[0], :] for i, k in enumerate(nucleo))
            self.z = z
            np.save(ruta, z)

    def en(self, x, y):
        x, y = np.asarray(x, float), np.asarray(y, float)
        fx = np.clip((x - self.X0) / self.PASO, 0, self.N - 1.001)
        fy = np.clip((y - self.Y0) / self.PASO, 0, self.N - 1.001)
        ix, iy = fx.astype(int), fy.astype(int)
        fx, fy = fx - ix, fy - iy
        z = self.z
        a, b, c, d = z[iy, ix], z[iy, ix + 1], z[iy + 1, ix], z[iy + 1, ix + 1]
        # mismos dos triángulos que dibuja la web, no una bilineal: evita edificios flotando
        arriba = fx + fy <= 1
        return np.where(arriba, a + (b - a) * fx + (c - a) * fy,
                        d + (c - d) * (1 - fx) + (b - d) * (1 - fy)) - Z0
