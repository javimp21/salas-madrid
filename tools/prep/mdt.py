"""Relieve oficial: MDT25 del IGN por WCS, remuestreado a la rejilla local de 40 m."""
import io
import urllib.request

import numpy as np
from PIL import Image

from geo import CACHE, Relieve, a_lonlat

WCS = "https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_25&FORMAT=image/tiff"
LAT, LON = (40.330, 40.515), (-3.810, -3.570)

if __name__ == "__main__":
    p = urllib.request.Request(f"{WCS}&SUBSET=Lat({LAT[0]},{LAT[1]})&SUBSET=Long({LON[0]},{LON[1]})", headers={"User-Agent": "DesveloMadrid/1.0 (preparacion cartografica)"})
    im = Image.open(io.BytesIO(urllib.request.urlopen(p, timeout=90).read()))
    esc, ori = im.tag_v2[33550], im.tag_v2[33922]
    a = np.asarray(im, np.float32)
    ejes = np.arange(Relieve.N) * Relieve.PASO
    lon, lat = a_lonlat(*np.meshgrid(Relieve.X0 + ejes, Relieve.Y0 + ejes))
    u, v = (np.asarray(lon) - ori[3]) / esc[0] - .5, (ori[4] - np.asarray(lat)) / esc[1] - .5
    i, j = np.clip(u.astype(int), 0, a.shape[1] - 2), np.clip(v.astype(int), 0, a.shape[0] - 2)
    f, g = u - i, v - j
    z = (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g
    if not (400 < z.min() and z.max() < 900):
        raise SystemExit(f"Alturas fuera de rango: {z.min()} a {z.max()} m")
    (CACHE / "ign").mkdir(parents=True, exist_ok=True)
    np.save(CACHE / "ign" / "mdt25-centro.npy", z.astype(np.float32))
    print("MDT25", z.shape, round(float(z.min())), round(float(z.max())))
