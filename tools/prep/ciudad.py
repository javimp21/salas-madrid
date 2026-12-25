"""Construye las celdas de edificios, calles, árboles, farolas y relieve de Madrid."""
from __future__ import annotations

import json
import multiprocessing
import struct
import sys
import time
import zlib

import numpy as np
import pyarrow.parquet as pq
import shapely
import shapely.errors
from PIL import Image, ImageDraw, ImageFilter

from geo import (planos, CACHE, CELDA, E0, N0, NX, NY, SALIDA, X0, X1, Y0, Y1, Z0, Relieve, a_local, a_lonlat,
                 alturas_terrarium, guardar_gz)

Q = 0.05                                             # resolución planimétrica de las celdas
OV = CACHE / "overture"

# Alturas conocidas que faltan o fallan en los datos abiertos (metros sobre rasante).
ALTURAS_REVISADAS = {
    "Movistar Arena": 33.0, "Palacio Real": 34.0, "Torre de Madrid": 142.0, "Torrespaña": 0,
    "Torres de Colón": 116.0, "La Riviera": 8.5, "Torre de Valencia": 94.0,
}


def leer(nombre):
    return pq.read_table(OV / f"{nombre}.parquet")


def geometrias(tabla):
    g = shapely.from_wkb(tabla["geometry"].to_pylist())
    return shapely.transform(g, lambda c: np.column_stack(a_local(c[:, 0], c[:, 1])))


def numeros(tabla, col):
    return np.array([np.nan if v is None else v for v in tabla[col].to_pylist()], float)


def principal(tabla):
    return [(n or {}).get("primary") for n in tabla["names"].to_pylist()]


def semilla(ids):
    return np.array([zlib.crc32(i.encode()) & 0xFFFF for i in ids], np.uint16)


# ---------------------------------------------------------------- edificios
def edificios(rel: Relieve):
    t, p = leer("edificios"), leer("partes")
    gt, gp = geometrias(t), geometrias(p)
    con_partes = set(p["building_id"].to_pylist())
    ids = t["id"].to_pylist()
    usar = np.array([i not in con_partes for i in ids]) & ~np.array(
        [bool(v) for v in t["is_underground"].to_pylist()])
    usar_p = ~np.array([bool(v) for v in p["is_underground"].to_pylist()])
    clase = np.array([c or "" for c in t["class"].to_pylist()])
    sub = np.array([c or "" for c in t["subtype"].to_pylist()])
    usar &= clase != "roof"
    nombres = principal(t)
    por_id = {i: k for k, i in enumerate(ids)}
    padre = np.array([por_id.get(b, -1) for b in p["building_id"].to_pylist()])

    g = np.concatenate([gt[usar], gp[usar_p]])
    h = np.concatenate([numeros(t, "height")[usar], numeros(p, "height")[usar_p]])
    f = np.concatenate([numeros(t, "num_floors")[usar], numeros(p, "num_floors")[usar_p]])
    m = np.concatenate([numeros(t, "min_height")[usar], numeros(p, "min_height")[usar_p]])
    m = np.nan_to_num(m)
    raiz = np.concatenate([np.flatnonzero(usar), padre[usar_p]])
    sem = semilla([ids[r] if r >= 0 else "x" for r in raiz])
    tipo = np.array([sub[r] if r >= 0 else "" for r in raiz])
    plano = np.concatenate([np.array([v or "" for v in t["roof_shape"].to_pylist()])[usar],
                            np.array([v or "" for v in p["roof_shape"].to_pylist()])[usar_p]])

    area = shapely.area(g)
    c = shapely.centroid(g)
    cx, cy = shapely.get_x(c), shapely.get_y(c)
    # Una altura con muchos decimales procede de un modelo automático: vale menos que las plantas.
    automatica = np.abs(h * 10 - np.round(h * 10)) > 1e-3
    alto = np.where(np.isfinite(h) & ~automatica, h, np.nan)
    alto = np.where(np.isnan(alto) & np.isfinite(f), f * 3.15 + 1.0, alto)
    alto = np.where(np.isnan(alto) & np.isfinite(h) & (h > 3), h, alto)
    origen = np.where(np.isfinite(alto), 1, 0)
    # Sin dato: mediana de los vecinos con dato y tamaño parecido.
    conocidos = np.flatnonzero(np.isfinite(alto) & (area > 60))
    arbol = shapely.STRtree(c[conocidos])
    faltan = np.flatnonzero(np.isnan(alto))
    a, b = arbol.query(c[faltan], predicate="dwithin", distance=130)
    orden = np.argsort(a, kind="stable")
    a, b = a[orden], b[orden]
    cortes = np.searchsorted(a, np.arange(len(faltan) + 1))
    va = alto[conocidos]
    for k, i in enumerate(faltan):
        v = va[b[cortes[k]:cortes[k + 1]]]
        alto[i] = np.percentile(v, 55) if len(v) else 12.0
    alto = np.where((origen == 0) & (area < 45), np.minimum(alto, 5.0), alto)
    for k, r in enumerate(raiz):
        if r >= 0 and nombres[r] in ALTURAS_REVISADAS and k < usar.sum():
            alto[k] = ALTURAS_REVISADAS[nombres[r]] or alto[k]
    dentro = (cx > X0) & (cx < X1) & (cy > Y0) & (cy < Y1) & (area > 12) & (alto > 1.5)
    n_sel = int(dentro.sum())
    print("edificios", n_sel, "| altura con dato", int(origen[dentro].sum()), "| estimada", int((origen[dentro] == 0).sum()))

    sel = dict(g=g[dentro], alto=alto[dentro], m=m[dentro], sem=sem[dentro], tipo=tipo[dentro], area=area[dentro],
               cx=cx[dentro], cy=cy[dentro], plano=plano[dentro])
    resumen = {"edificios": n_sel, "alturaConDato": int(origen[dentro].sum())}
    resumen["base"] = empaquetar(sel, rel, "base", simplificar=3.0, minimo=60, inclinadas=False)
    resumen["detalle"] = empaquetar(sel, rel, "detalle", simplificar=0.12, minimo=12, inclinadas=True)
    return resumen


def claves(gid, xi, yi):
    return (gid.astype(np.int64) << 34) | ((xi + 65536).astype(np.int64) << 17) | (yi + 65536).astype(np.int64)


def diferencia(a, b):
    """Resta con rejilla; las geometrías que GEOS no resuelve se quedan sin cubierta inclinada."""
    try:
        return shapely.difference(a, b, grid_size=1.0), np.ones(len(a), bool)
    except shapely.errors.GEOSException:
        sale, bien = np.full(len(a), None, object), np.zeros(len(a), bool)
        for i in range(len(a)):
            try:
                sale[i] = shapely.difference(a[i], b[i], grid_size=1.0)
                bien[i] = True
            except shapely.errors.GEOSException:
                pass
        return sale, bien


def triangular(caras):
    """Triángulos de cada cara, índice de su cara y máscara de las que se pudieron resolver."""
    try:
        t, i = shapely.get_parts(shapely.constrained_delaunay_triangles(caras), return_index=True)
        return t, i, np.ones(len(caras), bool)
    except shapely.errors.GEOSException:
        ts, ids, bien = [], [], np.zeros(len(caras), bool)
        for k, cara in enumerate(caras):
            try:
                t = shapely.get_parts(shapely.constrained_delaunay_triangles(cara))
            except shapely.errors.GEOSException:
                continue
            ts.append(t); ids.append(np.full(len(t), k)); bien[k] = True
        return np.concatenate(ts), np.concatenate(ids), bien


def una_celda(arg):
    s, rel, o, celda, g, idx, minimo, inclinadas = arg
    gg = shapely.transform(g, lambda c: (c - o) / Q)
    gg = shapely.make_valid(shapely.set_precision(gg, 1.0))
    partes, de = shapely.get_parts(gg, return_index=True)
    partes, d2 = shapely.get_parts(partes, return_index=True)
    de = de[d2]
    ok = (shapely.get_type_id(partes) == 3) & (shapely.area(partes) * Q * Q > minimo * .6)
    partes, de = partes[ok], de[ok]
    if not len(partes):
        return None
    alto, mini, sem, tipo, plano = (s[k][de] for k in ("alto", "m", "sem", "tipo", "plano"))
    area = shapely.area(partes) * Q * Q

    # cubierta inclinada: faldones hacia un contorno interior (interpretación, no LOD2)
    interior = np.full(len(partes), None, object)
    faldon = np.full(len(partes), None, object)
    sube = np.zeros(len(partes))
    if inclinadas:
        fino = np.minimum(np.sqrt(area) * .22, 4.6)
        cand = (alto < 34) & (area > 55) & (area < 3200) & (plano != "flat") & (tipo != "industrial") & (sem % 10 < 8)
        q = np.flatnonzero(cand)
        dentro = shapely.set_precision(shapely.buffer(partes[q], -fino[q] / Q, join_style="mitre", mitre_limit=2.5), 1.0)
        bien = (shapely.get_type_id(dentro) == 3) & (shapely.area(dentro) * Q * Q > 4)
        q, dentro = q[bien], dentro[bien]
        if len(q):
            resto, bien = diferencia(partes[q], dentro)
            q, dentro, resto = q[bien], dentro[bien], resto[bien]
            bien = triangular(resto)[2] & triangular(dentro)[2] if len(q) else np.zeros(0, bool)
            q = q[bien]
            interior[q], faldon[q] = dentro[bien], resto[bien]
            sube[q] = fino[q] * .44

    rings, ri = shapely.get_rings(partes, return_index=True)
    co, ci = shapely.get_coordinates(rings, return_index=True)
    co = co.astype(np.int64)
    gid = ri[ci]
    fin = np.r_[ci[1:] != ci[:-1], True]
    suelo = rel.en(co[:, 0] * Q + o[0], co[:, 1] * Q + o[1])
    bajo = np.full(len(partes), 1e9)
    np.minimum.at(bajo, gid, suelo)
    media = np.bincount(gid, suelo, len(partes)) / np.maximum(np.bincount(gid, minlength=len(partes)), 1)
    zt = media + alto
    zb = np.where(mini > 2, media + mini, bajo - 1.2)
    hay = sube > 0
    if hay.any():
        r2, r2i = shapely.get_rings(interior[hay], return_index=True)
        c2, c2i = shapely.get_coordinates(r2, return_index=True)
        c2 = c2.astype(np.int64)
        g2 = np.flatnonzero(hay)[r2i[c2i]]
    else:
        c2, g2 = np.zeros((0, 2), np.int64), np.zeros(0, int)
    X, Y, G = np.r_[co[:, 0], c2[:, 0]], np.r_[co[:, 1], c2[:, 1]], np.r_[gid, g2]
    techo = np.r_[np.zeros(len(co), bool), np.ones(len(c2), bool)]
    Zt = np.where(techo, zt[G] + sube[G], zt[G])
    cod = {"residential": 1, "commercial": 2, "civic": 3, "religious": 4, "industrial": 5, "education": 6,
           "medical": 6, "entertainment": 7}
    kt = np.array([cod.get(x, 0) for x in tipo], np.uint8)[G]
    fl = (np.r_[fin, np.ones(len(c2), bool)] * 1 + techo * 2 + (sube[G] > 0) * 4).astype(np.uint8)

    # triangulación: alero-cumbrera + meseta, o tapa plana
    planas, q = np.flatnonzero(~hay), np.flatnonzero(hay)
    caras = np.concatenate([partes[planas], faldon[q], interior[q]])
    duenos = np.concatenate([planas, q, q])
    tri, ti, _ = triangular(caras)
    ct = np.round(shapely.get_coordinates(tri)).astype(np.int64).reshape(-1, 4, 2)[:, :3]
    k_v = claves(G, X, Y)
    orden = np.argsort(k_v, kind="stable")
    k_t = claves(np.repeat(duenos[ti], 3), ct[..., 0].ravel(), ct[..., 1].ravel())
    pos = np.minimum(np.searchsorted(k_v[orden], k_t), len(orden) - 1)
    acierto = (k_v[orden][pos] == k_t).reshape(-1, 3).all(1)
    ind = orden[pos].reshape(-1, 3)[acierto]
    A, B, C = ind.T
    cruz = (X[B] - X[A]) * (Y[C] - Y[A]) - (Y[B] - Y[A]) * (X[C] - X[A])
    ind[cruz < 0] = ind[cruz < 0][:, ::-1]
    ind = ind[cruz != 0]
    lim = lambda a: np.clip(a, -32767, 32767)
    # Planos con deltas: comprime mucho mejor que registros intercalados. «u» la calcula la web.
    crudo = (struct.pack("<4sIIff", b"EDI3", len(X), ind.size, o[0], o[1])
             + planos(lim(X)) + planos(lim(Y)) + planos(np.round(zb[G] * 10))
             + planos(np.round(Zt * 10)) + planos(sem[G]) + kt.tobytes() + fl.tobytes())
    crudo += planos(ind.ravel(), 24)
    return celda, crudo, len(X), len(ind), len(partes), int(hay.sum()), 1 - acierto.mean()


def empaquetar(s, rel, capa, simplificar, minimo, inclinadas):
    usar = s["area"] > minimo
    g = shapely.simplify(s["g"][usar], simplificar)
    idx = np.flatnonzero(usar)
    cel = (np.clip(((s["cy"][idx] - Y0) // CELDA).astype(int), 0, NY - 1) * NX
           + np.clip(((s["cx"][idx] - X0) // CELDA).astype(int), 0, NX - 1))
    trabajos = []
    for celda in np.unique(cel):
        k = np.flatnonzero(cel == celda)
        o = np.array([X0 + (celda % NX + .5) * CELDA, Y0 + (celda // NX + .5) * CELDA])
        campos = {c: s[c][idx[k]] for c in ("alto", "m", "sem", "tipo", "plano")}
        trabajos.append((campos, rel, o, int(celda), g[k], idx[k], minimo, inclinadas))
    trabajos.sort(key=lambda t: -len(t[4]))
    with multiprocessing.Pool(4) as grupo:
        hechos = sorted(r for r in grupo.imap_unordered(una_celda, trabajos) if r)
    total_v, total_t, total_b, tejados = (sum(h[i] for h in hechos) for i in (2, 3, 4, 5))
    peor = max(h[6] for h in hechos)
    if capa == "base":
        # la base viaja en un único archivo para dibujar Madrid con una sola petición
        peso = guardar_gz(SALIDA / "base.bin.gz", b"".join(h[1] for h in hechos))
        indice = [{"celda": h[0], "bytes": len(h[1])} for h in hechos]
    else:
        indice = [{"celda": h[0], "gz": guardar_gz(SALIDA / "detalle" / f"{h[0]}.bin.gz", h[1])} for h in hechos]
        peso = sum(i["gz"] for i in indice)
    print(f"{capa}: {total_b} volúmenes, {total_v} vértices, {total_t} triángulos de cubierta, "
          f"{tejados} cubiertas inclinadas, {peso/1e6:.2f} MB gz, peor pérdida {peor:.2%}")
    return {"volumenes": total_b, "cubiertasInclinadas": tejados, "bytesGz": peso, "celdas": indice}


# ---------------------------------------------------------------- calles, árboles y luz
ANCHO = {"motorway": 15, "trunk": 14, "primary": 13, "secondary": 11, "tertiary": 9, "residential": 6.5,
         "living_street": 5.5, "unclassified": 6, "service": 3.6, "pedestrian": 6, "unknown": 4}
LUZ = {"motorway": .9, "trunk": 1, "primary": 1, "secondary": .95, "tertiary": .85, "residential": .7,
       "living_street": .72, "unclassified": .6, "pedestrian": .75, "service": .22, "unknown": .2}


def calles(rel: Relieve):
    t = leer("calles")
    cl = np.array([c or "unknown" for c in t["class"].to_pylist()])
    sub = np.array(t["subtype"].to_pylist())
    tunel = np.array([any("is_tunnel" in (f["values"] or []) for f in (fl or [])) for fl in t["road_flags"].to_pylist()])
    k = np.flatnonzero((sub == "road") & np.isin(cl, list(ANCHO)) & ~tunel)
    g = shapely.simplify(geometrias(t.take(k)), .4)
    cl = cl[k]
    caja = shapely.box(X0 - 300, Y0 - 300, X1 + 300, Y1 + 300)
    dentro = shapely.intersects(g, caja)
    g, cl = g[dentro], cl[dentro]
    co, gi = shapely.get_coordinates(g, return_index=True)
    fin = np.r_[gi[1:] != gi[:-1], True]
    c0 = shapely.get_coordinates(shapely.centroid(g))
    ix = np.clip(((c0[:, 0] - X0) // CELDA).astype(int), 0, NX - 1)
    iy = np.clip(((c0[:, 1] - Y0) // CELDA).astype(int), 0, NY - 1)
    cel = (iy * NX + ix)[gi]
    anchos = np.array([ANCHO[c] for c in cl])[gi]
    rango = {"motorway": 3, "trunk": 3, "primary": 3, "secondary": 3, "tertiary": 2, "pedestrian": 0, "living_street": 0}
    rg = np.array([rango.get(c, 1) for c in cl])[gi]
    trozos, indice = [], []
    for c in range(NX * NY):
        q = np.flatnonzero(cel == c)
        if not len(q):
            continue
        o = (X0 + (c % NX + .5) * CELDA, Y0 + (c // NX + .5) * CELDA)
        trozos.append([np.clip(np.round((co[q, k] - o[k]) / Q), -32767, 32767) for k in (0, 1)]
                      + [np.round(anchos[q] * 10), fin[q] * 1 + rg[q].astype(int) * 2])
        indice.append({"celda": c, "n": len(q)})
    # la cota no viaja: la web la lee del mismo relieve
    x, y, w, fl = (np.concatenate([t[k] for t in trozos]) for k in range(4))
    peso = guardar_gz(SALIDA / "calles.bin.gz", planos(x) + planos(y) + w.astype(np.uint8).tobytes() + fl.astype(np.uint8).tobytes())
    print(f"calles: {len(g)} tramos, {len(co)} puntos, {peso/1e6:.2f} MB gz")
    return g, cl, {"tramos": int(len(g)), "bytesGz": peso, "celdas": indice}


def arboles(rel: Relieve):
    s = leer("suelo")
    cl = np.array([c or "" for c in s["class"].to_pylist()])
    g = geometrias(s.take(np.flatnonzero(cl == "tree")))
    pts = [shapely.get_coordinates(g[shapely.get_type_id(g) == 0])]
    n_censo = len(pts[0])
    filas = geometrias(s.take(np.flatnonzero(cl == "tree_row")))
    filas = filas[shapely.get_type_id(filas) == 1]
    for l in filas:
        d = np.arange(3, max(shapely.length(l), 4), 8.0)
        pts.append(shapely.get_coordinates(shapely.line_interpolate_point(l, d)))
    rng = np.random.default_rng(7)
    masas = [geometrias(s.take(np.flatnonzero(np.isin(cl, ["forest", "wood", "scrub"]))))]
    u = leer("usos")
    ucl = np.array([c or "" for c in u["class"].to_pylist()])
    masas.append(geometrias(u.take(np.flatnonzero(np.isin(ucl, ["park"])))))
    marco = shapely.box(X0, Y0, X1, Y1)
    recreados = 0
    for bloque, densidad in zip(masas, (1 / 90, 1 / 210)):
        for a in bloque:
            if shapely.get_type_id(a) not in (3, 6):
                continue
            a = shapely.intersection(shapely.make_valid(a), marco)
            ar = shapely.area(a)
            if ar < 400:
                continue
            n = int(min(ar * densidad, 9000))
            x0, y0, x1, y1 = shapely.bounds(a)
            m = int(n * max(1, (x1 - x0) * (y1 - y0) / ar))
            q = np.column_stack([rng.uniform(x0, x1, m), rng.uniform(y0, y1, m)])
            shapely.prepare(a)
            q = q[shapely.contains_xy(a, q[:, 0], q[:, 1])][:n]
            pts.append(q)
            recreados += len(q)
    p = np.concatenate(pts)
    ok = (p[:, 0] > X0) & (p[:, 0] < X1) & (p[:, 1] > Y0) & (p[:, 1] < Y1)
    p = p[ok]
    # ni dentro de un edificio ni dos copas a menos de 2,5 m
    _, un = np.unique(np.round(p / 2.5).astype(int), axis=0, return_index=True)
    p = p[np.sort(un)]
    ed = geometrias(leer("edificios"))
    dentro, _ = shapely.STRtree(ed).query(shapely.points(p), predicate="within")
    p = np.delete(p, np.unique(dentro), axis=0)
    ix, iy = ((p[:, 0] - X0) // CELDA).astype(int), ((p[:, 1] - Y0) // CELDA).astype(int)
    cel = iy * NX + ix
    # Solo viaja la posición, a 25 cm y ordenada por franjas para que comprima. Cota, tamaño y tono
    # los pone la web (relieve y azar con semilla), igual que el orden aleatorio de cada celda.
    ox, oy = X0 + (cel % NX + .5) * CELDA, Y0 + (cel // NX + .5) * CELDA
    qx, qy = np.round((p[:, 0] - ox) * 4).astype(int), np.round((p[:, 1] - oy) * 4).astype(int)
    orden = np.lexsort((qx, qy // 100, cel))
    qx, qy, cel = qx[orden], qy[orden], cel[orden]
    peso = guardar_gz(SALIDA / "arboles.bin.gz", planos(qx) + planos(qy))
    cuenta = np.bincount(cel, minlength=NX * NY)
    print(f"árboles: {len(p)} ({n_censo} puntos cartografiados en origen, {recreados} recreados en parques), {peso/1e6:.2f} MB gz")
    return {"arboles": int(len(p)), "bytesGz": peso, "celdas": [{"celda": int(c), "n": int(n)} for c, n in enumerate(cuenta) if n]}


def luz_y_farolas(rel, g, cl):
    """Textura RGB: R farolas, G vegetación, B agua. Y puntos de farola."""
    N = 2048
    esc = N / (X1 - X0)
    a_px = lambda c: [((x - X0) * esc, (Y1 - y) * esc) for x, y in c]
    luz = Image.new("F", (N, N))
    d = ImageDraw.Draw(luz)
    for linea, c in sorted(zip(g, cl), key=lambda v: LUZ[v[1]]):
        d.line(a_px(shapely.get_coordinates(linea)), fill=LUZ[c] * 255, width=max(1, round(ANCHO[c] * esc)))
    inf = leer("infra")
    ic = np.array([c or "" for c in inf["class"].to_pylist()])
    far = shapely.get_coordinates(shapely.centroid(geometrias(inf.take(np.flatnonzero(ic == "street_lamp")))))
    reales = len(far)
    ocupadas = set(map(tuple, np.round(far / 60).astype(int)))
    extra, lado = [], 1
    for linea, c in zip(g, cl):
        if LUZ[c] < .5:
            continue
        L = shapely.length(linea)
        for s in np.arange(9, L, 27):
            p, q = shapely.get_coordinates(shapely.line_interpolate_point(linea, [s, min(s + 1, L)]))
            if tuple(np.round(p / 60).astype(int)) in ocupadas:
                continue
            t = q - p
            m = np.hypot(*t) or 1
            lado = -lado
            extra.append(p + np.array([-t[1], t[0]]) / m * lado * (ANCHO[c] / 2 + 1))
    far = np.concatenate([far, np.array(extra)])
    ok = (far[:, 0] > X0) & (far[:, 0] < X1) & (far[:, 1] > Y0) & (far[:, 1] < Y1)
    far = far[ok]
    qx, qy = (np.round(far[:, k] / .2).astype(int) for k in (0, 1))
    orden = np.lexsort((qx, qy // 500))
    peso = guardar_gz(SALIDA / "farolas.bin.gz", planos(qx[orden]) + planos(qy[orden]))

    def capa(tablas):
        im = Image.new("L", (N, N))
        dd = ImageDraw.Draw(im)
        for geos in tablas:
            for a in shapely.get_parts(geos):
                if shapely.get_type_id(a) != 3:
                    continue
                dd.polygon(a_px(shapely.get_coordinates(a.exterior)), fill=255)
                for h in a.interiors:
                    dd.polygon(a_px(shapely.get_coordinates(h)), fill=0)
        return im
    u, w, s = leer("usos"), leer("agua"), leer("suelo")
    uc = np.array([c or "" for c in u["class"].to_pylist()])
    wc = np.array([c or "" for c in w["class"].to_pylist()])
    sc = np.array([c or "" for c in s["class"].to_pylist()])
    verde = capa([geometrias(u.take(np.flatnonzero(np.isin(uc, ["park", "garden", "grass", "golf_course", "cemetery"])))),
                  geometrias(s.take(np.flatnonzero(np.isin(sc, ["forest", "wood", "scrub", "grass", "grassland"]))))])
    agua = capa([geometrias(w.take(np.flatnonzero(~np.isin(wc, ["swimming_pool", "wastewater"]))))])
    a = np.asarray(luz)
    halo = np.asarray(luz.convert("L").filter(ImageFilter.GaussianBlur(3.2)), np.float32)
    r = np.clip(a * .62 + halo * .8, 0, 255).astype(np.uint8)
    im = Image.merge("RGB", (Image.fromarray(r), verde.filter(ImageFilter.GaussianBlur(.7)), agua.filter(ImageFilter.GaussianBlur(.6))))
    im.save(SALIDA / "capas.webp", quality=72, method=6)
    im.resize((1536, 1536), Image.LANCZOS).save(SALIDA / "capas-m.webp", quality=60, method=6)   # móvil
    print(f"farolas: {len(far)} ({reales} cartografiadas), {peso/1e6:.2f} MB gz; capas.webp {(SALIDA/'capas.webp').stat().st_size/1e6:.2f} MB")
    return {"farolas": int(len(far)), "farolasCartografiadas": int(reales), "bytesGz": peso}


def periferia(rel):
    t = leer("periferia")
    g = geometrias(t)
    c = shapely.get_coordinates(shapely.centroid(g))
    ar = shapely.area(g)
    fuera = (c[:, 0] < X0) | (c[:, 0] > X1) | (c[:, 1] < Y0) | (c[:, 1] > Y1)
    k = np.flatnonzero(fuera & (ar > 130))
    g, c, ar = g[k], c[k], ar[k]
    h, f = numeros(t, "height")[k], numeros(t, "num_floors")[k]
    alto = np.where(np.isfinite(f), f * 3.15 + 1, np.where(np.isfinite(h) & (h > 3), h, 9 + np.minimum(ar, 900) / 110))
    r = shapely.get_coordinates(shapely.oriented_envelope(g), return_index=True)
    ini = np.searchsorted(r[1], np.arange(len(g)))
    a, b, d = r[0][ini], r[0][ini + 1], r[0][ini + 2]
    e1, e2 = b - a, d - b
    l1, l2 = np.hypot(*e1.T), np.hypot(*e2.T)
    lleno = np.sqrt(np.clip(ar / np.maximum(l1 * l2, 1), .35, 1))
    v = np.zeros(len(g), dtype=[("x", "<i2"), ("y", "<i2"), ("z", "<i2"), ("a", "<i2"), ("l", "<u2"), ("w", "<u2"), ("h", "<u2"), ("s", "<u2")])
    m = (a + d) / 2
    v["x"], v["y"] = np.round(m[:, 0]), np.round(m[:, 1])
    v["z"] = np.round(rel_lejos(rel, m[:, 0], m[:, 1]) * 10)
    v["a"] = np.round(np.arctan2(e1[:, 1], e1[:, 0]) * 10000)
    v["l"], v["w"], v["h"] = np.round(l1 * lleno * 10), np.round(l2 * lleno * 10), np.round(np.clip(alto, 3, 250) * 10)
    v["s"] = np.random.default_rng(5).integers(0, 65536, len(g))
    peso = guardar_gz(SALIDA / "periferia.bin.gz", v.tobytes())
    print(f"periferia: {len(g)} volúmenes simplificados, {peso/1e6:.2f} MB gz")
    return {"volumenes": int(len(g)), "bytesGz": peso}


def rel_lejos(rel, x, y):
    lim = rel.X0 + rel.PASO * (rel.N - 1)
    cerca = (x > rel.X0) & (x < lim) & (y > rel.Y0) & (y < lim)
    z = rel.en(x, y)
    if (~cerca).any():
        z = np.where(cerca, z, alturas_terrarium(*a_lonlat(x, y), 11) - Z0)
    return z


def relieve(rel):
    n = rel.N
    crudo = struct.pack("<4sIfff", b"REL1", n, rel.X0, rel.Y0, rel.PASO) + np.round((rel.z - Z0) * 10).astype("<i2").tobytes()
    a = guardar_gz(SALIDA / "relieve.bin.gz", crudo)
    # horizonte: anillo polar de 5 a 85 km, con la sierra de Guadarrama
    rayos, anillos = 360, 84
    r = 6200 * (85000 / 6200) ** (np.arange(anillos) / (anillos - 1))
    ang = np.arange(rayos) / rayos * 2 * np.pi
    A, R = np.meshgrid(ang, r)
    x, y = np.sin(A) * R, np.cos(A) * R
    z = np.empty_like(x)
    cerca = R < 14000
    z[cerca] = rel_lejos(rel, x[cerca], y[cerca])
    z[~cerca] = alturas_terrarium(*a_lonlat(x[~cerca], y[~cerca]), 9) - Z0
    z -= R ** 2 / (2 * 6371000 * 1.13)                 # curvatura con refracción media
    crudo = struct.pack("<4sII", b"HOR1", rayos, anillos) + r.astype("<f4").tobytes() + np.round(z).astype("<i2").tobytes()
    b = guardar_gz(SALIDA / "horizonte.bin.gz", crudo)
    print(f"relieve {a/1e6:.2f} MB, horizonte {b/1e6:.2f} MB, cota máx. del horizonte {z.max()+Z0:.0f} m, fuente {rel.fuente}")
    return {"fuente": rel.fuente, "bytesGz": a + b}


def principal_():
    t = time.time()
    SALIDA.mkdir(parents=True, exist_ok=True)
    rel = Relieve()
    info = {}
    pasos = sys.argv[1:] or ["relieve", "edificios", "calles", "arboles", "periferia"]
    if "relieve" in pasos:
        info["relieve"] = relieve(rel)
    if "edificios" in pasos:
        info["edificios"] = edificios(rel)
    if "calles" in pasos:
        g, cl, info["calles"] = calles(rel)
        info["farolas"] = luz_y_farolas(rel, g, cl)
    if "arboles" in pasos:
        info["arboles"] = arboles(rel)
    if "periferia" in pasos:
        info["periferia"] = periferia(rel)
    trozos = CACHE / "resumen"
    trozos.mkdir(exist_ok=True)
    for k, v in info.items():
        (trozos / f"{k}.json").write_text(json.dumps(v, ensure_ascii=False))
    total = dict(crs="EPSG:25830", origen=[E0, N0, Z0], celda=CELDA, rejilla=[X0, Y0, NX, NY], q=Q,
                 overture=(OV / "version.txt").read_text())
    for f in sorted(trozos.glob("*.json")):
        total[f.stem] = json.loads(f.read_text())
    (SALIDA / "ciudad.json").write_text(json.dumps(total, ensure_ascii=False, separators=(",", ":")))
    print(f"{' '.join(pasos)}: {time.time()-t:.0f} s")


if __name__ == "__main__":
    principal_()
