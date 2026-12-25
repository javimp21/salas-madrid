"""Recorridos a pie sobre la red de calles. Las consultas nunca modifican el grafo."""
from __future__ import annotations

import gzip
import heapq
import json
import math
from pathlib import Path

ARCHIVO = Path(__file__).resolve().parent / "datos" / "peatonal.json.gz"
CELDA = 60.0


class Calles:
    def __init__(self, datos: dict):
        q = datos["q"]
        p = datos["puntos"]
        self.xy = [(p[i] * q, p[i + 1] * q) for i in range(0, len(p), 2)]
        self.ady: list[list[tuple[int, float, int]]] = [[] for _ in self.xy]
        self.aristas = []
        self.rejilla: dict[tuple[int, int], list[tuple[int, int]]] = {}
        for k, (a, b, largo, *dib) in enumerate(datos["aristas"]):
            linea = [self.xy[a], *[(dib[i] * q, dib[i + 1] * q) for i in range(0, len(dib), 2)], self.xy[b]]
            self.aristas.append((a, b, largo * q, linea))
            self.ady[a].append((b, largo * q, k))
            self.ady[b].append((a, largo * q, k))
            for j, (u, v) in enumerate(zip(linea, linea[1:])):
                n = max(1, math.ceil(math.dist(u, v) / CELDA))
                for c in {(int((u[0] + (v[0] - u[0]) * i / n) // CELDA), int((u[1] + (v[1] - u[1]) * i / n) // CELDA)) for i in range(n + 1)}:
                    self.rejilla.setdefault(c, []).append((k, j))

    @classmethod
    def cargar(cls, ruta: Path = ARCHIVO):
        return cls(json.loads(gzip.decompress(ruta.read_bytes())))

    def enganchar(self, p, tope=160.0):
        """Punto de la calle más próximo: (distancia, arista, recorrido desde su inicio, punto, tramo)."""
        cx, cy = int(p[0] // CELDA), int(p[1] // CELDA)
        mejor = None
        for r in range(0, int(tope // CELDA) + 2):
            for i in range(cx - r, cx + r + 1):
                for j in range(cy - r, cy + r + 1):
                    if max(abs(i - cx), abs(j - cy)) != r:
                        continue
                    for k, s in self.rejilla.get((i, j), ()):
                        l = self.aristas[k][3]
                        u, v = l[s], l[s + 1]
                        dx, dy = v[0] - u[0], v[1] - u[1]
                        t = max(0.0, min(1.0, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / (dx * dx + dy * dy or 1)))
                        q = (u[0] + dx * t, u[1] + dy * t)
                        d = math.dist(p, q)
                        if mejor is None or d < mejor[0]:
                            mejor = (d, k, s, q)
            if mejor and mejor[0] <= r * CELDA:
                break
        if not mejor or mejor[0] > tope:
            return None
        d, k, s, q = mejor
        l = self.aristas[k][3]
        dibujado = sum(math.dist(a, b) for a, b in zip(l, l[1:])) or 1
        antes = (sum(math.dist(a, b) for a, b in zip(l[:s + 1], l[1:s + 1])) + math.dist(l[s], q)) / dibujado * self.aristas[k][2]
        return d, k, antes, q, s

    def rutas(self, origen, destinos: dict, tope=2200.0) -> dict:
        """Metros y dibujo del recorrido a cada destino. El origen y los destinos solo existen durante la consulta."""
        o = self.enganchar(origen)
        if not o:
            return {}
        fines = {i: e for i, p in destinos.items() if (e := self.enganchar(p))}
        a, b, largo, _ = self.aristas[o[1]]
        d, prev = {a: o[2], b: min(largo - o[2], o[2] + largo if a == b else 1e18)}, {a: None, b: None}
        cola = [(v, n) for n, v in d.items()]
        heapq.heapify(cola)
        hecho = set()
        while cola:
            f, n = heapq.heappop(cola)
            if n in hecho:
                continue
            if f > tope:
                break
            hecho.add(n)
            for m, w, k in self.ady[n]:
                if f + w < d.get(m, 1e18):
                    d[m], prev[m] = f + w, (n, k)
                    heapq.heappush(cola, (f + w, m))
        sale = {}
        for i, (dd, k, antes, q, s) in fines.items():
            u, v, l2, linea = self.aristas[k]
            ops = [(d[n] + r, n) for n, r in ((u, antes), (v, l2 - antes)) if n in d]
            if k == o[1]:
                ops.append((abs(antes - o[2]), None))
            if not ops:
                continue
            m, n = min(ops, key=lambda x: x[0])
            m += o[0] + dd
            if m > tope:
                continue
            final = [q] if n is None else ([*linea[:s + 1], q] if n == u else [*reversed(linea[s + 1:]), q])
            camino = []
            while n is not None and prev[n]:
                p, e = prev[n]
                t = self.aristas[e]
                camino.append(t[3][::-1] if t[0] == n else t[3])
                n = p
            if n is not None:
                t = self.aristas[o[1]]
                camino.append([o[3], *([x for x in t[3][:o[4] + 1]][::-1] if n == t[0] else t[3][o[4] + 1:])])
            else:
                camino.append([o[3]])
            pts = [tuple(origen)]
            for tr in reversed(camino):
                tr = tr if math.dist(tr[0], pts[-1]) <= math.dist(tr[-1], pts[-1]) else tr[::-1]
                pts += tr
            pts += [*final, tuple(destinos[i])]
            sale[i] = {"metros": round(m), "camino": simplificar(pts, 2.5)}
        return sale


def simplificar(p, tol):
    """Douglas-Peucker sin recursión."""
    p = [p[0], *[b for a, b in zip(p, p[1:]) if math.dist(a, b) > .3]]
    if len(p) < 3:
        return [[round(x, 1), round(y, 1)] for x, y in p]
    queda, pila = {0, len(p) - 1}, [(0, len(p) - 1)]
    while pila:
        a, b = pila.pop()
        (x0, y0), (x1, y1) = p[a], p[b]
        L = math.dist(p[a], p[b])
        peor, k = 0.0, None
        for i in range(a + 1, b):
            x, y = p[i]
            d = abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / L if L > .01 else math.dist(p[i], p[a])
            if d > peor:
                peor, k = d, i
        if k is not None and peor > tol:
            queda.add(k)
            pila += [(a, k), (k, b)]
    return [[round(p[i][0], 1), round(p[i][1], 1)] for i in sorted(queda)]
