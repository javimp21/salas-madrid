import { $, h, icono, botonIcono, anunciar } from '../nucleo/dom.js';
import { coincide } from '../dominio/agenda.js';
import { fechaCorta, relativo, hora } from '../dominio/tiempo.js';

export class Buscador {
  constructor(app) {
    this.app = app; this.nodo = $('#buscador');
    this.in = h('input', { type: 'search', id: 'q', placeholder: 'Buscar artista o sala', autocomplete: 'off', spellcheck: false, role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'sugerencias', 'aria-label': 'Buscar artista, sala, barrio, género o estación', enterKeyHint: 'search' });
    this.x = botonIcono('cerrar', 'Borrar búsqueda', () => { this.poner(''); this.cerrar(); });
    this.x.classList.add('limpiar');
    this.lupa = botonIcono('buscar', 'Buscar', () => { this.nodo.classList.add('abierto'); this.in.focus(); }); this.lupa.classList.add('lupa');
    this.filt = botonIcono('filtros', 'Filtros', () => app.menus.filtros()); this.filt.classList.add('filt');
    this.sug = h('div', { clase: 'sugerencias vidrio', id: 'sugerencias', role: 'listbox', hidden: true });
    this.nodo.append(h('div', { clase: 'caja vidrio' }, this.lupa, this.in, this.x, this.filt), this.sug);
    this.x.hidden = true;
    this.in.addEventListener('input', () => { app.filtros.q = this.in.value; this.x.hidden = !this.in.value; clearTimeout(this.t); this.t = setTimeout(() => app.alBuscar(), 110); this.sugerir(); });
    this.in.addEventListener('focus', () => this.sugerir());
    this.in.addEventListener('keydown', (e) => this.tecla(e));
    document.addEventListener('pointerdown', (e) => { if (!this.nodo.contains(e.target)) this.cerrar(); }, true);
  }
  poner(q) { this.in.value = q; this.x.hidden = !q; if (this.app.filtros.q !== q) { this.app.filtros.q = q; this.app.alBuscar(); } }
  enfocar() { this.nodo.classList.add('abierto'); this.in.focus(); this.in.select(); }
  cerrar() { this.sug.hidden = true; this.in.setAttribute('aria-expanded', 'false'); this.in.removeAttribute('aria-activedescendant'); this.i = -1; if (!this.in.value || document.activeElement !== this.in) this.nodo.classList.remove('abierto'); }
  sugerir() {
    const q = this.in.value.trim(), { datos } = this.app, hoy = this.app.hoy().noche; this.i = -1;
    if (q.length < 2) { this.sug.hidden = true; this.in.setAttribute('aria-expanded', 'false'); return; }
    const salas = [...datos.salas.values()].filter((s) => coincide(datos.indices.get(s.id), q)).slice(0, 4);
    const cs = datos.conciertos.filter((c) => c.noche >= hoy && coincide(datos.textos.get(c.id), q)).slice(0, 6);
    const op = (id, ic, t, d, f) => h('button', { type: 'button', role: 'option', id, tabIndex: -1, 'aria-selected': 'false', onclick: () => { this.cerrar(); this.nodo.classList.remove('abierto'); this.in.blur(); f(); } }, icono(ic), h('span', {}, t, h('small', {}, d)));
    this.sug.replaceChildren(...salas.map((s) => op(`sg-${s.id}`, 'sitio', s.nombre, s.barrio || 'Madrid', () => this.app.visitar(s))),
      ...cs.map((c) => op(`sg-${c.id}`, 'nota', c.titulo, `${relativo(c.noche, hoy) || fechaCorta(c.noche)}${c.inicio ? `, ${hora(c.inicio.min)}` : ''} · ${datos.salas.get(c.sala).corto}`, () => this.app.ir({ concierto: c.id }))),
      ...(salas.length + cs.length ? [] : [h('p', { clase: 'sec' }, 'No hay artistas ni salas con ese nombre.')]));
    this.sug.hidden = false; this.in.setAttribute('aria-expanded', 'true');
    clearTimeout(this.ta); this.ta = setTimeout(() => anunciar(`${salas.length + cs.length} resultados`), 600);
  }
  tecla(e) {
    const l = [...this.sug.querySelectorAll('button')];
    if (e.key === 'Escape') { e.stopPropagation(); if (!this.sug.hidden) this.cerrar(); else if (this.in.value) this.poner(''); else { this.in.blur(); this.nodo.classList.remove('abierto'); } return; }
    if (e.key === 'Enter') { e.preventDefault(); if (this.i >= 0) l[this.i].click(); else if (l.length === 1) l[0].click(); else if (this.in.value.trim()) { this.cerrar(); this.in.blur(); this.nodo.classList.remove('abierto'); this.app.verLista(); } return; }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !l.length) return;
    e.preventDefault(); this.i = (this.i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length;
    l.forEach((b, i) => b.setAttribute('aria-selected', i === this.i)); l[this.i].scrollIntoView({ block: 'nearest' }); this.in.setAttribute('aria-activedescendant', l[this.i].id);
  }
}
