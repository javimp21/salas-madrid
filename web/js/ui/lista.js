import { h, icono, boton, $ } from '../nucleo/dom.js';
import { horaPrincipal, distancia, filtrar, siguienteFecha } from '../dominio/agenda.js';
import { fechaLarga, hora, relativo, intervalo, valida, fechaCorta } from '../dominio/tiempo.js';
import { corazon, foto } from './ficha.js';
import { resumenVuelta } from './vuelta.js';

const RADIOS = [.5, 1, 2, 5, 10];
export class Lista {
  constructor(app) {
    this.app = app; this.nodo = $('#lista'); this.n = 60;
    this.col = h('div', { clase: 'l-col' }); this.nodo.append(this.col);
    this.nodo.addEventListener('scroll', () => { if (this.quedan && this.nodo.scrollTop + this.nodo.clientHeight > this.nodo.scrollHeight - 900) { this.n += 60; this.filas(); } }, { passive: true });
  }
  mostrar() { this.nodo.hidden = false; if (!this.hecha) this.pintar(); if (this.pos != null) this.nodo.scrollTop = this.pos; }
  ocultar() { if (!this.nodo.hidden) this.pos = this.nodo.scrollTop; this.nodo.hidden = true; }
  pintar() {
    this.hecha = true; this.n = 60;
    const { app } = this, f = app.filtros;
    const fecha = (k, t) => h('button', { type: 'button', clase: 'bt', 'aria-pressed': f.fecha === k, onclick: () => app.filtrar({ fecha: k }) }, t);
    const dia = h('input', { type: 'date', value: valida(f.fecha) ? f.fecha : '', min: app.hoy().noche, 'aria-label': 'Día concreto', onchange: (e) => app.filtrar({ fecha: e.target.value || 'todo' }) });
    const genero = h('select', { 'aria-label': 'Género', onchange: (e) => app.filtrar({ genero: e.target.value }) }, h('option', { value: '' }, 'Género'), app.datos.generos.map((g) => h('option', { value: g }, g)), h('option', { value: '-' }, 'Sin género indicado'));
    genero.value = f.genero || '';
    this.cuenta = h('output', {});
    this.cont = h('div', {});
    this.col.replaceChildren(h('div', { clase: 'l-cab' }, h('h1', { tabIndex: -1 }, 'Conciertos'), this.cuenta),
      h('div', { clase: 'filtros', role: 'group', 'aria-label': 'Filtros' }, fecha('hoy', 'Hoy'), fecha('manana', 'Mañana'), fecha('semana', 'Esta semana'), h('label', { clase: `bt ${valida(f.fecha) ? 'on' : ''}` }, dia), fecha('todo', '90 días'),
        h('label', { clase: `bt ${f.genero ? 'on' : ''}` }, genero, icono('filtros')), boton('bt', 'corazon', 'Guardados', () => app.filtrar({ favoritos: !f.favoritos }), { 'aria-pressed': !!f.favoritos }),
        boton(`bt ${f.radio ? 'on' : ''}`, 'sitio', f.radio ? `A ${String(f.radio).replace('.', ',')} km de ${app.origen?.nombre || '…'}` : 'Cerca de…', () => app.menus.cercania())),
      this.cont);
    this.filas();
  }
  filas() {
    const { app } = this, f = app.filtros, hoy = app.hoy().noche;
    const ctx = app.contexto(); const l = filtrar(app.datos.conciertos, app.datos.salas, f, ctx);
    this.quedan = l.length > this.n;
    this.cuenta.textContent = String(l.length);
    this.cuenta.setAttribute('aria-label', `${l.length} conciertos`);
    if (!l.length) { this.cont.replaceChildren(this.vacia(ctx)); return; }
    const grupos = new Map();
    for (const c of l.slice(0, this.n)) { if (!grupos.has(c.noche)) grupos.set(c.noche, []); grupos.get(c.noche).push(c); }
    this.cont.replaceChildren(...[...grupos].map(([n, cs]) => h('section', { 'aria-label': fechaLarga(n) }, h('h2', { clase: 'dia' }, relativo(n, hoy) || fechaLarga(n), relativo(n, hoy) && h('span', {}, fechaLarga(n))), cs.map((c) => this.fila(c)))));
  }
  fila(c) {
    const { app } = this, s = app.datos.salas.get(c.sala), p = horaPrincipal(c), v = resumenVuelta(app, c);
    const d = app.origen && s.xy ? distancia(s.xy, app.origen.xy) : null;
    return h('article', { clase: 'fila' }, h('div', { clase: 'mn' }, foto(c)),
      h('div', {}, h('p', { clase: 'hh' }, p.min == null ? h('span', {}, 'Hora por confirmar') : h('span', {}, h('b', {}, hora(p.min)), ` ${p.rotulo.toLowerCase()}`), h('span', {}, c.precio || 'Precio desconocido'), c.disponibilidad === 'agotado' && h('span', { clase: 'chip al' }, 'Agotado'), c.estado !== 'programado' && h('span', { clase: 'chip al' }, c.estado === 'aplazado' ? 'Aplazado' : 'Cancelado'), app.revisar(c) && h('span', { clase: 'chip av' }, 'Revisar')),
        h('h3', {}, h('button', { type: 'button', 'data-foco': `c:${c.id}`, onclick: () => app.ir({ concierto: c.id }) }, c.titulo)),
        h('p', { clase: 'ss' }, h('b', {}, s.corto), c.genero && h('span', {}, c.genero), d != null && h('span', {}, d < 950 ? `${Math.round(d / 50) * 50} m en línea recta` : `${(d / 1000).toFixed(1).replace('.', ',')} km en línea recta`), s.estaciones[0] && h('span', {}, `Metro ${s.estaciones[0]}`))),
      h('p', { clase: 'vv' }, h('b', {}, v.titulo), v.detalle && ` ${v.detalle}`), corazon(c.id, c.titulo));
  }
  vacia(ctx) {
    const { app } = this, f = app.filtros, sig = siguienteFecha(app.datos.conciertos, app.datos.salas, f, ctx);
    const nada = !app.datos.conciertos.length;
    return h('div', { clase: 'vacia' }, h('h2', {}, nada ? 'Todavía no hay agenda cargada' : f.favoritos ? 'No hay guardados en estas fechas' : 'Nada con estos filtros'),
      h('p', { clase: 'sec' }, nada ? 'Ejecuta la actualización de datos para leer las agendas de las salas.' : sig ? `La siguiente fecha que los cumple es el ${fechaLarga(sig)}.` : 'No hay ninguna fecha compatible en los próximos 90 días.'),
      sig && h('button', { type: 'button', clase: 'bt pri', onclick: () => app.filtrar({ fecha: sig }) }, `Ver ${fechaCorta(sig)}`),
      !nada && h('button', { type: 'button', clase: 'bt', onclick: () => app.filtrar({ fecha: 'todo', genero: '', favoritos: false, radio: 0, q: '' }) }, 'Quitar filtros'));
  }
}
export { RADIOS, intervalo };
