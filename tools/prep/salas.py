"""Registro de los 19 espacios. La puerta se ajusta a la fachada real más próxima al portal."""
from __future__ import annotations

import json
import math
import unicodedata

import numpy as np
import shapely

from ciudad import geometrias, leer, principal
from geo import RAIZ, Relieve, a_local

# id, nombre, corto, dirección, barrio, (lon, lat) del portal o acceso, alias, agenda, tipo, interior
S = [
    ("sol", "Sala El Sol", "El Sol", "Calle de los Jardines, 3", "Sol", (-3.701607, 40.419005), ["Sala Sol", "El Sol"], "https://salaelsol.com/agenda/", "club", True),
    ("clamores", "Sala Clamores", "Clamores", "Calle de Alburquerque, 14", "Trafalgar", (-3.700882, 40.431125), ["Clamores Jazz"], "https://www.salaclamores.es/livemusic", "jazz", True),
    ("palma", "Café La Palma", "La Palma", "Calle de la Palma, 62", "Malasaña", (-3.70808, 40.426805), ["Cafe La Palma", "La Palma"], "https://cafelapalma.com/agenda-de-conciertos/", "cafe", True),
    ("libertad", "Café Libertad 8", "Libertad 8", "Calle de la Libertad, 8", "Chueca", (-3.697332, 40.420705), ["Libertad ocho"], "https://libertad8cafe.es/eventos/", "cafe", True),
    ("funhouse", "Fun House", "Fun House", "Calle de Palafox, 8", "Trafalgar", (-3.701153, 40.431359), ["Funhouse Music Bar"], "https://www.funhousemusicbar.com/", "rock", True),
    ("honky", "Honky Tonk", "Honky Tonk", "Calle de Covarrubias, 24", "Almagro", (-3.69761, 40.4302), ["Club Honky", "Honky"], "https://clubhonky.com/programacion/", "rock", True),
    ("siroco", "Siroco", "Siroco", "Calle de San Dimas, 3", "Malasaña", (-3.707746, 40.426897), ["Sala Siroco"], "https://siroco.es/agenda/", "club", True),
    ("moby", "Moby Dick Club", "Moby Dick", "Avenida de Brasil, 5", "Cuatro Torres · Azca", (-3.693995, 40.454492), ["Moby Dick"], "https://www.mobydickclub.com/programacion.php", "club", True),
    ("riviera", "La Riviera", "La Riviera", "Paseo Bajo de la Virgen del Puerto, s/n", "Madrid Río", (-3.721820, 40.412980), ["Sala Riviera", "Riviera"], "https://salariviera.com/conciertos/", "gran", True),
    ("arena", "Movistar Arena", "Movistar Arena", "Avenida de Felipe II, s/n", "Goya", (-3.672560, 40.423900), ["WiZink Center", "Wi Zink", "Palacio de los Deportes", "Palacio de Deportes de la Comunidad de Madrid", "Barclaycard Center"], "https://www.movistararena.es/programacion/", "arena", True),
    ("tempo", "Tempo Club", "Tempo", "Calle del Duque de Osuna, 8", "Conde Duque", (-3.711899, 40.425301), ["Tempo Audiophile Club"], "https://tempoclub.es/conciertos/", "cafe", False),
    ("wurlitzer", "Wurlitzer Ballroom", "Wurlitzer", "Calle de las Tres Cruces, 12", "Sol", (-3.702498, 40.419724), ["Wurli", "Wurlitzer"], "https://wurlitzerballroom.com/agenda", "rock", False),
    ("barracudas", "Barracudas Rock Bar", "Barracudas", "Calle de Brescia, 19", "Guindalera", (-3.662269, 40.436737), ["Barracudas"], "https://barracudasrockbar.com/conciertos/", "rock", False),
    ("cadavra", "Cadavra Club", "Cadavra", "Calle del Caballero de Gracia, 10", "Sol", (-3.700816, 40.41942), ["Cadavra"], "https://cadavraclub.com/", "club", False),
    ("clararey", "Clara del Rey · Museo ABC", "Clara del Rey", "Calle de Amaniel, 29", "Conde Duque", (-3.709538, 40.427413), ["Museo ABC", "Centro Cultural Clara del Rey"], "https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos", "municipal", False),
    ("espinos", "Biblioteca Musical Víctor Espinós", "Víctor Espinós", "Calle del Conde Duque, 9", "Conde Duque", (-3.710612, 40.427378), ["Biblioteca Musical", "Conde Duque"], "https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos", "municipal", False),
    ("arganzuela", "CDI Arganzuela Ángel del Río", "CDI Arganzuela", "Calle de Canarias, 17", "Palos de Moguer", (-3.695488, 40.402205), ["Centro Dotacional Integrado Arganzuela", "Ángel del Río"], "https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos", "municipal", False),
    ("buenavista", "Centro Cultural Buenavista", "Buenavista", "Avenida de los Toreros, 5", "Guindalera", (-3.670905, 40.432000), ["CC Buenavista"], "https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos", "municipal", False),
    ("pardobazan", "Centro Cultural Emilia Pardo Bazán", "Emilia Pardo Bazán", "Calle de Goya, 1", "Recoletos", (-3.689602, 40.425858), ["CC Emilia Pardo Bazán"], "https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos", "municipal", False),
]
ENLACES = {"sol": [["Cómo es la sala", "https://salaelsol.com/la-sala/"]], "siroco": [["Cómo es la sala", "https://siroco.es/la-sala/"]],
           "riviera": [["Galería oficial", "https://salariviera.com/galeria/"]],
           "arena": [["Vista oficial por butaca", "https://www.movistararena.es/recinto/vista-virtual-3d/"]]}


def llano(t):
    """Nombre de calle comparable: «Calle de Brescia» y «Calle Brescia» son la misma."""
    t = "".join(x for x in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(x) != "Mn")
    return " ".join(w for w in t.split() if w not in ("de", "del", "la", "las", "los"))


def fachada(p, muros, calles, propia=None):
    """Punto sobre el muro que mira a la calle más cercana, y rumbo hacia fuera (grados desde el norte)."""
    pt = shapely.Point(p)
    cerca = muros[shapely.STRtree(muros).query(pt, predicate="dwithin", distance=45)]
    if not len(cerca):
        return p, 0.0
    ed = cerca[np.argmin(shapely.distance(cerca, pt))]
    # La puerta mira a la calle de su dirección, no a la que quede más cerca.
    suya = propia is not None and len(propia) and shapely.distance(propia, pt).min() < 30
    calles = propia if suya else calles
    via = calles[np.argmin(shapely.distance(calles, pt))]
    mejor = None
    for anillo in [ed.exterior]:
        c = shapely.get_coordinates(anillo)
        for a, b in zip(c[:-1], c[1:]):
            l = np.hypot(*(b - a))
            if l < 2:
                continue
            t = np.clip(np.dot(np.array(p) - a, b - a) / l ** 2, min(.5, 1.6 / l), max(.5, 1 - 1.6 / l))
            q = a + (b - a) * t
            n = np.array([b[1] - a[1], a[0] - b[0]]) / l
            if ed.contains(shapely.Point(q + n * .5)):
                n = -n
            puesto = np.hypot(*(q - p)) + 1.6 * shapely.distance(via, shapely.Point(q + n * 2))
            if ed.contains(shapely.Point(q + n * 1.5)):
                puesto += 50
            if suya:
                hacia = shapely.get_coordinates(shapely.shortest_line(shapely.Point(q), via))
                v = hacia[-1] - hacia[0]
                puesto += 30 * max(0, .6 - float(v @ n) / max(np.hypot(*v), .1))
            if mejor is None or puesto < mejor[0]:
                mejor = (puesto, q, n)
    _, q, n = mejor
    return q, math.degrees(math.atan2(n[0], n[1])) % 360


def main():
    rel = Relieve()
    ed = geometrias(leer("edificios"))
    ed = shapely.get_parts(ed)
    c = leer("calles")
    cl = np.array([v or "" for v in c["class"].to_pylist()])
    via = geometrias(c.take(np.flatnonzero(np.isin(cl, ["residential", "tertiary", "secondary", "primary", "pedestrian", "living_street", "unclassified"]))))
    nombres = np.array([llano(v or "") for v in principal(c)])
    todas = geometrias(c)
    inf = leer("infra")
    k = np.flatnonzero(np.array([v == "subway_station" for v in inf["class"].to_pylist()]))
    est = inf.take(k)
    ge, ne = shapely.get_coordinates(shapely.centroid(geometrias(est))), principal(est)
    extra = RAIZ / "tools" / "datos" / "salas_verificadas.json"
    revisado = json.loads(extra.read_text("utf-8")) if extra.exists() else {}
    sale = []
    for i, nombre, corto, dire, barrio, geo, alias, agenda, tipo, interior in S:
        r = revisado.get(i, {})
        geo = r.get("geo") or geo
        s = {"id": i, "nombre": nombre, "corto": corto, "direccion": r.get("direccion", dire), "barrio": r.get("barrio", barrio), "alias": alias,
             "agenda": agenda, "tipo": tipo, "interior": interior, "enlaces": ENLACES.get(i, []), "xy": None, "estaciones": [],
             "verificado": r.get("verificado")}
        if geo:
            p = np.array([float(v) for v in a_local(*geo)])
            q, rumbo = fachada(p, ed, via, todas[nombres == llano(s["direccion"].split(",")[0])])
            d = np.hypot(*(ge - q).T)
            s.update(geo=[round(geo[0], 6), round(geo[1], 6)], xy=[round(float(q[0]), 1), round(float(q[1]), 1)], z=round(float(rel.en(*q)), 1),
                     rumbo=round(rumbo, 1), estaciones=list(dict.fromkeys(ne[j] for j in np.argsort(d)[:5] if d[j] < 900 and ne[j]))[:3])
            print(f"{i:11} {s['xy']} rumbo {rumbo:5.0f}° desplazada {np.hypot(*(q-p)):4.1f} m  {s['estaciones']}")
        else:
            print(f"{i:11} pendiente de ubicar")
        sale.append(s)
    (RAIZ / "web" / "datos" / "salas.json").write_text(json.dumps({"salas": sale}, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
