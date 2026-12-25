"""Peticiones educadas: robots.txt, pausas por dominio, caché condicional y límite de tamaño."""
from __future__ import annotations

import gzip
import hashlib
import json
import threading
import time
import urllib.error
import urllib.request
import urllib.robotparser
from pathlib import Path
from urllib.parse import urlsplit

CACHE = Path(__file__).resolve().parents[2] / ".cache" / "http"
AGENTE = "DesveloMadrid/1.0 (guia local de conciertos; lectura diaria)"
MAX = 12_000_000
PAUSA = 1.5


class Fallo(Exception):
    """La fuente no se pudo leer; el motivo se muestra en «Fuentes»."""


_robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
_turno: dict[str, float] = {}
_cerrojos: dict[str, threading.Lock] = {}
_global = threading.Lock()


def _abrir(url: str, cabeceras=None, datos=None, espera=30):
    p = urllib.request.Request(url, data=datos, headers={"User-Agent": AGENTE, "Accept-Language": "es", "Accept-Encoding": "gzip", **(cabeceras or {})})
    return urllib.request.urlopen(p, timeout=espera)


def permitido(url: str) -> bool:
    u = urlsplit(url)
    base = f"{u.scheme}://{u.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            with _abrir(base + "/robots.txt", espera=15) as r:
                crudo = r.read(300_000)
                if r.headers.get("Content-Encoding") == "gzip":
                    crudo = gzip.decompress(crudo)
            rp.parse(crudo.decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            rp.parse([] if e.code in (404, 410) else ["User-agent: *", "Disallow: /"] if e.code in (401, 403) else [])
        except (OSError, ValueError):
            rp = None
        _robots[base] = rp
    rp = _robots[base]
    return True if rp is None else rp.can_fetch(AGENTE, url)


def pedir(url: str, tipo="text/html", frescura_h=0.0, robots=True) -> str:
    """Devuelve el cuerpo. Reutiliza la caché si es reciente o si el servidor responde 304."""
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / hashlib.sha256(url.encode()).hexdigest()[:32]
    meta = f.with_suffix(".json")
    previo = json.loads(meta.read_text("utf-8")) if meta.exists() and f.exists() else {}
    if previo and frescura_h and time.time() - previo["t"] < frescura_h * 3600:
        return f.read_text("utf-8")
    dominio = urlsplit(url).netloc
    with _global:
        cerrojo = _cerrojos.setdefault(dominio, threading.Lock())
    with cerrojo:
        if robots and not permitido(url):
            raise Fallo("robots.txt no permite leer esta dirección")
        espera = _turno.get(dominio, 0) + PAUSA - time.time()
        if espera > 0:
            time.sleep(espera)
        cab = {"Accept": tipo}
        if previo.get("etag"):
            cab["If-None-Match"] = previo["etag"]
        if previo.get("modificado"):
            cab["If-Modified-Since"] = previo["modificado"]
        try:
            with _abrir(url, cab) as r:
                crudo = r.read(MAX + 1)
                if len(crudo) > MAX:
                    raise Fallo("respuesta demasiado grande")
                if r.headers.get("Content-Encoding") == "gzip":
                    crudo = gzip.decompress(crudo)
                juego = r.headers.get_content_charset() or "utf-8"
                texto = crudo.decode(juego, "replace")
                info = {"url": url, "t": time.time(), "etag": r.headers.get("ETag"), "modificado": r.headers.get("Last-Modified")}
        except urllib.error.HTTPError as e:
            if e.code == 304 and f.exists():
                meta.write_text(json.dumps({**previo, "t": time.time()}), "utf-8")
                return f.read_text("utf-8")
            raise Fallo(f"HTTP {e.code}") from e
        except (OSError, ValueError, LookupError) as e:
            raise Fallo("sin conexión con la web") from e
        finally:
            _turno[dominio] = time.time()
    f.write_text(texto, "utf-8")
    meta.write_text(json.dumps(info), "utf-8")
    return texto


def pedir_json(url: str, **k):
    try:
        return json.loads(pedir(url, tipo="application/json", **k))
    except json.JSONDecodeError as e:
        raise Fallo("la respuesta no es JSON válido") from e
