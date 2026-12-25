"""Recorridos de navegador. Necesitan Node y Playwright con Chromium; la web no.

  py -3 -X utf8 pruebas/navegador/correr.py            todos
  py -3 -X utf8 pruebas/navegador/correr.py cartel arena   solo esos

Usan una copia fija de la agenda (25/12/2026) y otra con conciertos inventados, que nunca se sirven en la web.
"""
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PUERTO = "4199"


def uno(caso):
    t = time.time()
    try:
        r = subprocess.run(["node", "flujo.mjs", caso], cwd=AQUI, capture_output=True, text=True, encoding="utf-8",
                           timeout=150, env={**__import__("os").environ, "DESVELO": f"http://127.0.0.1:{PUERTO}/"})
        fallos = [x.strip() for x in r.stdout.splitlines() if "MAL" in x] or ([r.stderr[-400:]] if r.returncode else [])
        bien = sum(x.startswith("  ok ") for x in r.stdout.splitlines())
    except subprocess.TimeoutExpired:
        fallos, bien = ["más de 150 s"], 0
    print(f"{'MAL' if fallos else 'ok '} {caso}: {bien} comprobaciones, {time.time() - t:.0f} s", *fallos, sep="\n      ", flush=True)
    return not fallos, bien


if __name__ == "__main__":
    casos = sys.argv[1:] or sorted(f.stem for f in (AQUI / "casos").glob("*.mjs"))
    servidor = subprocess.Popen([sys.executable, "-X", "utf8", AQUI.parents[1] / "tools" / "serve.py", "--static", "--puerto", PUERTO],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1.5)
        with ThreadPoolExecutor(3) as g:         # tres Chrome a la vez: con más, la GPU por software se atasca
            hechos = list(g.map(uno, casos))
    finally:
        servidor.terminate()
    print(f"\n{sum(b for b, _ in hechos)} de {len(casos)} recorridos bien, {sum(n for _, n in hechos)} comprobaciones")
    sys.exit(not all(b for b, _ in hechos))
