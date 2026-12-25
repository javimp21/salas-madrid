"""Red de Metro para la web: bocas a pie, cierres, últimos pasos y tramos.

Sin datos oficiales vigentes publica solo estaciones, trazado y paseo. Nunca rellena una hora que no consta.
"""
from __future__ import annotations

import json
import math
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin

from agenda import arbol, texto as T
from agenda.red import Fallo, pedir, pedir_json
from calles import Calles, simplificar

AQUI = Path(__file__).resolve().parent
SALAS = AQUI.parent / "web" / "datos" / "salas.json"
CERCA, MAXIMO = 1700.0, 6


def ahora():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def respaldo() -> dict:
    """OpenStreetMap: la estación es un punto, no una boca, y no hay horarios."""
    m = json.loads((AQUI / "datos" / "metro_osm.json").read_text("utf-8"))
    calles, est = Calles.cargar(), m["estaciones"]
    salas = {}
    for s in json.loads(SALAS.read_text("utf-8"))["salas"]:
        if not s["xy"]:
            continue
        r = calles.rutas(s["xy"], {i: (e["x"], e["y"]) for i, e in est.items() if abs(e["x"] - s["xy"][0]) + abs(e["y"] - s["xy"][1]) < 3000}, CERCA)
        orden = sorted(r.items(), key=lambda q: q[1]["metros"])[:MAXIMO]
        salas[s["id"]] = {"bocas": [{"id": i, "estacion": i, "estacionNombre": est[i]["nombre"], "nombre": "estación", "aprox": True, "geo": est[i]["geo"], "metros": v["metros"], "cierre": None,
                                     "camino": v["camino"], "trenes": [{"linea": l, "destino": None, "paso": None, "motivo": "no hay horario oficial cargado"} for l in est[i]["lineas"]]} for i, v in orden]}
    v = m["version"][:10]
    return {"fuente": m["fuente"], "nota": "Estaciones y trazado de OpenStreetMap. Faltan las bocas y los horarios oficiales, así que no se calcula ninguna hora de vuelta.", "oficial": False,
            "consultada": ahora(), "versiones": [{"capa": "OpenStreetMap", "fecha": v}], "lineas": m["lineas"],
            "estaciones": {i: {k: e[k] for k in ("nombre", "x", "y", "lineas")} for i, e in est.items()}, "tramos": [{**t, "hasta": None} for t in m["tramos"]], "salas": salas, "avisos": []}


CRTM = "https://services5.arcgis.com/UxADft6QPcvFyDU1/arcgis/rest/services/M4_Red/FeatureServer"
AVISOS = "https://www.crtm.es/comunicacion/actualidad-del-servicio/avisos/avisos-metro/"
HORARIOS = "https://www.crtm.es/tu-transporte-publico/metro/horarios/"
E0, N0 = 440300, 4474260
NOMBRES = {"aeropuertot1t2t3": "Aeropuerto T1-T2-T3", "aeropuertot4": "Aeropuerto T4"}


def geo(x, y):
    """Metros locales (EPSG:25830) → [lon, lat] para el enlace de la ruta a pie."""
    a, e2 = 6378137.0, 0.00669438002290
    e1, ep = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2)), e2 / (1 - e2)
    x, m = x + E0 - 500000, (y + N0) / 0.9996
    mu = m / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    f = mu + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu) + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu) + 151 * e1**3 / 96 * math.sin(6 * mu)
    s, c, t = math.sin(f), math.cos(f), math.tan(f) ** 2
    n, r = a / math.sqrt(1 - e2 * s * s), a * (1 - e2) / (1 - e2 * s * s) ** 1.5
    q, d = ep * c * c, x / (n * 0.9996)
    lat = f - n * math.tan(f) / r * (d * d / 2 - (5 + 3 * t + 10 * q - 4 * q * q - 9 * ep) * d**4 / 24)
    lon = (d - (1 + 2 * t + q) * d**3 / 6) / c
    return [round(math.degrees(lon) - 3, 6), round(math.degrees(lat), 6)]


def titular(t):
    """«PUERTA DEL ANGEL» → «Puerta del Angel»: solo para estaciones que no están en la lista con tildes."""
    return re.sub(r"\b(De|Del|La|Las|Los|El|Y)\b(?!^)", lambda m: m[0].lower() if m.start() else m[0], T.limpiar(t).title())


def clave(t):
    return re.sub(r"[^a-z0-9]", "", T.llano(t))


def minuto(h):
    """«01:30» de la noche de servicio → 1530."""
    a, b = map(int, h.split(":"))
    return a * 60 + b + (1440 if a < 6 else 0)


def capa(nombre: str, geometria=False) -> tuple[list, str]:
    """Descubre la capa por su nombre y la lee entera, por páginas."""
    indice = pedir_json(f"{CRTM}?f=json", frescura_h=20, robots=False)
    n = next((c["id"] for c in indice.get("layers", []) + indice.get("tables", []) if c["name"] == nombre), None)
    if n is None:
        raise Fallo(f"el CRTM ya no publica la capa {nombre}")
    filas = []
    while True:
        d = pedir_json(f"{CRTM}/{n}/query?where=1%3D1&outFields=*&outSR=25830&returnGeometry={str(geometria).lower()}&orderByFields=OBJECTID&resultOffset={len(filas)}&resultRecordCount=1000&f=json", frescura_h=20, robots=False)
        if d.get("error"):
            raise Fallo("el CRTM no ha respondido a la consulta")
        filas += d["features"]
        if not d.get("exceededTransferLimit"):
            break
    f = max(str(x["attributes"].get("FECHAACTUAL") or "") for x in filas)
    return filas, f"{f[:4]}-{f[4:6]}-{f[6:8]}"


def festivos(anio: int) -> set[str]:
    """Festivos de Madrid que se repiten cada año, más Viernes Santo. Solo sirven para ser prudentes."""
    a, b, c = anio % 19, anio // 100, anio % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    l = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    m = (a + 11 * h + 22 * l) // 451
    pascua = date(anio, (h + l - 7 * m + 114) // 31, (h + l - 7 * m + 114) % 31 + 1)
    return {f"{anio}-{x}" for x in ("01-01", "01-06", "05-01", "05-02", "05-15", "08-15", "10-12", "11-01", "11-09", "12-06", "12-08", "12-25")} | {(pascua - timedelta(2)).isoformat()}


def leer_avisos(ids) -> tuple[list, bool, list]:
    """Cortes interpretados a mano y, aparte, los avisos nuevos del CRTM que nadie ha revisado todavía."""
    a = json.loads((AQUI / "datos" / "metro_avisos.json").read_text("utf-8"))
    sale, hoy = [], date.today()
    for x in a["avisos"]:
        if x["hasta"] < (hoy - timedelta(1)).isoformat():
            continue
        y = {k: x[k] for k in ("id", "texto", "url", "desde", "hasta", "lineas", "corte", "incierto") if k in x}
        y["consultado"] = a["consultado"]
        if "entre" in x:
            y["estaciones"], y["entre"] = [ids[clave(n)] for n in x["entre"][1:-1]], [ids[clave(n)] for n in x["entre"]]
        if "en" in x:
            y["estaciones"] = [ids[clave(n)] for n in x["en"]]
        sale.append(y)
    nuevos, igual = [], True
    try:
        igual = a["horario"] in pedir(HORARIOS, frescura_h=20)
        conocidos = {x["url"].rstrip("/").rsplit("/", 1)[-1] for x in a["avisos"]}
        for n in arbol.leer(pedir(AVISOS, frescura_h=6)).buscar("a"):
            u = urljoin(AVISOS, n.at.get("href", "").strip()).split("?")[0]
            if "#" not in u and "/avisos-metro/" in u and u.rstrip("/") != AVISOS.rstrip("/") and "sharer" not in u and u.rstrip("/").rsplit("/", 1)[-1] not in conocidos and len(n.texto) > 8:
                nuevos.append({"texto": n.texto[:140], "url": u})
    except Fallo:
        igual = None
    return sale, igual, list({x["url"]: x for x in nuevos}.values())


def oficial() -> dict:
    """CRTM: bocas con su cierre, itinerarios y el último tren publicado para cada estación, sentido y día."""
    osm = json.loads((AQUI / "datos" / "metro_osm.json").read_text("utf-8"))
    accesos, f1 = capa("M4_Accesos")
    tramos, f2 = capa("M4_Tramos", True)
    paradas, _ = capa("M4_ParadasPorItinerario")
    tabla = json.loads((AQUI / "datos" / "metro_horarios.json").read_text("utf-8"))
    cod, est, orden = {}, {}, {}
    for x in (p["attributes"] for p in paradas):
        k = clave(x["DENOMINACION"])
        cod[x["CODIGOESTACION"]] = k
        li = re.sub(r"[ab]$|[AB]$|-\d$", "", x["NUMEROLINEAUSUARIO"])
        e = est.setdefault(k, {"nombre": (osm["estaciones"].get(k) or {}).get("nombre") or NOMBRES.get(k) or titular(x["DENOMINACION"]), "lineas": []})
        if li not in e["lineas"]:
            e["lineas"].append(li)
        orden.setdefault((x["NUMEROLINEAUSUARIO"], x["SENTIDO"]), []).append((x["NUMEROORDEN"], x["CODIGOESTACION"]))
    ids = {k: k for k in est}
    # Último tren por estación: {clave: [{linea, destino, pasos:{LJ,V,S,DF}, hasta?}]}
    ultimo, llega = {}, {}
    for s in tabla["sentidos"]:
        circ = s["linea"] in ("6", "12")
        filas = list(s["dias"]["LJ"])
        for i, c in enumerate(filas):
            k = cod.get(c)
            if not k:
                continue
            for d, t in s["dias"].items():
                llega[(s["linea"], k, d)] = max(llega.get((s["linea"], k, d), 0), minuto(t[c][0]) if c in t else 0)
            if not circ and i == len(filas) - 1:
                continue
            sig = est[cod[filas[(i + 1) % len(filas)]]]["nombre"]
            p = {d: minuto(t[c][-1]) for d, t in s["dias"].items() if c in t}
            u = {"linea": s["linea"], "destino": f"Circular, hacia {sig}" if circ else s["destino"], "pasos": p, "tipo": "oficial"}
            if circ:
                u["parcial"] = {d: minuto(t[c][0]) for d, t in s["dias"].items() if c in t}
            if s.get("hasta"):
                u["hasta"] = s["hasta"]
            ultimo.setdefault(k, []).append(u)
    bocas = {}
    for x in (a["attributes"] for a in accesos):
        k = cod.get(x["CODIGOESTACION"])
        if not k or x.get("FECHAFIN") or not x.get("X"):
            continue
        via = " ".join(str(x[c]).strip() for c in ("TIPOVIA", "PARTICULA", "NOMBREVIA") if x.get(c)).replace("de el", "del")
        bocas[x["IDACCESO"]] = {"estacion": k, "nombre": T.limpiar(x["DENOMINACION"]), "calle": f"{via}{', ' + str(x['NUMEROPORTAL']) if x.get('NUMEROPORTAL') else ''}",
                                "xy": (x["X"] - E0, x["Y"] - N0), "cierre": minuto(x["HORACIERRE"]) if re.fullmatch(r"\d\d:\d\d", str(x.get("HORACIERRE"))) else None}
    for k, e in est.items():
        q = [b["xy"] for b in bocas.values() if b["estacion"] == k]
        if q:
            e["x"], e["y"] = round(sum(a for a, _ in q) / len(q), 1), round(sum(b for _, b in q) / len(q), 1)
    calles, salas = Calles.cargar(), {}
    for s in json.loads(SALAS.read_text("utf-8"))["salas"]:
        if not s["xy"]:
            continue
        r = calles.rutas(s["xy"], {i: b["xy"] for i, b in bocas.items() if abs(b["xy"][0] - s["xy"][0]) + abs(b["xy"][1] - s["xy"][1]) < 3000}, CERCA)
        mejor = {}
        for i, v in sorted(r.items(), key=lambda q: q[1]["metros"]):
            mejor.setdefault(bocas[i]["estacion"], (i, v))
        salas[s["id"]] = {"bocas": [{"id": i, "estacion": k, "estacionNombre": est[k]["nombre"], "nombre": bocas[i]["nombre"], "calle": bocas[i]["calle"], "geo": geo(*bocas[i]["xy"]), "metros": v["metros"],
                                     "cierre": bocas[i]["cierre"], "camino": v["camino"], "trenes": ultimo.get(k, [])} for k, (i, v) in list(mejor.items())[:MAXIMO]]}
    lineas, vistos = {**osm["lineas"], "12": {"color": "#b7a23c", "texto": "#14110f", "nombre": "Línea 12"}}, {}
    previo = {}
    for (lin, sen), l in orden.items():
        l.sort()
        for (_, a), (n, b) in zip(l, l[1:]):
            previo[(lin, sen, n)] = cod[a]
    for t in tramos:
        x, g = t["attributes"], t.get("geometry")
        a = previo.get((x["NUMEROLINEAUSUARIO"], x["SENTIDO"], x["NUMEROORDEN"]))
        b, li = cod.get(x["CODIGOESTACION"]), re.sub(r"[ab]$|[AB]$|-\d$", "", x["NUMEROLINEAUSUARIO"])
        if not g or not a or not b:
            continue
        i = f"{li}:{min(a, b)}:{max(a, b)}"
        if i in vistos:
            continue
        pts = simplificar([(p[0] - E0, p[1] - N0) for p in g["paths"][0]], 4)
        h = {d: max(llega.get((li, a, d), 0), llega.get((li, b, d), 0)) for d in ("LJ", "V", "S", "DF")}
        vistos[i] = {"id": i, "linea": li, "a": a, "b": b, "puntos": [[round(p, 1), round(q, 1)] for p, q in pts], "hasta": {d: v or None for d, v in h.items()}}
    avisos, igual, nuevos = leer_avisos(ids)
    hoy = date.today()
    # El horario se da por vigente solo si la web oficial sigue enlazando la misma edición.
    edicion = hoy.isoformat() if igual else tabla["consultado"] if igual is None else "2000-01-01"
    return {"fuente": "Consorcio Regional de Transportes de Madrid (CRTM)", "nota": "Cierre de cada boca y último tren según el horario oficial. No es tiempo real. La última correspondencia solo se garantiza hasta la 1:30.",
            "oficial": True, "consultada": ahora(), "versiones": [{"capa": "Bocas y paradas", "fecha": min(f1, f2)}, {"capa": "Horario de trenes 26-27.A", "fecha": edicion}],
            "horario": HORARIOS, "festivos": sorted(festivos(hoy.year) | festivos(hoy.year + 1)), "lineas": lineas, "estaciones": {k: e for k, e in est.items() if "x" in e},
            "tramos": list(vistos.values()), "salas": salas, "avisos": avisos, "sinRevisar": nuevos}


def construir() -> dict:
    try:
        return oficial()
    except Fallo as e:
        previo = AQUI.parent / "web" / "datos" / "metro.json"
        d = json.loads(previo.read_text("utf-8")) if previo.exists() else None
        if d and d.get("oficial"):
            return {**d, "fallo": str(e)}      # conserva la última lectura, sin renovar su sello
        return {**respaldo(), "fallo": str(e)}


if __name__ == "__main__":
    d = construir()
    (AQUI.parent / "web" / "datos" / "metro.json").write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(d["fuente"], len(d["estaciones"]), "estaciones", len(d["salas"]), "salas")
