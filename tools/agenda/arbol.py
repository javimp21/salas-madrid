"""Árbol HTML mínimo con la biblioteca estándar: basta para leer listados de conciertos."""
from __future__ import annotations

import re
from html.parser import HTMLParser

VACIOS = set("area base br col embed hr img input link meta source track wbr".split())
MUDOS = {"script", "style", "noscript", "template", "svg"}


class Nodo:
    __slots__ = ("tag", "at", "hijos", "padre", "_t")

    def __init__(self, tag, at=None, padre=None):
        self.tag, self.at, self.hijos, self.padre, self._t = tag, dict(at or {}), [], padre, None

    def todos(self):
        pila = [self]
        while pila:
            n = pila.pop()
            yield n
            pila += [h for h in reversed(n.hijos) if isinstance(h, Nodo)]

    @property
    def texto(self) -> str:
        if self._t is None:
            p = []
            for h in self.hijos:
                p.append(h if isinstance(h, str) else "" if h.tag in MUDOS else h.texto)
            self._t = re.sub(r"\s+", " ", " ".join(p)).strip()
        return self._t

    def buscar(self, tag=None, clase=None):
        for n in self.todos():
            if (not tag or n.tag in tag.split("|")) and (not clase or re.search(clase, n.at.get("class") or "", re.I)):
                yield n

    def primero(self, tag=None, clase=None):
        return next(self.buscar(tag, clase), None)


class _Lector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.raiz = self.n = Nodo("raiz")

    def handle_starttag(self, tag, at):
        if tag in ("li", "p", "tr", "td", "option") and self.n.tag == tag:
            self.n = self.n.padre
        h = Nodo(tag, {k: v or "" for k, v in at}, self.n)
        self.n.hijos.append(h)
        if tag not in VACIOS:
            self.n = h

    def handle_startendtag(self, tag, at):
        self.n.hijos.append(Nodo(tag, {k: v or "" for k, v in at}, self.n))

    def handle_endtag(self, tag):
        m = self.n
        while m and m.tag != tag:
            m = m.padre
        if m and m.padre:
            self.n = m.padre

    def handle_data(self, d):
        if d.strip():
            self.n.hijos.append(d)


def leer(html: str) -> Nodo:
    p = _Lector()
    p.feed(html)
    p.close()
    return p.raiz

