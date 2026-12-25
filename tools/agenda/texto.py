"""Fechas, horas y precios en español. Lo que no consta se queda en None: nunca se deduce."""
from __future__ import annotations

import html
import re
import unicodedata
from datetime import date, datetime, timedelta, timezone

MESES = {m: i + 1 for i, m in enumerate(
    "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split())}
MESES |= {k[:3]: v for k, v in list(MESES.items())} | {"sept": 9, "setiembre": 9}
MESES |= {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split()) if m not in MESES}
MESES |= {n: i for i, n in enumerate("january february march april may june july august september october november december".split(), 1)}


def llano(s: str | None) -> str:
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def limpiar(s: str | None) -> str:
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", s or "", flags=re.S | re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(html.unescape(s))
    return re.sub(r"\s+", " ", s).strip()


def ficha(s: str) -> str:
    """Trozo estable para identificadores."""
    return re.sub(r"[^a-z0-9]+", "-", llano(s)).strip("-")[:48].strip("-")


def madrid(dt: datetime) -> datetime:
    """UTC a hora de Madrid sin depender de tzdata (en Windows no siempre está)."""
    dt = dt.astimezone(timezone.utc)

    def ultimo_domingo(mes):
        d = datetime(dt.year, mes, 31, 1, tzinfo=timezone.utc)
        return d - timedelta(days=(d.weekday() + 1) % 7)
    verano = ultimo_domingo(3) <= dt < ultimo_domingo(10)
    return dt.astimezone(timezone(timedelta(hours=2 if verano else 1)))


def leer_iso(s: str | None) -> tuple[date, int | None] | None:
    """Fecha civil y minuto de Madrid. Una fecha sin hora no inventa las 00:00."""
    if not s:
        return None
    m = re.match(r"\s*(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{1,2}:?\d{2}|[+-]\d{1,2})?)?", s)
    if not m:
        return None
    a, me, d, h, mi, z = m.groups()
    try:
        f = date(int(a), int(me), int(d))
    except ValueError:
        return None
    if h is None:
        return f, None
    if z:
        if z == "Z":
            tz = timezone.utc
        else:
            n = re.sub(r"\D", "", z)
            horas, minutos = (int(n), 0) if len(n) <= 2 else (int(n[:-2]), int(n[-2:]))
            tz = timezone((1 if z[0] == "+" else -1) * timedelta(hours=horas, minutes=minutos))
        try:
            dt = madrid(datetime(f.year, f.month, f.day, int(h), int(mi), tzinfo=tz))
        except ValueError:
            return None
        return dt.date(), dt.hour * 60 + dt.minute
    return (f, int(h) * 60 + int(mi)) if int(h) < 24 and int(mi) < 60 else (f, None)


def leer_fecha(s: str, hoy: date) -> date | None:
    """«Viernes 8 de enero», «08/01/2027», «8 ENE». Sin año toma la próxima fecha razonable."""
    t = llano(s)
    m = re.search(r"\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b", t)
    try:
        if m:
            a = int(m[3])
            return date(a + 2000 if a < 100 else a, int(m[2]), int(m[1]))
        m = (re.search(r"\b(\d{1,2})(?:\s*(?:de\b|/|-|\.))?\s*([a-z]{3,10})\.?(?:\s*(?:de|del|,|/|-)?\s*(20\d{2}))?\b", t)
             if not re.search(r"\b([a-z]{3,10})\.?\s+(\d{1,2}),\s*(20\d{2})", t) else None)
        if m and m[2] in MESES:
            mes, dia, anio = MESES[m[2]], int(m[1]), m[3]
        else:
            m = re.search(r"\b([a-z]{3,10})\.?\s+(\d{1,2})(?:,?\s*(20\d{2}))?\b", t)
            if not m or m[1] not in MESES:
                return None
            mes, dia, anio = MESES[m[1]], int(m[2]), m[3]
        if anio:
            return date(int(anio), mes, dia)
        f = date(hoy.year, mes, dia)
        return f if f >= hoy - timedelta(days=45) else date(hoy.year + 1, mes, dia)
    except ValueError:
        return None


HORA = r"(\d{1,2})\s*(?:[:.h´’'])\s*(\d{2})\s*(?:h(?:oras|rs|s)?\.?)?|(\d{1,2})\s*(?:h(?:oras|rs|s)?\b)"
_PUERTA = r"(?:apertura(?:\s+de)?(?:\s+puertas)?|puertas?|doors?)"
_INICIO = r"(?:inicio|comienzo|empieza|concierto|show|directo|actuacion|pase|hora del concierto)"
_FIN = r"(?:fin(?:al)?|termina|hasta(?:\s+las)?|cierre)"


def _min(m, i=1) -> int | None:
    h = m[i] if m[i] is not None else m[i + 2]
    mi = m[i + 1] or 0
    h, mi = int(h), int(mi)
    return h * 60 + mi if h < 24 and mi < 60 else None


def leer_horas(s: str) -> dict:
    """Horas con su significado. Una hora suelta queda como «hora», sin decidir qué es."""
    t = llano(s)
    r: dict = {}
    sep = r"[\s:.\-–|a]*(?:las|:)?\s*"
    for clave, patron in (("puertas", _PUERTA), ("inicio", _INICIO), ("fin", _FIN)):
        m = re.search(patron + r"\b" + sep + r"(?:" + HORA + r")", t)
        if m and _min(m) is not None:
            r[clave] = _min(m)
    if not r:
        m = re.search(r"(?<![\d/])(?:" + HORA + r")(?!\d)", t)
        if m and _min(m) is not None:
            r["hora"] = _min(m)
    return r


def leer_precio(s: str) -> str | None:
    """Precio literal, tal y como lo publica la fuente."""
    t = limpiar(s)
    m = re.search(r"(?:(?:desde|anticipad[ao]s?|taquilla|general|entrada)\s*:?\s*)?\d{1,3}(?:[.,]\d{1,2})?\s*(?:€|euros?\b)"
                  r"(?:\s*(?:\+\s*(?:g(?:astos|\.\s*g)?\.?(?:\s*de\s*gesti[oó]n)?)|/\s*\d{1,3}(?:[.,]\d{1,2})?\s*(?:€|euros?)))?", t, re.I)
    if m:
        return m[0].strip()
    if re.search(r"\b(entrada\s+(?:libre|gratuita)|gratis|gratuit[oa]|free entry)\b", t, re.I):
        return "Entrada libre" if re.search(r"libre", t, re.I) else "Gratis"
    return None


def agotado(s: str) -> bool:
    """Solo una mención inequívoca. Un enlace caído no significa nada."""
    t = llano(s)
    return bool(re.search(r"\b(sold\s*out|agotad[oa]s?|entradas agotadas|completo aforo|aforo completo)\b", t)) and not re.search(
        r"\b(casi|quedan pocas|a punto de|ultimas)\b[^.]{0,30}(agotad|sold)", t)


def suspendido(s: str) -> str | None:
    t = llano(s)
    if re.search(r"\b(cancelad[oa]|suspendid[oa]|cancelled|canceled)\b", t):
        return "cancelado"
    if re.search(r"\b(aplazad[oa]|pospuest[oa]|postponed)\b", t):
        return "aplazado"
    return None


GENEROS = [("Jazz", r"jazz|bebop|big band"), ("Flamenco", r"flamenc|buleria|cante jondo"), ("Blues", r"\bblues\b"),
           ("Clásica", r"musica clasica|clasica\b|cuarteto de cuerda|orquesta sinfonica|camara|barroc|recital de piano|zarzuela|lirica"),
           ("Metal", r"\bmetal\b|hardcore|thrash|doom"), ("Punk", r"\bpunk\b"), ("Electrónica", r"electronica|techno|\bhouse\b|drum and bass"),
           ("Hip hop", r"hip.?hop|\brap\b|trap\b|freestyle"), ("Soul y funk", r"\bsoul\b|\bfunk\b|r&b|rhythm"),
           ("Latina", r"salsa|cumbia|bachata|latin|bossa|tango|bolero|son cubano|reggaeton"), ("Reggae", r"reggae|\bska\b|\bdub\b"),
           ("Folk", r"\bfolk\b|celta|bluegrass|country|americana"), ("Canción de autor", r"cantautor|cancion de autor|singer.songwriter"),
           ("Tributo", r"tribut[oe]|homenaje a|cover band"), ("Indie", r"\bindie\b|shoegaze|dream pop"), ("Rock", r"\brock\b|garage|psicodel"),
           ("Pop", r"\bpop\b")]


def leer_genero(*textos: str) -> str | None:
    """Solo si la fuente lo menciona. El título manda; en un texto largo hace falta que nombre un único género."""
    for n, x in enumerate(textos):
        t = llano(x or "")
        r = sorted((m.start(), g) for g, patron in GENEROS if (m := re.search(patron, t)))
        g = [y for _, y in r]
        if "Tributo" in g:
            return "Tributo"
        if g and (len(t) < 90 or len(set(g)) == 1 or (len(set(g)) == 2 and r[1][0] - r[0][0] < 14)):
            return g[0]
    return None


MENORES = set("de del la las los el y e and of the to in on con por para a al un una feat vs or".split())


def sin_gritos(t: str) -> str:
    """«CAPITAN ENTRESIJOS + VARONAS» → «Capitan Entresijos + Varonas». Las siglas y los títulos normales no se tocan."""
    m = re.match(r"([^(\[]{4,}?)(\s*[(\[].*)$", t)
    if m:
        return sin_gritos(m[1]) + (sin_gritos(m[2]) if re.search(r"[a-z]{3}", m[2]) or len(m[2]) > 14 else m[2])
    letras = [c for c in t if c.isalpha()]
    if len(letras) < 7 or sum(c.isupper() for c in letras) < .7 * len(letras):
        return t

    def pal(m):
        w, antes = m[0], t[: m.start()].rstrip()
        if not w.isupper() or not re.search(r"[AEIOUÁÉÍÓÚÜY]", w) or (m.start() and t[m.start() - 1] in "&.'’" and len(w) == 1):
            return w if len(w) > 1 or w not in "SD" or not antes.endswith(("'", "’")) else w.lower()
        if w.lower() in MENORES and antes and antes[-1] not in "+:([·|–-.":
            return w.lower()
        return w[0] + w[1:].lower()
    return re.sub(r"[^\W\d_]+", pal, t)
