"""Deduplicado, contradicciones y conservación de la última lectura válida."""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone

from . import texto as T

VACIAS = set("concierto conciertos en de la el los las y a con gira tour presentacion presenta sala madrid live directo show the banda band".split())


def _palabras(s):
    return {p for p in re.findall(r"[a-z0-9ñ]+", T.llano(s)) if p not in VACIAS} or set(T.llano(s).split())


def parecidos(a: str, b: str) -> bool:
    x, y = _palabras(a), _palabras(b)
    if not x or not y:
        return False
    return len(x & y) / min(len(x), len(y)) >= .75 or len(x & y) / len(x | y) >= .55


def _noche(fecha: str, m: int | None):
    """Minuto civil a noche de servicio 06:00–05:59."""
    if m is None:
        return None
    return m + 1440 if m < 360 else m


def normalizar(e: dict, sala: str, fuente: dict, leido: str) -> dict:
    """Del dato crudo de una fuente a la forma que usa la web."""
    f = date.fromisoformat(e["fecha"])
    ini, pue, fin = e.get("inicio"), e.get("puertas"), e.get("fin")
    guia = (ini or pue or {}).get("min")
    if guia is not None and guia < 360:
        f -= timedelta(days=1)
    c = {"sala": sala, "titulo": e["titulo"], "artistas": e.get("artistas") or [], "noche": f.isoformat(), "fecha": e["fecha"],
         "zona": "Europe/Madrid", "puertas": None, "inicio": None, "fin": None, "precio": e.get("precio"), "genero": e.get("genero"),
         "estado": e.get("estado", "programado"), "disponibilidad": e.get("disponibilidad"),
         "enlaces": {k: v for k, v in (("ficha", e.get("url")), ("venta", e.get("venta"))) if v and v.startswith("https://")},
         "imagen": e.get("imagen"), "fuentes": [{"id": fuente["id"], "nombre": fuente["nombre"], "url": e.get("url") or fuente["url"], "leido": leido}],
         "comprobado": leido, "conflictos": [], "incertidumbre": list(e.get("incertidumbre") or [])}
    if pue:
        c["puertas"] = {"min": _noche(e["fecha"], pue["min"]), "origen": fuente["id"]}
    if ini:
        c["inicio"] = {"min": _noche(e["fecha"], ini["min"]), "tipo": ini.get("tipo", "publicada"), "origen": fuente["id"]}
    if fin and fin.get("min") is not None:
        m = _noche(e["fecha"], fin["min"])
        administrativa = fin["min"] % 1440 >= 1438 or (fin["tipo"] == "calendario" and guia is not None and m <= _noche(e["fecha"], guia))
        larga = fin["tipo"] == "calendario" and guia is not None and m - _noche(e["fecha"], guia) > 6 * 60
        if not (administrativa and fin["tipo"] != "publicado") and not larga:
            c["fin"] = {"min": m, "tipo": fin["tipo"], "origen": fuente["id"]}
    if not c["inicio"] and not c["incertidumbre"]:
        c["incertidumbre"].append("La fuente no publica la hora de inicio.")
    return c


def _misma_sesion(a, b):
    x, y = a["inicio"] or a["puertas"], b["inicio"] or b["puertas"]
    if not x or not y:
        return True
    return abs(x["min"] - y["min"]) <= 75


def unir(a: dict, b: dict) -> dict:
    """«a» tiene prioridad. Las procedencias se suman y las contradicciones se anotan."""
    for f in b["fuentes"]:
        if not any(g["id"] == f["id"] and g["url"] == f["url"] for g in a["fuentes"]):
            a["fuentes"].append(f)
    for k, nombre in (("inicio", "inicio"), ("puertas", "puertas"), ("fin", "final")):
        x, y = a[k], b[k]
        if not x and y:
            a[k] = y
        elif x and y and x["min"] != y["min"]:
            if k == "inicio" and x.get("tipo") == "calendario" and y.get("tipo") == "publicada":
                a[k] = y
            else:
                a["conflictos"].append({"campo": nombre, "valores": [[x["min"], x.get("origen")], [y["min"], y.get("origen")]]})
    for k in ("precio", "genero", "disponibilidad", "imagen"):
        a[k] = a[k] or b[k]
    a["enlaces"] = {**b["enlaces"], **a["enlaces"]}
    a["artistas"] = a["artistas"] or b["artistas"]
    if a["estado"] != b["estado"]:
        a["conflictos"].append({"campo": "estado", "valores": [[a["estado"], a["fuentes"][0]["id"]], [b["estado"], b["fuentes"][0]["id"]]]})
        if b["estado"] != "programado":
            a["estado"] = b["estado"]
    a["comprobado"] = max(a["comprobado"], b["comprobado"])
    if a["inicio"]:
        a["incertidumbre"] = [i for i in a["incertidumbre"] if "inicio" not in i and "puertas" not in i]
    return a


def deduplicar(lista: list[dict]) -> list[dict]:
    """Por sala, noche, cartel y sesión. Dos pases a horas distintas se conservan."""
    grupos: dict[tuple, list[dict]] = {}
    for c in lista:
        g = grupos.setdefault((c["sala"], c["noche"]), [])
        previo = next((x for x in g if parecidos(x["titulo"], c["titulo"]) and _misma_sesion(x, c)), None)
        if previo:
            unir(previo, c)
        else:
            g.append(c)
    sale = [c for g in grupos.values() for c in g]
    usados: dict[str, int] = {}
    for c in sorted(sale, key=lambda c: (c["noche"], c["sala"], (c["inicio"] or c["puertas"] or {"min": 9999})["min"], c["titulo"])):
        base = f"{c['sala']}-{c['noche'].replace('-', '')}-{T.ficha(c['titulo']) or 'concierto'}"
        usados[base] = usados.get(base, 0) + 1
        h = (c["inicio"] or c["puertas"] or {"min": None})["min"]
        c["id"] = base if usados[base] == 1 else f"{base}-{h // 60 % 24:02d}{h % 60:02d}" if h is not None else f"{base}-{usados[base]}"
    return sorted(sale, key=lambda c: (c["noche"], (c["inicio"] or c["puertas"] or {"min": 9999})["min"], c["sala"]))


def recortar(lista, hoy: date, dias=90, tope: dict[str, int] | None = None):
    """Horizonte de 90 días y, en agendas privadas, las diez próximas noches con fecha."""
    lim = (hoy + timedelta(days=dias)).isoformat()
    ayer = (hoy - timedelta(days=1)).isoformat()
    sale, noches = [], {}
    for c in sorted(lista, key=lambda c: c["noche"]):
        if not ayer <= c["noche"] <= lim:
            continue
        n = noches.setdefault(c["sala"], [])
        if c["noche"] not in n:
            if tope and len([x for x in n if x >= hoy.isoformat()]) >= tope.get(c["sala"], 10_000):
                continue
            n.append(c["noche"])
        sale.append(c)
    return sale


def conservar(previos: list[dict], fuente: str, hoy: date) -> list[dict]:
    """Una fuente caída mantiene su última lectura, con su sello antiguo y marcada para revisar."""
    ayer = (hoy - timedelta(days=1)).isoformat()
    return [{**c, "revisar": True} for c in previos if c["noche"] >= ayer and any(f["id"] == fuente for f in c["fuentes"])]


def sospechosa(nuevos: int, previos: int) -> bool:
    """Un cambio de HTML no debe vaciar la agenda."""
    return previos >= 4 and nuevos < previos * .34


def ahora_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
