"""Una fuente por agenda oficial. Cada web tiene su lector, porque ninguna publica lo mismo de la misma forma."""
from __future__ import annotations

import re
from datetime import date, timedelta
from urllib.parse import quote, urljoin, urlsplit

from . import arbol, extractores as X, texto as T
from .red import Fallo, pedir, pedir_json

FECHAS = 10          # próximas noches por agenda privada


def f(id_, nombre, sala, url, **k):
    return {"id": id_, "nombre": nombre, "salas": [sala] if isinstance(sala, str) else sala, "url": url, **k}


FUENTES = [
    f("sol", "Sala El Sol", "sol", "https://salaelsol.com/agenda/"),
    f("clamores", "Sala Clamores", "clamores", "https://salaclamores.es/livemusic"),
    f("palma", "Café La Palma", "palma", "https://cafelapalma.com/agenda-de-conciertos/"),
    f("libertad", "Libertad 8", "libertad", "https://libertad8cafe.es/eventos/"),
    f("funhouse", "Fun House", "funhouse", "https://www.funhousemusicbar.com/"),
    f("honky", "Honky Tonk", "honky", "https://clubhonky.com/programacion/"),
    f("siroco", "Siroco", "siroco", "https://siroco.es/agenda/"),
    f("moby", "Moby Dick Club", "moby", "https://mobydickclub.com/programacion.php"),
    f("riviera", "La Riviera", "riviera", "https://salariviera.com/conciertos/"),
    f("arena", "Movistar Arena", "arena", "https://www.movistararena.es/programacion/"),
    f("tempo", "Tempo Club", "tempo", "https://tempoclub.es/conciertos/"),
    f("wurlitzer", "Wurlitzer Ballroom", "wurlitzer", "https://wurlitzerballroom.com/agenda"),
    f("barracudas", "Barracudas Rock Bar", "barracudas", "https://barracudasrockbar.com/conciertos/"),
    f("cadavra", "Cadavra Club", "cadavra", "https://cadavraclub.com/"),
    f("municipal", "Agenda municipal · datos.madrid.es", ["clararey", "espinos", "arganzuela", "buenavista", "pardobazan"],
      "https://datos.madrid.es/dataset/300107-0-agenda-actividades-eventos", tipo="municipal"),
]

# ------------------------------------------------------------------ agenda municipal
MUNICIPAL = "https://datos.madrid.es/egob/catalogo/300107-0-agenda-actividades-eventos.json"
LUGARES = [("clararey", r"clara del rey|museo abc"), ("espinos", r"victor espinos"), ("arganzuela", r"angel del rio|dotacional integrado arganzuela|cdi arganzuela"),
           ("buenavista", r"centro cultural buenavista"), ("pardobazan", r"centro cultural emilia pardo bazan")]
SI = r"concierto|recital|en concierto|musica en directo|jazz|flamenco|orquesta|cuarteto|quinteto|trio\b|coro\b|coral\b|zarzuela|lirica|piano|guitarra"
NO = r"\b(taller|curso|conferencia|charla|visita|exposicion|cuentacuentos|cine|proyeccion|club de lectura|encuentro con|presentacion del libro|escape|ludoteca|danza|teatro|baile social|audicion comentada|clase)"
DIAS = {"MO": 0, "TU": 1, "WE": 2, "TH": 3, "FR": 4, "SA": 5, "SU": 6}


def municipal(fuente, hoy: date) -> list[tuple[str, dict]]:
    d = pedir_json(MUNICIPAL, frescura_h=6)
    sale = []
    for o in d.get("@graph", []):
        sitio = T.llano(f"{o.get('event-location', '')} {(o.get('organization') or {}).get('organization-name', '')}")
        sala = next((s for s, p in LUGARES if re.search(p, sitio)), None)
        if not sala:
            continue
        titulo, desc = T.limpiar(o.get("title")), T.limpiar(o.get("description"))
        tipo, tl = T.llano(str(o.get("@type", ""))), T.llano(titulo)
        if re.search(NO, tl) or not ("musica" in tipo or re.search(SI, tl)) or not re.search(SI, f"{tl} {T.llano(desc)[:500]} {tipo}"):
            continue
        ini, fin = T.leer_iso(str(o.get("dtstart", ""))), T.leer_iso(str(o.get("dtend", "")))
        if not ini:
            continue
        m = re.match(r"\s*(\d{1,2}):(\d{2})", str(o.get("time") or ""))
        hora = int(m[1]) * 60 + int(m[2]) if m and int(m[1]) < 24 else None
        dias = [ini[0]]
        if fin and fin[0] > ini[0]:
            # Una serie solo se reparte si la propia ficha dice qué días.
            r = o.get("recurrence") or {}
            dd = {DIAS[x.strip()[:2]] for x in str(r.get("days", "")).upper().split(",") if x.strip()[:2] in DIAS}
            if not dd or (fin[0] - ini[0]).days > 200:
                continue
            fuera = str(o.get("excluded-days", ""))
            dias = [x for n in range((fin[0] - ini[0]).days + 1) if (x := ini[0] + timedelta(n)).weekday() in dd and not re.search(rf"\b0?{x.day}/0?{x.month}/{x.year}\b", fuera)]
        for dia in dias:
            if dia < hoy - timedelta(1):
                continue
            e = X.evento(titulo, dia, url=str(o.get("link") or "").replace("http://", "https://") or None,
                         inicio={"min": hora, "tipo": "publicada"} if hora is not None else None,
                         precio="Gratis" if str(o.get("free")) == "1" else T.leer_precio(str(o.get("price") or "")) or (T.limpiar(o.get("price")) or None),
                         genero=T.leer_genero(titulo, desc[:500]))
            e["estado"] = T.suspendido(titulo) or "programado"
            sale.append((sala, e))
    return sale


# ------------------------------------------------------------------ agendas privadas
# Un lector por web. Si la página cambia, el lector no encuentra tarjetas y falla: se conserva la última lectura.
DUDA = "La agenda da una hora sin decir si es la de puertas o la de inicio."
ORIENTA = "Hora del calendario de la sala: puede ser la de puertas."
# Sesiones que la propia sala anuncia como fiesta o DJ, aunque las ponga en la agenda de conciertos.
SESION = r"\b(dj set|dj session|sesion dj|clubbing|fiesta de nochevieja|nochevieja wurli|open decks)\b"


def _limpio(t):
    t = re.sub(r"\[recomendado\]|\((?:sold out|entradas agotadas|agotado)\)", "", T.limpiar(t), flags=re.I)
    return re.sub(r"\s+", " ", t).strip(" ·|-–")


def _dia(s, hoy):
    d = T.leer_fecha(s, hoy)
    return d if d and d.year in (hoy.year, hoy.year + 1) else None


def _hora(s):
    h = T.leer_horas(s)
    return next((h[k] for k in ("hora", "puertas", "inicio") if k in h), None)


def _noche(d: date, m):
    """Muchas salas anuncian las 00:30 en el día de la noche anterior: la fecha civil es la siguiente."""
    return d + timedelta(1) if m is not None and m < 360 else d


def _tarjetas(html, tag, clase, minimo=1):
    l = [n for n in arbol.leer(html).buscar(tag, rf"(^|\s){clase}(\s|$)")]
    if len(l) < minimo:
        raise Fallo("la página ha cambiado: no aparecen las fichas de la agenda")
    return l


def _enlace(n, base, patron=None):
    for a in ([n] if n.tag == "a" else []) + list(n.buscar("a")):
        u = a.at.get("href", "")
        if u and not u.startswith(("#", "mailto:", "tel:", "javascript:")) and (not patron or re.search(patron, u)):
            return urljoin(base, u)
    return None


def _cuerpo(html):
    r = arbol.leer(html)
    return (r.primero("main") or r.primero("body") or r).texto


def _abrir(e):
    """Texto de la ficha del concierto o, si no abre, vacío y anotado."""
    try:
        return pedir(e["url"], frescura_h=7)
    except Fallo:
        e["incertidumbre"].append("La ficha del concierto no se pudo abrir.")
        return ""


def _precio(e, *partes):
    q = [f"{n} {p}".strip() for n, p in partes if p]
    if q:
        e["precio"] = " · ".join(q)


def _euros(s):
    m = re.search(r"\d{1,3}(?:[.,]\d{1,2})?\s*€(?:\s*\+\s*g\w*\.?(?:\s*g\.?)?)?", s or "", re.I)
    return re.sub(r"\s*\+\s*g.*$", " + gastos", m[0].replace(" €", "€").replace("€", " €"), flags=re.I) if m else None


def sol(html, url, hoy):
    for n in _tarjetas(html, "div", "em-item"):
        cat = n.primero("ul", "event-categories")
        if cat and not re.search("concierto", T.llano(cat.texto)):
            continue
        d, u = _dia((n.primero("div", "em-event-date") or n).texto, hoy), _enlace(n, url, "/eventos/")
        if not d or not u:
            continue
        yield X.evento("", d, url=u)


def sol_ficha(e):
    h = _abrir(e)
    r = arbol.leer(h)
    t = _cuerpo(h)
    e["titulo"] = _limpio((r.primero("h1") or r).texto) or T.limpiar(e["url"].rstrip("/").rsplit("/", 1)[-1].replace("-", " "))
    if re.search(r"Tipo:\s*Clubbing", t):
        return False
    m = re.search(r"Hora:\s*(\d{1,2})[.:](\d{2})(?:\s*-\s*(\d{1,2})[.:](\d{2}))?", t)
    if m:
        e["inicio"] = {"min": int(m[1]) * 60 + int(m[2]), "tipo": "calendario"}
        e["incertidumbre"].append(DUDA)
        if m[3]:
            e["fin"] = {"min": int(m[3]) * 60 + int(m[4]), "tipo": "calendario"}
    a, b = re.search(r"Entradas anticipadas:(.*?)Entradas taquilla:", t), re.search(r"Entradas taquilla:(.*?)Tipo:", t)
    _precio(e, ("anticipada", _euros(a[1]) if a else None), ("taquilla", _euros(b[1]) if b else None))
    if a and not e["precio"] and re.search("libre|gratis", T.llano(a[1])):
        e["precio"] = "Entrada libre"
    e["venta"] = _enlace(r, e["url"], r"dice\.fm|entradas|ticket")
    e["genero"], e["disponibilidad"] = T.leer_genero(t.split("Tipo:", 1)[-1][:500]), "agotado" if T.agotado(t[:700]) else None


def clamores(html, url, hoy):
    for n in _tarjetas(html, "div", "collection-item-blog"):
        g = lambda c: (n.primero(None, rf"(^|\s){c}(\s|$)") or arbol.Nodo("x")).texto
        d = _dia(f"{g('date-component-b1')} {g('date-component-c2')}", hoy)
        if not d or re.search(r"comedia|monologo|teatro|magia|humor|fiesta fin", T.llano(g("heading-rich-text"))):
            continue
        m = _hora(g("date-component-d1"))
        e = X.evento(_limpio(g("blog-heading")), _noche(d, m), url=_enlace(n, url, "/eventos/"), inicio={"min": m, "tipo": "calendario"} if m is not None else None,
                     precio=re.sub(r"(?i)\bdsd\b", "desde", re.sub(r"(?i)\+\s*g\.?\s*g\.?", "+ gastos", g("heading-rich-text-2"))).replace("€", " €").replace("  ", " ") or None, genero=T.leer_genero(g("heading-rich-text"), g("blog-heading")))
        a = n.primero("a", "comprar-tickets")
        e["venta"] = a.at.get("href") if a and "invisible" not in a.at.get("class", "") else None
        yield e


def clamores_ficha(e):
    t = _cuerpo(_abrir(e))
    m = re.search(r"inicio (?:de|del) concierto,?\s*(\d{1,2})\s*min", T.llano(t))
    if m and e["inicio"]:
        # La propia ficha explica que la hora anunciada es la de puertas.
        p = e["inicio"]["min"]
        e["puertas"], e["inicio"] = {"min": p}, {"min": p + int(m[1]), "tipo": "publicada"}
    elif e["inicio"]:
        h = T.leer_horas(t)
        if h.get("puertas") == e["inicio"]["min"] and "inicio" not in h:
            e["puertas"], e["inicio"] = {"min": h["puertas"]}, None
        elif "inicio" in h and "puertas" in h and h["puertas"] <= h["inicio"]:
            e["puertas"], e["inicio"] = {"min": h["puertas"]}, {"min": h["inicio"], "tipo": "publicada"}
        else:
            e["incertidumbre"].append(DUDA)
    if T.agotado(t[:900]):
        e["disponibilidad"] = "agotado"


def _tribu(url, hoy, extra=""):
    b = f"{_raiz(url)}/wp-json/tribe/events/v1/events?per_page=50&start_date={quote(hoy.isoformat())}{extra}"
    d = pedir_json(b, frescura_h=.5)
    if "events" not in d:
        raise Fallo("el calendario de la sala ha cambiado")
    for o in d["events"]:
        yield {T.llano(c.get("name", "")) for c in o.get("categories") or []}, o, X.tribe({"events": [o]})[0]


def palma(_, url, hoy):
    for cat, o, e in _tribu(url, hoy, "&categories=concierto"):
        if not any("concierto" in c for c in cat):
            continue
        t = e.pop("_texto", "")
        e["fin"] = None      # el calendario pone 23:45 a todo: es el cierre administrativo, no el final
        e["titulo"], e["incertidumbre"] = _limpio(e["titulo"]), [DUDA] if e["inicio"] else []
        b = re.search(r"(\d{1,3}(?:[.,]\d{1,2})?\s*€)\s*(?:en\s+)?taquilla", t, re.I)
        if e["precio"] and re.search(r"\d", e["precio"]):
            _precio(e, ("anticipada", _euros(e["precio"]) + (" + gastos" if re.search(r"\+\s*g", t[:200], re.I) else "")), ("taquilla", _euros(b[1]) if b else None))
        elif e["precio"]:
            e["precio"] = e["precio"].capitalize()
        # Las etiquetas del café se repiten en todos sus eventos: solo cuenta lo que dice el texto.
        e["genero"] = T.leer_genero(e["titulo"], t[:500])
        yield e


def tempo(_, url, hoy):
    for cat, o, e in _tribu(url, hoy):
        if "conciertos" not in cat:
            continue
        e.pop("_texto", "")
        e["fin"], e["titulo"], e["incertidumbre"] = None, _limpio(e["titulo"]), [DUDA] if e["inicio"] else []
        e["genero"] = T.leer_genero(e["titulo"], " ".join(x.get("name", "") for x in o.get("tags") or []))
        m = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*€\s*[–-]\s*(\d+(?:[.,]\d+)?)\s*€\s*", e["precio"] or "")
        e["precio"] = f"anticipada {m[1]} € · taquilla {m[2]} €" if m else "Gratis" if e["precio"] == "Free" else e["precio"]
        yield e


def riviera(_, url, hoy):
    for _, o, e in _tribu(url, hoy):
        e.pop("_texto", "")
        e["fin"], e["titulo"] = None, _limpio(e["titulo"])
        yield e


def riviera_ficha(e):
    h = T.leer_horas(re.sub(r"\s*[ap]m\b", "h", (re.search(r"Apertura Puertas:.{0,24}", _cuerpo(_abrir(e))) or [""])[0]))
    if "puertas" in h:
        e["puertas"] = {"min": h["puertas"]}
        if e["inicio"] and e["inicio"]["min"] == h["puertas"]:
            e["inicio"] = None
            e["incertidumbre"].append("La sala solo publica la apertura de puertas.")
        elif e["inicio"]:
            e["inicio"]["tipo"] = "publicada"
    elif e["inicio"]:
        e["incertidumbre"].append(ORIENTA)


def libertad(html, url, hoy):
    for n in _tarjetas(html, "div", "e-loop-item"):
        cat = T.llano(" ".join(x.texto for x in n.buscar(None, "terms-list-item")))
        h2, d = [x.texto for x in n.buscar("h2")], None
        d = next((x for t in h2 if (x := _dia(t, hoy))), None)
        if not d or "concierto" not in cat:
            continue
        m = next((_hora(t) for t in h2 if re.fullmatch(r"\s*\d{1,2}[:.]\d{2}\s*h?\.?\s*", t)), None)
        e = X.evento(_limpio(n.primero("h1").texto), _noche(d, m), url=_enlace(n, url, "/eventos/"),
                     inicio={"min": m, "tipo": "calendario"} if m is not None else None, precio=next((T.limpiar(t) for t in h2 if re.search("€|euro|libre|gratis", t.lower())), None), genero=T.leer_genero(cat))
        e["incertidumbre"] = [DUDA] if m is not None else []
        yield e


def funhouse(html, url, hoy):
    r = arbol.leer(html)
    l = [n for n in r.buscar("div", "agenda") if n.primero("h2")]
    if not l:
        raise Fallo("la página ha cambiado: no aparecen las fichas de la agenda")
    for n in l:
        q = [x.texto for x in n.buscar("p")]
        d = _dia(f"{n.primero('h2').texto} {q[1] if len(q) > 1 else ''}", hoy)
        if not d or len(q) < 3:
            continue
        m = _hora((n.primero("span") or n).texto)
        e = X.evento(_limpio(re.sub(r"\(\s*\d{1,2}[:.]\d{2}\s*h?\s*\)", "", q[2])), _noche(d, m), url=_enlace(n, url, "/conciertos/"), inicio={"min": m, "tipo": "calendario"} if m is not None else None, genero=T.leer_genero(q[2]))
        e["incertidumbre"] = [DUDA] if m is not None else []
        yield e


def funhouse_ficha(e):
    h = _abrir(e)
    t = _cuerpo(h)
    m = re.search(r"Precio\s*:\s*(\d[\d ,.€/a-záéíóú]{0,60}?)(?=\s+[A-ZÁÉÍÓÚ¡¿]|$)", t)
    e["precio"] = re.sub(r"(\d+(?:[.,]\d+)?)\s*€?", r"\1 €", m[1]).replace(" € €", " €").strip() if m else e["precio"] or T.leer_precio(t[:2500])
    e["genero"] = e["genero"] or T.leer_genero(re.sub(r"(?i)fun\s*house", "", t.split("Precio", 1)[-1][:600]))
    e["venta"] = _enlace(arbol.leer(h), e["url"], r"dice\.fm|entradium|wegow|eventbrite|ticket|entradas")
    if T.agotado(t[:1500]):
        e["disponibilidad"] = "agotado"


def honky(html, url, hoy):
    for n in [x for x in _tarjetas(html, "div", "item") if re.fullmatch(r"\d\d/\d\d/\d{4}", x.at.get("data-id", ""))]:
        d, c = _dia(n.at["data-id"], hoy), n.primero("div", "hora_concierto")
        m = _hora(c.texto) if c else None
        t = _limpio(n.primero("h2").texto)
        e = X.evento(t, _noche(d, m), url=_enlace(n, url, "/programacion/."), inicio={"min": m, "tipo": "publicada"} if m is not None else None, genero=T.leer_genero(t))
        yield e


def siroco(html, url, hoy):
    for n in _tarjetas(html, "article", "sa-card"):
        meta, i = T.llano((n.primero("p", "sa-card__meta") or n).texto), T.leer_iso((n.primero("time") or n).at.get("datetime"))
        if not i or "concierto" not in meta:
            continue
        # «Apertura 21:00» en su ficha: es la hora de puertas, no la de la banda.
        e = X.evento(_limpio(n.primero("h3").texto), _noche(*i), url=_enlace(n, url, "/eventos/"), puertas={"min": i[1]} if i[1] is not None else None, venta=_enlace(n, url, r"dice\.fm|ticket|entradas\."))
        e["incertidumbre"] = ["Siroco publica la apertura, no la hora de la actuación."]
        yield e


def siroco_ficha(e):
    t = _cuerpo(_abrir(e))
    a, b = re.search(r"Taquilla\s+(\d+(?:[.,]\d+)?\s*€)", t), re.search(r"Anticipada\s+(\d+(?:[.,]\d+)?\s*€)", t)
    _precio(e, ("anticipada", _euros(b[1]) if b else None), ("taquilla", _euros(a[1]) if a else None))
    corte = t.split("También en agenda")[0]
    e["genero"] = T.leer_genero(e["titulo"], corte[-1200:])
    if T.agotado(corte):
        e["disponibilidad"] = "agotado"


def moby(html, url, hoy):
    l = [n for n in arbol.leer(html).buscar("div") if n.at.get("id") == "grupoconcierto"]
    if not l:
        raise Fallo("la página ha cambiado: no aparecen las fichas de la agenda")
    for n in l:
        g = lambda c, t=None: (n.primero(t, rf"(^|\s){c}(\s|$)") or arbol.Nodo("x")).texto
        u, f = _enlace(n, url, r"\.php"), g("conciertofecha")
        anio = re.search(r"(20\d{2})\.php", u or "")
        d = _dia(f"{re.sub(r'(?i) de (?=[a-z])', ' ', f)}", hoy)
        if d and anio:
            d = d.replace(year=int(anio[1]))
        t = _limpio(g("conciertotitulo"))
        if not d or not t or re.search(SESION, T.llano(f"{t} {g('conciertopresenta')}")):
            continue
        h, pre = T.leer_horas(re.sub(r"\s*A\.?M\.?", "h", f)), g("conciertoprecio")
        m = h.get("hora", h.get("inicio"))
        e = X.evento(t, _noche(d, m if m is not None else h.get("puertas")), url=u, genero=T.leer_genero(t, g("conciertopresenta"), g("conciertotxt")[:300]))
        if "puertas" in h:
            e["puertas"], e["incertidumbre"] = {"min": h["puertas"]}, ["La sala solo publica la apertura de puertas."]
        elif m is not None:
            e["inicio"], e["incertidumbre"] = {"min": m, "tipo": "calendario"}, [DUDA]
        a, b = re.search(r"(?i)anticipada\w*:?\s*((?:desde\s*)?\d+(?:[.,]\d+)?\s*€)", pre), re.search(r"(?i)taquilla:?\s*(\d+(?:[.,]\d+)?\s*€)", pre)
        _precio(e, ("anticipada", a[1].lower().replace("€", " €").replace("  ", " ") if a else None), ("taquilla", b[1].replace("€", " €").replace("  ", " ") if b else None))
        e["precio"] = e["precio"] or T.leer_precio(pre)
        e["disponibilidad"] = "agotado" if n.primero("div", "agotad") and T.agotado(n.texto) else None
        e["venta"] = next((v for a in n.buscar("a") if (v := a.at.get("href", "")).startswith("https://") and re.search(r"ticket|entrad|wegow|dice\.fm|notikumi|seetickets|giglon", v)), None)
        yield e


NO_ARENA = r"\b(vs\.?|jornada|liga|estudiantes|copa|wwe|ufc|boxeo|circo|disney|monster jam|harlem|hielo|on ice|tour visita|visita guiada|humor|monologo|podcast|congreso|campeonato|torneo|combate|velada|premier padel|patinaje|esports|musical)\b"


def arena(html, url, hoy):
    vistos = set()
    for n in _tarjetas(html, "article", "event-card"):
        tit, sub = n.primero("h3"), n.primero("p")
        u = _enlace(n, url, "/programacion/evento/")
        if not tit or not u or re.search(NO_ARENA, T.llano(f"{tit.texto} {sub.texto if sub else ''}")):
            continue
        i = next((x for t in n.buscar("time") if (x := T.leer_iso(t.at.get("datetime"))) and x[0]), None)
        base = dict(titulo=_limpio(tit.texto), sub=T.limpiar(sub.texto) if sub else "")
        if i:
            fechas = [(i, u)]
        else:
            # Las giras de varias noches no llevan fecha en la tarjeta: están en su ficha.
            try:
                fechas = [((date(int(a), int(m), int(d)), int(h) * 60 + int(mi)), urljoin(url, v)) for v in dict.fromkeys(re.findall(r'href="(/programacion/evento/[^"]+)"', pedir(u, frescura_h=7)))
                          if v.split("/evento/")[1].split("/")[0] == u.split("/evento/")[1].split("/")[0] and (q := re.search(r"/(\d{1,2})-(\d{1,2})-(\d{4})/(\d\d):(\d\d)$", v)) for d, m, a, h, mi in [q.groups()]]
            except Fallo:
                fechas = []
        for (d, m), v in fechas:
            if (base["titulo"], d, m) in vistos:
                continue
            vistos.add((base["titulo"], d, m))
            e = X.evento(base["titulo"], d, url=v, inicio={"min": m, "tipo": "calendario"} if m is not None else None, genero=T.leer_genero(base["sub"]))
            est = n.primero(None, "event-card__status")
            e["disponibilidad"] = "agotado" if est and T.agotado(est.texto) and len(fechas) == 1 else None
            yield e


def arena_ficha(e):
    h = _abrir(e)
    t = _cuerpo(h)
    c = re.match(r"(?:\S+ ){0,8}?(Conciertos|Deportes|Familiar\w*|Espect[aá]culos?|Eventos?|Humor|Musicales?|Otros)\s*·\s*Movistar Arena", t)
    if c and c[1] != "Conciertos":
        return False
    for k, rot, tipo in (("puertas", "Apertura", {}), ("inicio", "Inicio", {"tipo": "publicada"}), ("fin", r"Finalizaci[oó]n", {"tipo": "publicado"})):
        if m := re.search(rot + r"\s+(\d{1,2}):(\d{2})h", t):
            e[k] = {"min": int(m[1]) * 60 + int(m[2]), **tipo}
    p = re.search(r"Desde\s+(\d+[.,]\d{2})\s*€", t)
    if p and not re.fullmatch(r"0+[.,]0+", p[1]):
        e["precio"] = f"desde {p[1]} €"
    cab = t.split("Fechas y entradas")[0]
    if re.search("Entradas agotadas", cab):
        e["disponibilidad"] = "agotado"
    e["genero"] = e["genero"] or T.leer_genero(t[:1500].split("Fechas y entradas")[-1])
    r = arbol.leer(h)
    e["venta"] = _enlace(r, e["url"], r"^https://(?!www\.movistararena)[^/]*(ticket|entrad)")


def wurlitzer(html, url, hoy):
    for n in _tarjetas(html, "article", "flyer"):
        d, t = _dia((n.primero("p", "poster") or n).texto, hoy), n.primero("h3")
        if not d or not t or any(re.search("sesion dj|dj set", T.llano(x.texto)) for x in n.buscar("span", "tag")):
            continue
        u = _enlace(n, url, "/concierto/")
        a = re.search(r"(20\d{2}-\d{2}-\d{2})$", u or "")
        d = date.fromisoformat(a[1]) if a and abs((date.fromisoformat(a[1]) - d).days) < 2 else d
        h = T.leer_horas(n.texto)
        e = X.evento(_limpio(t.texto), _noche(d, h.get("puertas")), url=u, puertas={"min": h["puertas"]} if "puertas" in h else None)
        e["incertidumbre"] = ["La sala publica la apertura de puertas, no la hora de la banda."]
        yield e


def wurlitzer_ficha(e):
    h = _abrir(e)
    t = _cuerpo(h)
    m = re.search(r"Precio\s+(\d+(?:[.,]\d+)?)\s*€?", t)
    e["precio"] = f"{m[1]} €" if m else "Gratis" if re.search(r"Precio\s+gratis", t, re.I) else None
    e["genero"] = T.leer_genero(re.split(r"Escúchalos|Comprar|Compártelo", t)[0])
    r = arbol.leer(h)
    e["venta"] = next((a.at["href"] for a in r.buscar("a") if re.search("comprar", T.llano(a.texto)) and a.at.get("href", "").startswith("https://")), None)
    if T.agotado(t[:900]):
        e["disponibilidad"] = "agotado"


def barracudas(html, url, hoy):
    l = [n for n in arbol.leer(html).buscar("a", r"(^|\s)event(\s|$)")]
    if not l:
        raise Fallo("la página ha cambiado: no aparecen las fichas de la agenda")
    for n in l:
        t = _limpio((n.primero(None, "item-title") or n).texto)
        d = _dia((n.primero(None, r"(^|\s)date(\s|$)") or n).texto.replace(",", " de"), hoy)
        if d and not re.search(r"programacion|horarios?\b", T.llano(t)):
            e = X.evento(t, d, url=urljoin(url, n.at.get("href", "")), genero=T.leer_genero(t))
            e["incertidumbre"] = ["La hora solo aparece en el cartel de la sala."]
            yield e


def cadavra(html, url, hoy):
    for n in _tarjetas(html, "div", "event-row"):
        g = lambda c: (n.primero("span", c) or arbol.Nodo("x")).texto
        d = _dia(re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", g("event-date")), hoy)
        art, tit = _limpio(g("event-artists")), _limpio(g("event-title"))
        if d and (art or tit) and n.at.get("data-type", "live") == "live":
            e = X.evento(art or tit, d, venta=_enlace(n, url, r"dice\.fm"))
            e["incertidumbre"] = ["La sala no publica la hora en su web."]
            yield e


LECTORES = {"sol": (sol, sol_ficha), "clamores": (clamores, clamores_ficha), "palma": (palma, None), "libertad": (libertad, None), "funhouse": (funhouse, funhouse_ficha), "honky": (honky, None),
            "siroco": (siroco, siroco_ficha), "moby": (moby, None), "riviera": (riviera, riviera_ficha), "arena": (arena, arena_ficha), "tempo": (tempo, None), "wurlitzer": (wurlitzer, wurlitzer_ficha),
            "barracudas": (barracudas, None), "cadavra": (cadavra, None)}


def _raiz(u):
    p = urlsplit(u)
    return f"{p.scheme}://{p.netloc}"


def privada(fuente, hoy: date) -> list[tuple[str, dict]]:
    sala, url = fuente["salas"][0], fuente["url"]
    listar, abrir = LECTORES[fuente["id"]]
    html = "" if listar in (palma, tempo, riviera) else pedir(url, frescura_h=.5)
    ev, vistos = [], set()
    for e in listar(html, url, hoy):
        k = (e["url"] or e["titulo"], e["fecha"], (e["inicio"] or e["puertas"] or {}).get("min"))
        if k not in vistos and e["fecha"] >= (hoy - timedelta(1)).isoformat():
            vistos.add(k)
            ev.append(e)
    ev.sort(key=lambda e: e["fecha"])
    sale, noches = [], set()
    for e in ev:
        if len(noches) > FECHAS and e["fecha"] not in noches:
            break
        if abrir and e["url"] and abrir(e) is False:
            continue
        if not e["titulo"] or re.search(SESION, T.llano(e["titulo"])):
            continue
        t = e["titulo"]
        e["titulo"] = T.sin_gritos(t)
        if e["precio"]:
            q = re.sub(r"\s*\+?\s*g\.?\s*g\.?(?![a-z])", " + gastos", re.sub(r"(\d)\s*€\s*(?=[+·/\s]|$)", r"\1 € ", e["precio"]), flags=re.I)
            q = re.sub(r"\s*/\s*", " / ", re.sub(r"€(?=[a-záéíóú])", "€ ", re.sub(r"\s+", " ", q))).strip()
            e["precio"] = re.sub(r"(?i)\b(en puerta|puerta)\b", lambda m: m[0].lower(), q.capitalize() if q.isupper() and "€" not in q else q)
        if " + " in t and e["genero"] != T.leer_genero(t):
            e["genero"] = None      # en un cartel compartido, el texto suele describir a una sola banda
        e["estado"] = T.suspendido(t) or "programado"
        if T.agotado(t):
            e["disponibilidad"] = "agotado"
        noches.add(e["fecha"])
        sale.append((sala, e))
    return sale


def leer(fuente, hoy: date):
    return municipal(fuente, hoy) if fuente.get("tipo") == "municipal" else privada(fuente, hoy)
