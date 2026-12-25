"""Extractores genéricos: datos estructurados, API de calendarios y iCalendar."""
from __future__ import annotations

import json
import re
from datetime import date

from . import texto as T


def evento(titulo, fecha: date, **k) -> dict:
    """Forma común. Las horas son minutos civiles; «origen» dice qué significan."""
    e = {"titulo": T.limpiar(titulo), "fecha": fecha.isoformat(), "puertas": None, "inicio": None, "fin": None, "precio": None,
         "genero": None, "estado": "programado", "disponibilidad": None, "url": None, "venta": None, "imagen": None,
         "artistas": [], "incertidumbre": []}
    e.update({a: b for a, b in k.items() if b is not None})
    return e


def _recorrer(o):
    if isinstance(o, list):
        for x in o:
            yield from _recorrer(x)
    elif isinstance(o, dict):
        yield o
        for k in ("@graph", "itemListElement", "item", "event", "events", "subEvent", "mainEntity"):
            if k in o:
                yield from _recorrer(o[k])


def bloques_jsonld(html: str):
    for m in re.finditer(r"<script[^>]+application/ld\+json[^>]*>(.*?)</script>", html, re.S | re.I):
        crudo = m[1].strip().removeprefix("<!--").removesuffix("-->").strip()
        for intento in (crudo, re.sub(r"[\x00-\x1f]+", " ", crudo)):
            try:
                yield json.loads(intento)
                break
            except json.JSONDecodeError:
                continue


def jsonld(html: str) -> list[dict]:
    sale, vistos = [], set()
    for bloque in bloques_jsonld(html):
        for o in _recorrer(bloque):
            tipo = o.get("@type")
            tipos = tipo if isinstance(tipo, list) else [tipo]
            if not any(isinstance(t, str) and t.endswith("Event") for t in tipos):
                continue
            ini = T.leer_iso(o.get("startDate"))
            if not ini or not o.get("name"):
                continue
            fin, puertas = T.leer_iso(o.get("endDate")), T.leer_iso(o.get("doorTime"))
            ofertas = o.get("offers") or []
            ofertas = ofertas if isinstance(ofertas, list) else [ofertas]
            of = next((x for x in ofertas if isinstance(x, dict)), {})
            precio = of.get("price") or of.get("lowPrice")
            moneda = of.get("priceCurrency", "EUR")
            e = evento(o["name"], ini[0],
                       inicio={"min": ini[1], "tipo": "calendario"} if ini[1] is not None else None,
                       fin={"min": fin[1], "tipo": "calendario", "fecha": fin[0].isoformat()} if fin and fin[1] is not None else None,
                       puertas={"min": puertas[1]} if puertas and puertas[1] is not None else None,
                       precio=(f"{precio} €" if str(precio) not in ("0", "0.0", "0.00") else "Gratis") if precio not in (None, "") and moneda == "EUR" else None,
                       url=o.get("url") if isinstance(o.get("url"), str) else None,
                       venta=of.get("url") if isinstance(of.get("url"), str) else None)
            est = str(o.get("eventStatus", ""))
            e["estado"] = "cancelado" if "Cancelled" in est else "aplazado" if "Postponed" in est else T.suspendido(o["name"]) or "programado"
            if "SoldOut" in str(of.get("availability", "")) or T.agotado(o["name"]):
                e["disponibilidad"] = "agotado"
            quien = o.get("performer") or []
            e["artistas"] = [T.limpiar(p["name"]) for p in (quien if isinstance(quien, list) else [quien]) if isinstance(p, dict) and p.get("name")]
            img = o.get("image")
            img = img[0] if isinstance(img, list) and img else img
            e["imagen"] = img.get("url") if isinstance(img, dict) else img if isinstance(img, str) else None
            e["genero"] = T.leer_genero(o["name"], str(o.get("description", ""))[:600], str(o.get("genre", "")))
            e["_texto"] = T.limpiar(str(o.get("description", "")))[:4000]
            c = (e["titulo"], e["fecha"], ini[1])
            if c not in vistos:
                vistos.add(c)
                sale.append(e)
    return sale


def tribe(datos: dict) -> list[dict]:
    """The Events Calendar (WordPress): /wp-json/tribe/events/v1/events"""
    sale = []
    for o in datos.get("events", []):
        ini, fin = T.leer_iso(o.get("start_date")), T.leer_iso(o.get("end_date"))
        if not ini or not o.get("title"):
            continue
        todo_el_dia = bool(o.get("all_day"))
        nombres = " ".join(c.get("name", "") for c in (o.get("categories") or []) + (o.get("tags") or []))
        e = evento(o["title"], ini[0], url=o.get("url"), venta=o.get("website") or None,
                   inicio=None if todo_el_dia else {"min": ini[1], "tipo": "calendario"},
                   fin=None if todo_el_dia or not fin else {"min": fin[1], "tipo": "calendario", "fecha": fin[0].isoformat()},
                   precio=T.limpiar(o.get("cost")) or None)
        cuerpo = T.limpiar(o.get("description"))
        e["genero"] = T.leer_genero(nombres, e["titulo"], cuerpo[:600])
        e["_texto"] = cuerpo[:4000]
        img = o.get("image") or {}
        e["imagen"] = img.get("url") if isinstance(img, dict) else None
        e["estado"] = T.suspendido(e["titulo"]) or "programado"
        if T.agotado(e["titulo"]):
            e["disponibilidad"] = "agotado"
        sale.append(e)
    return sale


def ics(crudo: str) -> list[dict]:
    lineas = re.sub(r"\r?\n[ \t]", "", crudo).splitlines()
    sale, d = [], None
    for l in lineas:
        if l == "BEGIN:VEVENT":
            d = {}
        elif l == "END:VEVENT" and d is not None:
            f = lambda v: re.sub(r"^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$",
                                 lambda m: f"{m[1]}-{m[2]}-{m[3]}" + (f"T{m[4]}:{m[5]}:{m[6]}{m[7]}" if m[4] else ""), v or "")
            ini, fin = T.leer_iso(f(d.get("DTSTART"))), T.leer_iso(f(d.get("DTEND")))
            if ini and d.get("SUMMARY"):
                quitar = lambda v: re.sub(r"\\([,;nN\\])", lambda m: " " if m[1] in "nN" else m[1], v or "")
                e = evento(quitar(d["SUMMARY"]), ini[0], url=d.get("URL"),
                           inicio={"min": ini[1], "tipo": "calendario"} if ini[1] is not None else None,
                           fin={"min": fin[1], "tipo": "calendario", "fecha": fin[0].isoformat()} if fin and fin[1] is not None else None)
                e["_texto"] = T.limpiar(quitar(d.get("DESCRIPTION")))[:4000]
                e["genero"] = T.leer_genero(e["titulo"], e["_texto"][:600])
                e["estado"] = "cancelado" if d.get("STATUS") == "CANCELLED" else T.suspendido(e["titulo"]) or "programado"
                sale.append(e)
            d = None
        elif d is not None and ":" in l:
            k, v = l.split(":", 1)
            d.setdefault(k.split(";")[0], v)
    return sale


def completar_con_texto(e: dict, cuerpo: str) -> dict:
    """Lee de la ficha las horas rotuladas. Lo escrito con su nombre vale más que un calendario."""
    h = T.leer_horas(cuerpo)
    if "puertas" in h and not e["puertas"]:
        e["puertas"] = {"min": h["puertas"]}
        # Muchos calendarios guardan la apertura como hora del evento.
        if e["inicio"] and e["inicio"]["min"] == h["puertas"] and "inicio" not in h:
            e["inicio"] = None
            e["incertidumbre"].append("La agenda solo publica la apertura de puertas.")
    if "inicio" in h:
        e["inicio"] = {"min": h["inicio"], "tipo": "publicada"}
    if "fin" in h and (not e["fin"] or e["fin"]["tipo"] != "publicado"):
        e["fin"] = {"min": h["fin"], "tipo": "publicado"}
    if not e["precio"]:
        e["precio"] = T.leer_precio(cuerpo)
    return e
