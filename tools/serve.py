"""Servidor local de Desvelo. Solo biblioteca estándar.

    py -3 -X utf8 tools/serve.py --static     abre la web con los datos ya preparados
    py -3 -X utf8 tools/serve.py              además renueva agenda y red en segundo plano
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import mimetypes
import subprocess
import sys
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

RAIZ = Path(__file__).resolve().parents[1]
WEB = RAIZ / "web"
TIPOS = {".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".html": "text/html; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".woff2": "font/woff2",
         ".webp": "image/webp", ".svg": "image/svg+xml", ".gz": "application/octet-stream", ".txt": "text/plain; charset=utf-8",
         ".webmanifest": "application/manifest+json"}
COMPRIMIBLE = {".js", ".mjs", ".html", ".css", ".json", ".svg", ".txt", ".webmanifest"}
_memoria: dict[tuple, tuple[bytes, bytes | None, str]] = {}
_cerrojo = threading.Lock()


def resolver(ruta: str) -> Path | None:
    """Solo archivos publicados dentro de web/: nunca cachés, herramientas ni archivos ocultos."""
    partes = [p for p in unquote(ruta).replace("\\", "/").split("/") if p]
    if any(p.startswith(".") or ":" in p or "\0" in p for p in partes):
        return None
    f = (WEB / Path(*partes)) if partes else WEB / "index.html"
    try:
        f = f.resolve()
    except OSError:
        return None
    return f if f.is_file() and f.is_relative_to(WEB) else None


def cargar(f: Path):
    st = f.stat()
    clave = (str(f), st.st_mtime_ns, st.st_size)
    with _cerrojo:
        if clave in _memoria:
            return _memoria[clave]
    crudo = f.read_bytes()
    gz = gzip.compress(crudo, 6) if f.suffix in COMPRIMIBLE and len(crudo) > 600 else None
    valor = (crudo, gz, '"' + hashlib.sha256(crudo).hexdigest()[:20] + '"')
    with _cerrojo:
        for vieja in [k for k in _memoria if k[0] == clave[0]]:
            del _memoria[vieja]
        if st.st_size < 4_000_000:
            _memoria[clave] = valor
    return valor


class Manejador(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "Desvelo"

    def do_HEAD(self):
        self.responder(False)

    def do_GET(self):
        self.responder(True)

    def responder(self, cuerpo: bool):
        ruta = urlsplit(self.path).path
        f = resolver(ruta)
        if f is None:
            datos = b"No encontrado"
            self.send_response(HTTPStatus.NOT_FOUND)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(datos)))
            self.end_headers()
            if cuerpo:
                self.wfile.write(datos)
            return
        crudo, gz, etag = cargar(f)
        if self.headers.get("If-None-Match") == etag:
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            self.end_headers()
            return
        usa_gz = gz is not None and "gzip" in self.headers.get("Accept-Encoding", "")
        datos = gz if usa_gz else crudo
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", TIPOS.get(f.suffix, mimetypes.guess_type(f.name)[0] or "application/octet-stream"))
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("ETag", etag)
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if usa_gz:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        if cuerpo:
            try:
                self.wfile.write(datos)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def log_message(self, formato, *args):
        if self.server.detallado:
            super().log_message(formato, *args)


def renovar(parar: threading.Event):
    """Agenda a diario, conciertos de esta noche cada 8 h y red cada semana."""
    guion = RAIZ / "tools" / "actualizar.py"
    while not parar.is_set():
        try:
            subprocess.run([sys.executable, "-X", "utf8", str(guion), "--si-toca"], cwd=RAIZ, timeout=1800, check=False)
        except (OSError, subprocess.TimeoutExpired) as e:
            print("Actualización no completada:", e)
        parar.wait(1800)


def main():
    a = argparse.ArgumentParser(description="Desvelo Madrid en local")
    a.add_argument("--static", action="store_true", help="no actualiza datos")
    a.add_argument("--puerto", type=int, default=4173)
    a.add_argument("--abrir", action="store_true", help="abre el navegador")
    a.add_argument("--detalle", action="store_true", help="muestra cada petición")
    o = a.parse_args()
    ThreadingHTTPServer.daemon_threads = True
    try:
        s = ThreadingHTTPServer(("127.0.0.1", o.puerto), Manejador)
    except OSError:
        sys.exit(f"El puerto {o.puerto} está ocupado. Prueba con --puerto {o.puerto + 1}.")
    s.detallado = o.detalle
    url = f"http://127.0.0.1:{o.puerto}/"
    print(f"Desvelo Madrid en {url}  (Ctrl+C para parar)")
    parar = threading.Event()
    if not o.static:
        threading.Thread(target=renovar, args=(parar,), daemon=True).start()
    if o.abrir:
        threading.Thread(target=lambda: (time.sleep(.6), webbrowser.open(url)), daemon=True).start()
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        parar.set()
        print("\nHasta luego.")


if __name__ == "__main__":
    main()
