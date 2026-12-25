"""Descarga las fotos de archivo con licencia libre declaradas en tools/datos/fotos.json.

    py -3 -X utf8 tools/fotos.py

Antes de guardar cada una comprueba en Wikimedia Commons que la licencia sigue siendo la anotada.
Si Commons no responde, la ficha del concierto solo enlaza la foto.
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote

RAIZ = Path(__file__).resolve().parents[1]
DATOS, DESTINO = RAIZ / "tools" / "datos" / "fotos.json", RAIZ / "web" / "datos" / "fotos"
AGENTE = "DesveloMadrid/1.0 (guia local de conciertos)"


def _leer(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENTE}), timeout=30).read()


def faltan() -> list[dict]:
    return [f for f in json.loads(DATOS.read_text("utf-8")).values() if not (DESTINO / f["archivo"]).exists()]


def descargar() -> list[str]:
    avisos = []
    for f in faltan():
        try:
            d = json.loads(_leer("https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=960&format=json&titles=" + quote(f["commons"])))
            i = next(iter(d["query"]["pages"].values()))["imageinfo"][0]
            lic = i["extmetadata"]["LicenseShortName"]["value"]
            if re.sub(r"\W", "", lic).lower() != re.sub(r"\W", "", f["licencia"]).lower():
                avisos.append(f"{f['archivo']}: la licencia ahora es {lic}; no se descarga")
                continue
            crudo = _leer(i["thumburl"])
            if crudo[:2] != b"\xff\xd8":
                raise ValueError("no es un JPEG")
            DESTINO.mkdir(parents=True, exist_ok=True)
            (DESTINO / f["archivo"]).write_bytes(crudo)
            avisos.append(f"{f['archivo']}: guardada")
            time.sleep(2)
        except (OSError, ValueError, KeyError, StopIteration) as e:
            avisos.append(f"{f['archivo']}: {getattr(e, 'code', '') or type(e).__name__}; se queda solo el enlace")
            break      # si Commons limita, no se insiste
    return avisos


if __name__ == "__main__":
    print("\n".join(descargar()) or "Todas las fotos están ya descargadas.")
    sys.exit(0)
