"""Renueva los datos de la web. Solo biblioteca estándar.

    py -3 -X utf8 tools/actualizar.py               agenda completa y red
    py -3 -X utf8 tools/actualizar.py --si-toca     solo lo que haya vencido (lo usa serve.py)
    py -3 -X utf8 tools/actualizar.py --solo sol,riviera
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from agenda import fuentes as F, fusion as U, texto as T  # noqa: E402
from agenda.red import Fallo  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
DATOS, ESTADO = RAIZ / "web" / "datos", RAIZ / ".cache" / "estado.json"
DIARIO, NOCHE, SEMANAL = 20 * 3600, 8 * 3600, 7 * 86400


def leer(ruta: Path, defecto):
    try:
        return json.loads(ruta.read_text("utf-8"))
    except (OSError, ValueError):
        return defecto


def guardar(ruta: Path, d, sangria=None):
    """Escritura atómica: la web nunca ve un archivo a medias."""
    ruta.parent.mkdir(parents=True, exist_ok=True)
    p = ruta.with_suffix(".parcial")
    p.write_text(json.dumps(d, ensure_ascii=False, indent=sangria, separators=None if sangria else (",", ":")), "utf-8")
    p.replace(ruta)


def hoy_madrid() -> date:
    """La noche de servicio va de 06:00 a 05:59."""
    m = T.madrid(datetime.now(timezone.utc))
    return m.date() - timedelta(days=1 if m.hour < 6 else 0)


def una(fuente, previos, hoy):
    """Lee una fuente. Si falla o se vacía de golpe, conserva lo anterior sin renovar su sello."""
    antes = [c for c in previos if any(q["id"] == fuente["id"] for q in c["fuentes"]) and c["noche"] >= hoy.isoformat()]
    try:
        crudos = F.leer(fuente, hoy)
        leido = U.ahora_iso()
        nuevos = [U.normalizar(e, sala, fuente, leido) for sala, e in crudos]
        if U.sospechosa(len(nuevos), len(antes)):
            raise Fallo(f"solo aparecen {len(nuevos)} fechas y antes había {len(antes)}")
        return nuevos, {"ok": True, "leido": leido, "motivo": None}
    except Fallo as e:
        return U.conservar(previos, fuente["id"], hoy), {"ok": False, "leido": None, "motivo": str(e)}
    except Exception as e:  # noqa: BLE001 — un fallo de una fuente no detiene a las demás
        return U.conservar(previos, fuente["id"], hoy), {"ok": False, "leido": None, "motivo": f"lectura no válida ({type(e).__name__})"}


def agenda(solo=None):
    hoy = hoy_madrid()
    previo = leer(DATOS / "conciertos.json", {"conciertos": []})["conciertos"]
    informe = {x["id"]: x for x in leer(DATOS / "fuentes.json", {"fuentes": []})["fuentes"]}
    elegidas = [x for x in F.FUENTES if not solo or x["id"] in solo or set(x["salas"]) & set(solo)]
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(lambda x: una(x, previo, hoy), elegidas))
    ids = {x["id"] for x in elegidas}
    lista = [c for c in previo if not any(q["id"] in ids for q in c["fuentes"])]
    for x, (cs, inf) in zip(elegidas, res):
        lista += cs
        if not inf["ok"]:
            inf["leido"] = informe.get(x["id"], {}).get("leido")
        informe[x["id"]] = {"id": x["id"], "nombre": x["nombre"], "url": x["url"], "salas": x["salas"], **inf, "eventos": len(cs)}
        print(f"{'ok ' if inf['ok'] else 'NO '} {x['nombre']:36} {len(cs):3}  {inf['motivo'] or ''}")
    privadas = {s: F.FECHAS for x in F.FUENTES if x.get("tipo") != "municipal" for s in x["salas"]}
    lista = U.recortar(U.deduplicar(lista), hoy, tope=privadas)
    for c in lista:
        c.pop("imagen", None)      # las fotos solo entran con licencia comprobada (fotos.json)
    fotos = leer(RAIZ / "tools" / "datos" / "fotos.json", {})
    for c in lista:
        c.pop("foto", None)
        # Identidad exacta: un nombre parecido no basta.
        if f := next((fotos[T.llano(n)] for n in [*c["artistas"], c["titulo"]] if T.llano(n) in fotos), None):
            hay = (DATOS / "fotos" / f["archivo"]).exists()
            c["foto"] = {k: f[k] for k in ("autor", "anio", "licencia", "origen", "foco")} | {"archivo": f"datos/fotos/{f['archivo']}" if hay else None}
    guardar(DATOS / "conciertos.json", {"generado": U.ahora_iso(), "horizonte": 90, "conciertos": lista}, 0)
    orden = {x["id"]: i for i, x in enumerate(F.FUENTES)}
    guardar(DATOS / "fuentes.json", {"fuentes": sorted((x for x in informe.values() if x["id"] in orden), key=lambda x: orden[x["id"]])}, 1)
    archivar(lista)
    return sum(1 for _, i in res if i["ok"]), len(elegidas), len(lista)


def archivar(lista):
    """Artistas programados por sala. Que estuvieran anunciados no significa que actuaran."""
    a = leer(DATOS / "archivo.json", {"nota": "Conciertos anunciados por cada sala. No confirma que llegaran a celebrarse.", "salas": {}})
    for c in lista:
        s = a["salas"].setdefault(c["sala"], {})
        q = s.setdefault(T.ficha(c["titulo"]) or c["id"], {"nombre": c["titulo"], "fechas": {}})
        q["fechas"][c["noche"]] = {"url": c["enlaces"].get("ficha") or c["fuentes"][0]["url"], "leido": c["comprobado"], **({"estado": c["estado"]} if c["estado"] != "programado" else {})}
    guardar(DATOS / "archivo.json", a)


def red():
    import metro
    d = metro.construir()
    guardar(DATOS / "metro.json", d)
    print("red:", d["fuente"])


def main():
    p = argparse.ArgumentParser(description="Renueva agenda y red de Desvelo Madrid")
    p.add_argument("--si-toca", action="store_true")
    p.add_argument("--solo", help="salas o fuentes separadas por comas")
    p.add_argument("--sin-red", action="store_true")
    o = p.parse_args()
    est, t = leer(ESTADO, {}), time.time()
    if o.solo:
        agenda(o.solo.split(","))
        return
    hoy = hoy_madrid().isoformat()
    if not o.si_toca or t - est.get("agenda", 0) > DIARIO or est.get("dia") != hoy:
        if t - est.get("fotos", 0) > SEMANAL:
            import fotos
            est["fotos"] = t
            print("\n".join(fotos.descargar()))
        bien, total, n = agenda()
        print(f"agenda: {bien} de {total} fuentes, {n} conciertos")
        # Sin conexión se vuelve a probar dentro de una hora, no al día siguiente.
        est.update(agenda=t if bien else t - DIARIO + 3600, noche=t, dia=hoy)
        guardar(ESTADO, est)
    elif t - est.get("noche", 0) > NOCHE:
        salas = {c["sala"] for c in leer(DATOS / "conciertos.json", {"conciertos": []})["conciertos"] if c["noche"] == hoy}
        if salas:
            agenda(salas)
        est["noche"] = t
        guardar(ESTADO, est)
    if not o.sin_red and (not o.si_toca or t - est.get("red", 0) > SEMANAL):
        try:
            red()
            est["red"] = t
            guardar(ESTADO, est)
        except Exception as e:  # noqa: BLE001
            print("red: se conserva la anterior;", e)


if __name__ == "__main__":
    main()
