// Ficha lateral en escritorio y hoja inferior con tirador en móvil.
import { $, h, botonIcono, boton } from '../nucleo/dom.js';
export const esMovil = () => matchMedia('(max-width:767px)').matches && !matchMedia('(max-height:500px)').matches;

export class Panel {
  constructor(app) {
    this.app = app; this.nodo = $('#panel');
    addEventListener('resize', () => this.tapar());
    this.nodo.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.app.cerrarCapa(); } });
  }
  get abierto() { return !this.nodo.hidden; }
  /** Lo que queda debajo de la ficha no recibe foco ni lo anuncia un lector de pantalla. */
  tapar() {
    const entera = this.abierto && esMovil() && this.hoja === 'completa', apaisado = this.abierto && matchMedia('(max-height:500px) and (min-width:560px)').matches;
    for (const id of ['mapa', 'escena', 'lista', 'capas', 'reloj', 'creditos', 'cabecera', 'mandos']) $(`#${id}`).inert = entera || (apaisado && ['cabecera', 'mandos'].includes(id));
  }
  /** hoja: 'parcial' o 'completa'. */
  abrir({ titulo, acciones = [], cuerpo }, { clave, alCerrar, hoja = 'completa', volver = 'Cerrar', enfocar = true } = {}) {
    if (!this.abierto) this.foco = document.activeElement?.dataset?.foco || null;
    const mismo = this.clave === clave; this.clave = clave; this.alCerrar = alCerrar;
    const tirador = h('button', { type: 'button', clase: 'tirador', 'aria-label': 'Cambiar el tamaño de la hoja' });
    this.tirar(tirador);
    const c = h('div', { clase: 'p-cuerpo' }, cuerpo);
    this.nodo.setAttribute('aria-label', titulo);
    this.nodo.replaceChildren(tirador, h('div', { clase: 'p-cab' }, clave?.startsWith('dir') ? h('h2', { tabIndex: -1 }, titulo) : [boton('bt pl', 'atras', volver, () => this.app.cerrarCapa()), h('span', { clase: 'hueco' })], acciones, clave?.startsWith('dir') && botonIcono('cerrar', 'Cerrar', () => this.app.cerrarCapa())), c);
    if (!mismo) this.hoja = hoja;
    this.nodo.dataset.hoja = this.hoja; this.nodo.style.setProperty('--alto', '56dvh');
    this.nodo.hidden = false; document.body.classList.add('con-panel'); this.tapar();
    if (enfocar) (c.querySelector('h1') || this.nodo.querySelector('h2'))?.focus({ preventScroll: true });
    this.app.alMargen();
  }
  cerrar({ devolver = true } = {}) {
    if (!this.abierto) return;
    this.nodo.hidden = true; this.nodo.replaceChildren(); this.clave = null;
    document.body.classList.remove('con-panel'); this.tapar();
    const f = this.alCerrar; this.alCerrar = null; f?.();
    if (devolver && this.foco) requestAnimationFrame(() => document.querySelector(`[data-foco="${CSS.escape(this.foco)}"]`)?.focus({ preventScroll: true }));
    this.app.alMargen();
  }
  poner(hoja) { if (hoja === 'cerrada') { this.app.cerrarCapa(); return; } this.hoja = hoja; this.nodo.dataset.hoja = hoja; this.nodo.style.setProperty('--alto', '56dvh'); this.tapar(); this.app.alMargen(); }
  tirar(t) {
    let y0 = null, a0, movido;
    t.addEventListener('pointerdown', (e) => { y0 = e.clientY; a0 = this.nodo.offsetHeight; movido = false; t.setPointerCapture(e.pointerId); });
    t.addEventListener('pointermove', (e) => {
      if (y0 == null) return;
      const d = y0 - e.clientY; if (Math.abs(d) < 6 && !movido) return;
      movido = true; this.nodo.classList.add('tirando'); this.nodo.dataset.hoja = 'libre'; this.nodo.style.setProperty('--alto', `${Math.max(60, Math.min(innerHeight, a0 + d))}px`);
    });
    const fin = () => {
      if (y0 == null) return; y0 = null; this.nodo.classList.remove('tirando');
      if (!movido) return;
      const r = this.nodo.offsetHeight / innerHeight; this.poner(r > .74 ? 'completa' : r > .3 ? 'parcial' : 'cerrada');
    };
    t.addEventListener('pointerup', fin); t.addEventListener('pointercancel', fin);
    t.addEventListener('click', (e) => { if (e.detail === 0 || !movido) this.poner(this.hoja === 'completa' ? 'parcial' : 'completa'); });
  }
}
