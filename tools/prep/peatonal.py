"""Prepara, desde OpenStreetMap (Overture), el grafo de calles a pie y un Metro de respaldo sin horarios.

Salida (se guarda con el proyecto, para que la actualización diaria no necesite nada más que Python):
  tools/datos/peatonal.json.gz   calles transitables a menos de 1.600 m de cada sala
  tools/datos/metro_osm.json     estaciones, trazado y orden de las líneas
"""
from __future__ import annotations

import heapq
import json
import math

import numpy as np
import shapely

from ciudad import geometrias, leer, principal
from geo import RAIZ, a_lonlat, guardar_gz

RADIO = 1600.0
NO_A_PIE = {"motorway", "trunk", "track", "cycleway", "unknown", "bridleway"}
LINEAS = {
    "1": ("#38a3dc", "Pinar de Chamartín|Bambú|Chamartín|Plaza de Castilla|Valdeacederas|Tetuán|Estrecho|Alvarado|Cuatro Caminos|Ríos Rosas|Iglesia|Bilbao|Tribunal|Gran Vía|Sol|Tirso de Molina|Antón Martín|Estación del Arte|Atocha|Menéndez Pelayo|Pacífico|Puente de Vallecas|Nueva Numancia|Portazgo|Buenos Aires|Alto del Arenal|Miguel Hernández|Sierra de Guadalupe|Villa de Vallecas|Congosto|La Gavia|Las Suertes|Valdecarros"),
    "2": ("#e0313f", "Las Rosas|Avenida de Guadalajara|Alsacia|La Almudena|La Elipa|Ventas|Manuel Becerra|Goya|Príncipe de Vergara|Retiro|Banco de España|Sevilla|Sol|Ópera|Santo Domingo|Noviciado|San Bernardo|Quevedo|Canal|Cuatro Caminos"),
    "3": ("#ffd83d", "El Casar|Villaverde Alto|San Cristóbal|Villaverde Bajo - Cruce|Ciudad de los Ángeles|San Fermín - Orcasur|Hospital 12 de Octubre|Almendrales|Legazpi|Delicias|Palos de la Frontera|Embajadores|Lavapiés|Sol|Callao|Plaza de España|Ventura Rodríguez|Argüelles|Moncloa"),
    "4": ("#b56a5b", "Argüelles|San Bernardo|Bilbao|Alonso Martínez|Colón|Serrano|Velázquez|Goya|Lista|Diego de León|Avenida de América|Prosperidad|Alfonso XIII|Avenida de la Paz|Arturo Soria|Esperanza|Canillas|Mar de Cristal|San Lorenzo|Parque de Santa María|Hortaleza|Manoteras|Pinar de Chamartín"),
    "5": ("#9ccb2c", "Alameda de Osuna|El Capricho|Canillejas|Torre Arias|Suanzes|Ciudad Lineal|Pueblo Nuevo|Quintana|El Carmen|Ventas|Diego de León|Núñez de Balboa|Rubén Darío|Alonso Martínez|Chueca|Gran Vía|Callao|Ópera|La Latina|Puerta de Toledo|Acacias|Pirámides|Marqués de Vadillo|Urgel|Oporto|Vista Alegre|Carabanchel|Eugenia de Montijo|Aluche|Empalme|Campamento|Casa de Campo"),
    "6": ("#b4b8bd", "Laguna|Carpetana|Oporto|Opañel|Plaza Elíptica|Usera|Legazpi|Arganzuela-Planetario|Méndez Álvaro|Pacífico|Conde de Casal|Sainz de Baranda|O'Donnell|Manuel Becerra|Diego de León|Avenida de América|República Argentina|Nuevos Ministerios|Cuatro Caminos|Guzmán el Bueno|Vicente Aleixandre|Ciudad Universitaria|Moncloa|Argüelles|Príncipe Pío|Puerta del Ángel|Alto de Extremadura|Lucero|Laguna"),
    "7": ("#ffa23a", "Estadio Metropolitano|Las Musas|San Blas|Simancas|García Noblejas|Ascao|Pueblo Nuevo|Barrio de la Concepción|Parque de las Avenidas|Cartagena|Avenida de América|Gregorio Marañón|Alonso Cano|Canal|Islas Filipinas|Guzmán el Bueno|Francos Rodríguez|Valdezarza|Antonio Machado|Peñagrande|Avenida de la Ilustración|Lacoma|Arroyofresno|Pitis"),
    "8": ("#f589bd", "Nuevos Ministerios|Colombia|Pinar del Rey|Mar de Cristal|Feria de Madrid|Aeropuerto T1-T2-T3|Barajas|Aeropuerto T4"),
    "9": ("#c04a9b", "Paco de Lucía|Mirasierra|Herrera Oria|Barrio del Pilar|Ventilla|Plaza de Castilla|Duque de Pastrana|Pío XII|Colombia|Concha Espina|Cruz del Rayo|Avenida de América|Núñez de Balboa|Príncipe de Vergara|Ibiza|Sainz de Baranda|Estrella|Vinateros|Artilleros|Pavones|Valdebernardo|Vicálvaro|San Cipriano|Puerta de Arganda"),
    "10": ("#4d6bff", "Tres Olivos|Fuencarral|Begoña|Chamartín|Plaza de Castilla|Cuzco|Santiago Bernabéu|Nuevos Ministerios|Gregorio Marañón|Alonso Martínez|Tribunal|Plaza de España|Príncipe Pío|Lago|Batán|Casa de Campo|Colonia Jardín|Aviación Española|Cuatro Vientos|Joaquín Vilumbrales|Puerta del Sur"),
    "11": ("#2fa35a", "Plaza Elíptica|Abrantes|Pan Bendito|San Francisco|Carabanchel Alto|La Peseta|La Fortuna"),
    "R": ("#e9eef5", "Ópera|Príncipe Pío"),
}
CLARAS = {"3", "5", "6", "7", "8", "R"}


def llano(s):
    import unicodedata
    s = "".join(c for c in unicodedata.normalize("NFD", (s or "").lower()) if unicodedata.category(c) != "Mn")
    return "".join(c for c in s.replace("estacion de ", "").replace("avda.", "avenida") if c.isalnum())


def nodos(g):
    """Vértices compartidos → grafo; cada arista guarda su dibujo."""
    ids, xy, ady = {}, [], []
    for l in g:
        c = shapely.get_coordinates(l)
        ant = None
        for x, y in c:
            k = (round(x * 5), round(y * 5))
            if k not in ids:
                ids[k] = len(xy)
                xy.append((x, y))
                ady.append({})
            n = ids[k]
            if ant is not None and n != ant:
                ady[ant][n] = ady[n][ant] = math.dist(xy[ant], xy[n])
            ant = n
    return xy, ady


def camino(xy, ady, ini: dict, fin: dict, tope=6000):
    """Ruta mínima de cualquier vía próxima al origen a cualquiera próxima al destino."""
    d, p, cola, hecho = dict(ini), {}, [(w, n) for n, w in ini.items()], set()
    heapq.heapify(cola)
    mejor = None
    while cola:
        f, n = heapq.heappop(cola)
        if mejor and f >= mejor[0]:
            break
        if n in hecho or f > tope:
            continue
        hecho.add(n)
        if n in fin and (mejor is None or f + fin[n] < mejor[0]):
            mejor = (f + fin[n], n)
        for m, w in ady[n].items():
            if f + w < d.get(m, 1e18):
                d[m], p[m] = f + w, n
                heapq.heappush(cola, (f + w, m))
    if not mejor:
        return None
    r = [mejor[1]]
    while r[-1] in p:
        r.append(p[r[-1]])
    return mejor[0], r[::-1]


def peatonal():
    t = leer("calles")
    cl, sub = np.array([c or "unknown" for c in t["class"].to_pylist()]), np.array(t["subtype"].to_pylist())
    k = np.flatnonzero((sub == "road") & ~np.isin(cl, list(NO_A_PIE)))
    g = geometrias(t.take(k))
    salas = [s["xy"] for s in json.loads((RAIZ / "web/datos/salas.json").read_text("utf-8"))["salas"] if s["xy"]]
    zona = shapely.union_all([shapely.Point(*p).buffer(RADIO) for p in salas])
    shapely.prepare(zona)
    xy, ady = nodos(g[shapely.intersects(zona, g)])
    # Solo la malla conectada más grande: una acera suelta no lleva a ninguna parte.
    vis, mejor = [0] * len(xy), []
    for i in range(len(xy)):
        if vis[i]:
            continue
        pila, grupo = [i], []
        vis[i] = 1
        while pila:
            n = pila.pop()
            grupo.append(n)
            for m in ady[n]:
                if not vis[m]:
                    vis[m] = 1
                    pila.append(m)
        mejor = max(mejor, grupo, key=len)
    vivos = set(mejor)
    cruces = {n for n in vivos if len(ady[n]) != 2}
    num, puntos, aristas = {n: i for i, n in enumerate(sorted(cruces))}, [], []
    for n in sorted(cruces):
        puntos += [round(xy[n][0] * 5), round(xy[n][1] * 5)]
    for n in cruces:
        for m in ady[n]:
            L, linea, a, b = ady[n][m], [n, m], n, m
            while b not in cruces:
                s = next(q for q in ady[b] if q != a)
                L += ady[b][s]
                a, b = b, s
                linea.append(b)
            if n < b or (n == b and linea[1] < linea[-2]):
                dib = shapely.get_coordinates(shapely.simplify(shapely.LineString([xy[q] for q in linea]), 1.2))[1:-1]
                aristas.append([num[n], num[b], round(L * 5), *[int(round(v * 5)) for v in dib.ravel()]])
    peso = guardar_gz(RAIZ / "tools/datos/peatonal.json.gz", json.dumps({"q": .2, "puntos": puntos, "aristas": aristas, "fuente": "OpenStreetMap vía Overture Maps (ODbL)"}, separators=(",", ":")).encode())
    print(f"peatonal: {len(num)} cruces, {len(aristas)} tramos, {peso/1e6:.2f} MB gz")


def metro():
    inf = leer("infra")
    k = np.flatnonzero(np.array([v == "subway_station" for v in inf["class"].to_pylist()]))
    e = inf.take(k)
    pt, nom = shapely.get_coordinates(shapely.centroid(geometrias(e))), principal(e)
    por = {}
    for n, p in zip(nom, pt):
        por.setdefault(llano(n), []).append(p)
    t = leer("calles")
    vias = geometrias(t.take(np.flatnonzero(np.array([a == "rail" and b == "subway" for a, b in zip(t["subtype"].to_pylist(), t["class"].to_pylist())]))))
    xy, ady = nodos(shapely.segmentize(vias, 45))
    arbol = shapely.STRtree(shapely.points(xy))
    est, tramos, lin, fallos = {}, [], {}, []
    for l, (color, lista) in LINEAS.items():
        lin[l] = {"color": color, "texto": "#14110f" if l in CLARAS else "#fff", "nombre": "Ramal" if l == "R" else f"Línea {l}"}
        nombres, ant = lista.split("|"), None
        for n in nombres:
            c = por.get(llano(n)) or next((v for q, v in por.items() if len(llano(n)) > 6 and (llano(n) in q or q in llano(n)) and len(q) > 6), None)
            if not c:
                fallos.append(f"{l}: {n}")
                ant = None
                continue
            p = np.mean(c, axis=0) if len(c) > 1 and np.ptp(np.array(c), axis=0).max() < 600 else c[0]
            i = llano(n)
            s = est.setdefault(i, {"nombre": n, "x": round(float(p[0]), 1), "y": round(float(p[1]), 1), "lineas": []})
            if l not in s["lineas"]:
                s["lineas"].append(l)
            if ant and ant != i:
                a, b = est[ant], s
                cerca = lambda q: {int(u): math.dist(xy[u], (q["x"], q["y"])) * 1.5 for u in arbol.query(shapely.Point(q["x"], q["y"]).buffer(190)) if math.dist(xy[u], (q["x"], q["y"])) < 190}
                mejor = camino(xy, ady, cerca(a), cerca(b))
                recto = math.dist((a["x"], a["y"]), (b["x"], b["y"]))
                if mejor and mejor[0] < recto * 1.6 + 600:
                    pts = [[a["x"], a["y"]]] + [[round(xy[q][0], 1), round(xy[q][1], 1)] for q in mejor[1] if math.dist(xy[q], (a["x"], a["y"])) > 60 and math.dist(xy[q], (b["x"], b["y"])) > 60] + [[b["x"], b["y"]]]
                    pts = [[round(float(u), 1) for u in q] for q in shapely.get_coordinates(shapely.simplify(shapely.LineString(pts), 4))]
                else:
                    pts = [[a["x"], a["y"]], [b["x"], b["y"]]]
                    fallos.append(f"{l}: {a['nombre']}–{b['nombre']} sin trazado, recta de {recto:.0f} m")
                tramos.append({"id": f"{l}:{ant}:{i}", "linea": l, "a": ant, "b": i, "puntos": pts})
            ant = i
    for s in est.values():
        g = a_lonlat(s["x"], s["y"])
        s["geo"] = [round(float(g[0]), 6), round(float(g[1]), 6)]
    (RAIZ / "tools/datos/metro_osm.json").write_text(json.dumps({"fuente": "OpenStreetMap vía Overture Maps (ODbL)", "version": (RAIZ / ".cache/overture/version.txt").read_text().strip(), "lineas": lin, "estaciones": est, "tramos": tramos}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"metro: {len(est)} estaciones, {len(tramos)} tramos; sin resolver: {fallos}")


if __name__ == "__main__":
    metro()
    peatonal()
