"""Horario oficial de último tren: del JSON a una hoja de cálculo y vuelta.

El CRTM publica los horarios en PDF con las cifras dibujadas como trazos: no se pueden copiar como texto. Lo que hay
en tools/datos/metro_horarios.json se leyó de esos PDF el día que indica «consultado». Cuando tools/metro.py avise de
que la edición ha cambiado:

  py -3 -X utf8 tools/prep/metro_horarios.py exportar horarios.csv
  (corrige en Excel las horas que hayan cambiado mirando los PDF)
  py -3 -X utf8 tools/prep/metro_horarios.py importar horarios.csv 2027-06-15
"""
import csv
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
DATOS = RAIZ / "tools" / "datos" / "metro_horarios.json"
DIAS = ["LJ", "V", "S", "DF"]           # noches de lunes a jueves, viernes, sábado, domingo y festivo
FIJAS = ["linea", "destino", "documento", "edicion", "hasta", "lectura"]


def minutos(h):
    a, b = h.split(":")
    v = int(a) * 60 + int(b)
    if not (0 <= int(a) < 24 and 0 <= int(b) < 60):
        raise ValueError(f"hora no válida: {h}")
    return v + 1440 if v < 600 else v


def exportar(ruta):
    d = json.loads(DATOS.read_text(encoding="utf-8"))
    with open(ruta, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(FIJAS + ["estacion", "nombre"] + DIAS)
        for s in d["sentidos"]:
            for e in dict.fromkeys(e for dia in s["dias"].values() for e in dia):
                w.writerow([s.get(k, "") for k in FIJAS] + [e, d["nombres"].get(e, "")]
                           + [" / ".join(s["dias"].get(x, {}).get(e, [])) for x in DIAS])


def importar(ruta, consultado):
    d = json.loads(DATOS.read_text(encoding="utf-8"))
    sentidos, avisos = {}, []
    with open(ruta, newline="", encoding="utf-8-sig") as f:
        for n, r in enumerate(csv.DictReader(f, delimiter=";"), 2):
            s = sentidos.setdefault((r["linea"], r["destino"], r["documento"]),
                                    {**{k: r[k] for k in FIJAS if r.get(k)}, "dias": {}})
            for x in DIAS:
                horas = [h.strip().zfill(5) for h in r[x].split("/") if h.strip()]
                for h in horas:
                    try:
                        if not 1320 <= minutos(h) <= 1800:
                            avisos.append(f"fila {n}: {h} no parece un último tren")
                    except ValueError as e:
                        raise SystemExit(f"fila {n}: {e}")
                d["nombres"].setdefault(r["estacion"], r["nombre"])
                if horas:
                    s["dias"].setdefault(x, {})[r["estacion"]] = horas
    for s in sentidos.values():              # el último tren avanza estación a estación, salvo en las circulares
        for x, v in s["dias"].items():
            t = [minutos(h[0]) for h in v.values()]
            if s["linea"] not in ("6", "12") and sum(b < a for a, b in zip(t, t[1:])) > 1:
                avisos.append(f"línea {s['linea']} a {s['destino']} ({x}): las horas no van en orden")
    d.update(consultado=consultado, sentidos=list(sentidos.values()))
    DATOS.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(sentidos)} sentidos guardados.", *(f"\n  revisa: {a}" for a in avisos))


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "exportar":
        exportar(sys.argv[2])
    elif len(sys.argv) == 4 and sys.argv[1] == "importar":
        importar(sys.argv[2], sys.argv[3])
    else:
        raise SystemExit(__doc__)
