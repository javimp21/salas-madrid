"""Descarga recortes de Overture Maps (OSM + catastros abiertos) para Madrid.

Solo se usa para preparar la ciudad en local; la web nunca llama a Overture.
Licencia de los datos: ODbL (OpenStreetMap y Overture Maps Foundation).
"""
from __future__ import annotations

import sys
import time
import urllib.request
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import pyarrow.parquet as pq

RAIZ = Path(__file__).resolve().parents[2]
CACHE = RAIZ / ".cache" / "overture"
BUCKET = "overturemaps-us-west-2"

CIUDAD = (-3.86, 40.31, -3.54, 40.55)
CENTRO = (-3.745, 40.385, -3.640, 40.472)

CAPAS = {
    "edificios": ("buildings", "building", CENTRO,
                  ["id", "geometry", "height", "num_floors", "min_height", "roof_shape", "roof_height",
                   "subtype", "class", "names", "is_underground", "has_parts"]),
    "partes": ("buildings", "building_part", CENTRO,
               ["id", "geometry", "height", "num_floors", "min_height", "roof_shape", "roof_height",
                "building_id", "is_underground"]),
    "periferia": ("buildings", "building", CIUDAD, ["id", "geometry", "height", "num_floors"]),
    "calles": ("transportation", "segment", CIUDAD,
               ["id", "geometry", "subtype", "class", "names", "road_surface", "road_flags"]),
    "suelo": ("base", "land", CIUDAD, ["id", "geometry", "subtype", "class", "names", "elevation"]),
    "usos": ("base", "land_use", CIUDAD, ["id", "geometry", "subtype", "class", "names"]),
    "agua": ("base", "water", CIUDAD, ["id", "geometry", "subtype", "class", "names"]),
    "infra": ("base", "infrastructure", CIUDAD, ["id", "geometry", "subtype", "class", "names", "source_tags"]),
    "portales": ("addresses", "address", CENTRO, ["id", "geometry", "number", "street", "unit", "postcode"]),
    "lugares": ("places", "place", CENTRO, ["id", "geometry", "names", "categories", "addresses", "websites"]),
    "barrios": ("divisions", "division", CIUDAD, ["id", "geometry", "subtype", "class", "names"]),
}


def ultima_version() -> str:
    url = f"https://{BUCKET}.s3.amazonaws.com/?prefix=release/&delimiter=/"
    with urllib.request.urlopen(url, timeout=60) as r:
        return sorted(re.findall(r"<Prefix>release/([0-9.\-]+)/", r.read().decode()))[-1]


def bajar(nombre: str, version: str) -> None:
    tema, tipo, (x0, y0, x1, y1), cols = CAPAS[nombre]
    destino = CACHE / f"{nombre}.parquet"
    if destino.exists():
        print(nombre, "en caché")
        return
    t = time.time()
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2")
    datos = ds.dataset(f"{BUCKET}/release/{version}/theme={tema}/type={tipo}/", filesystem=s3, format="parquet")
    filtro = ((pc.field("bbox", "xmin") < x1) & (pc.field("bbox", "xmax") > x0)
              & (pc.field("bbox", "ymin") < y1) & (pc.field("bbox", "ymax") > y0))
    cols = [c for c in cols if c in datos.schema.names]
    tabla = datos.to_table(columns=cols, filter=filtro)
    parcial = destino.with_suffix(".parcial")
    pq.write_table(tabla, parcial)
    parcial.replace(destino)
    print(f"{nombre}: {tabla.num_rows} filas, {destino.stat().st_size/1e6:.1f} MB, {time.time()-t:.0f} s", flush=True)


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    v = ultima_version()
    (CACHE / "version.txt").write_text(v)
    print("Overture", v)
    with ThreadPoolExecutor(max_workers=4) as grupo:
        list(grupo.map(lambda n: bajar(n, v), sys.argv[1:] or CAPAS))
