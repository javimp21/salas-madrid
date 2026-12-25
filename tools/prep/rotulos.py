"""Barrios, calles y lugares de referencia para rotular el mapa."""
from __future__ import annotations

import json
import re

import numpy as np
import pyarrow.parquet as pq
import shapely

from ciudad import geometrias, leer, principal
from geo import SALIDA, X0, X1, Y0, Y1, Relieve

LUGARES = [("Palacio Real", -3.7143, 40.4180, 45), ("Puerta del Sol", -3.7038, 40.4169, 12), ("Plaza Mayor", -3.7074, 40.4154, 12),
           ("Cibeles", -3.6931, 40.4193, 12), ("Puerta de Alcalá", -3.6886, 40.4200, 22), ("Gran Vía", -3.7053, 40.4203, 30),
           ("Museo del Prado", -3.6921, 40.4138, 25), ("Atocha", -3.6893, 40.4066, 25), ("El Retiro", -3.6838, 40.4150, 16),
           ("Plaza de España", -3.7122, 40.4233, 20), ("Las Ventas", -3.6632, 40.4322, 30), ("Bernabéu", -3.6883, 40.4531, 55),
           ("Azca", -3.6930, 40.4500, 90), ("Templo de Debod", -3.7177, 40.4240, 14), ("Madrid Río", -3.7208, 40.4085, 8),
           ("Matadero", -3.6985, 40.3920, 14), ("Torrespaña", -3.6642, 40.4205, 145), ("San Francisco el Grande", -3.7144, 40.4105, 45)]


def orden(g):
    return round(float(g[0]), 1), round(float(g[1]), 1)


if __name__ == "__main__":
    from geo import a_local
    rel = Relieve()
    sale = {"barrios": [], "calles": [], "lugares": []}
    t = leer("barrios")
    g, n, s = geometrias(t), principal(t), t["subtype"].to_pylist()
    vistos = set()
    for gi, ni, si in zip(g, n, s):
        x, y = orden(shapely.get_coordinates(gi)[0])
        if ni and si in ("neighborhood", "macrohood", "microhood") and X0 < x < X1 and Y0 < y < Y1 and ni not in vistos:
            vistos.add(ni)
            sale["barrios"].append([ni, x, y, round(float(rel.en(x, y)), 1), {"macrohood": 0, "neighborhood": 1}.get(si, 2)])
    c = leer("calles")
    cl, sub, nm = np.array([v or "" for v in c["class"].to_pylist()]), np.array(c["subtype"].to_pylist()), np.array(principal(c), object)
    k = np.flatnonzero((sub == "road") & np.isin(cl, ["primary", "secondary", "tertiary", "residential", "pedestrian", "living_street"])
                       & np.array([bool(v) for v in nm]))
    g = geometrias(c.take(k))
    porn: dict[str, list] = {}
    for gi, ni, ci in zip(g, nm[k], cl[k]):
        porn.setdefault(ni, []).append((gi, ci))
    peso = {"primary": 0, "secondary": 0, "tertiary": 1, "pedestrian": 1, "living_street": 2, "residential": 2}
    for ni, tramos in porn.items():
        largo = sum(shapely.length(a) for a, _ in tramos)
        r = min(peso[b] for _, b in tramos)
        if largo < (500 if r == 0 else 260 if r == 1 else 170):
            continue
        a = max((x for x, _ in tramos), key=shapely.length)
        p, q = shapely.get_coordinates(shapely.line_interpolate_point(a, [.5, .55], normalized=True))
        if X0 < p[0] < X1 and Y0 < p[1] < Y1:
            corto = re.sub(r"^Calle (de la |de los |de las |del |de )?", "", ni)
            sale["calles"].append([corto[:1].upper() + corto[1:], *orden(p), round(float(rel.en(*p)), 1), r])
    for ni, lon, lat, alto in LUGARES:
        x, y = (round(float(v), 1) for v in a_local(lon, lat))
        sale["lugares"].append([ni, x, y, round(float(rel.en(x, y)) + alto, 1)])
    (SALIDA / "rotulos.json").write_text(json.dumps(sale, ensure_ascii=False, separators=(",", ":")))
    print({a: len(b) for a, b in sale.items()}, (SALIDA / "rotulos.json").stat().st_size // 1024, "KB")
