// Plano interactivo: dibuja las mismas filas que el modelo y coloca la cámara en ellas.
import { h, svg, boton, botonIcono, externo, anunciar } from '../nucleo/dom.js';
import { lim } from '../gl/mat.js';

const ZONAS = [['Pista', ['primera', 'Primera fila'], ['pista', 'Centro'], ['pista-fondo', 'Fondo']], ['Fuente del Berro', ['berro-baja', 'Baja'], ['berro', 'Media'], ['berro-alta', 'Alta']], ['Felipe II', ['felipe-baja', 'Baja'], ['felipe', 'Media'], ['felipe-alta', 'Alta']], ['Goya', ['goya-retractil', 'Retráctil'], ['goya-baja', 'Baja'], ['goya-alta', 'Alta']], ['Escenario', ['escenario', 'Desde el micrófono']]];
const n1 = (v) => v.toFixed(2);

export class Plano {
  constructor(visor) {
    this.v = visor; const { esc } = visor; this.esc = esc; this.nave = esc.nave; this.filas = esc.filas; this.abierto = false;
    // Una línea por fila; los pasillos quedan como huecos.
    this.trazos = this.filas.map((f, i) => svg('path', { class: `fi ${f.i % 2 ? 'par' : ''}`, 'data-i': i, d: f.tramos.map(([a, b]) => { const n = f.g.s || f.g.comba ? 8 : 1; return Array.from({ length: n + 1 }, (_, k) => { const [x, y] = this.nave.enFila(f, a + (b - a) * k / n); return `${k ? 'L' : 'M'}${n1(x)} ${n1(-y)}`; }).join(''); }).join('') }));
    const bor = []; for (let y = -26.6; y <= 28; y += 3.9) bor.push([esc.bordePista(y), y]); const pista = [...bor, ...bor.slice().reverse().map(([x, y]) => [-x, y])].map(([x, y], i) => `${i ? 'L' : 'M'}${n1(x)} ${n1(-y)}`).join('') + 'Z', E = esc.escenario;
    this.cono = svg('path', { class: 'cono', d: 'M0 0L-7 -15A17 17 0 0 1 7 -15Z' }); this.punto = svg('g', { class: 'aqui' }, this.cono, svg('circle', { r: 1.75 }));
    const T = (x, y, t, g) => svg('text', { x, y, transform: g ? `rotate(${g} ${x} ${y})` : null }, t);
    this.svg = svg('svg', { viewBox: '-53 -31 106 96', role: 'img', 'aria-label': 'Plano de localidades. Escenario arriba, Fuente del Berro a la izquierda, Felipe II a la derecha y Goya abajo. Usa la tabla o los botones de fila con el teclado.' }, svg('path', { d: pista, class: 'rec' }), svg('g', { class: 'filas' }, this.trazos), svg('rect', { x: -E.w / 2, y: -(E.y + E.fondo), width: E.w, height: E.fondo, rx: .8, class: 'esce' }), T(0, -(E.y + E.fondo / 2) + 1, 'Escenario'), T(0, 1, 'Pista'), T(-50.2, 1, 'Fuente del Berro', -90), T(50.2, 1, 'Felipe II', 90), T(0, 63.4, 'Goya'), this.punto);
    this.svg.addEventListener('click', (e) => { const [x, y] = this.enPlano(e); this.ir(this.nave.planta(x, y)); });
    this.svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const [x, y] = this.enPlano(e), q = this.nave.planta(x, y), i = q.f ? this.filas.indexOf(q.f) : -1; if (i !== this.sobre) { this.trazos[this.sobre]?.classList.remove('so'); this.trazos[i]?.classList.add('so'); this.sobre = i; } this.svg.style.cursor = 'pointer'; });
    this.svg.addEventListener('pointerleave', () => { this.trazos[this.sobre]?.classList.remove('so'); this.sobre = -1; });
    this.donde = h('p', { clase: 'donde', role: 'status' });
    this.menos = botonIcono('menos', 'Una fila más abajo', () => this.otraFila(-1)); this.mas = botonIcono('mas', 'Una fila más arriba', () => this.otraFila(1));
    this.botones = new Map(); const celda = ([id, n], zona) => { const b = h('button', { type: 'button', clase: 'bt', 'aria-label': `${zona}, ${n.toLowerCase()}`, onclick: () => { visor.irPunto(id); this.marcar(true); } }, n); this.botones.set(id, b); return b; };
    this.nodo = h('section', { clase: 'plano vidrio', 'aria-label': 'Plano del Movistar Arena', hidden: true },
      h('header', {}, h('h2', {}, 'Elige tu sitio'), botonIcono('cerrar', 'Cerrar el plano', () => this.cerrar())), h('div', { clase: 'pl-dib' }, this.svg),
      h('div', { clase: 'pl-fila' }, this.donde, h('div', { role: 'group', 'aria-label': 'Cambiar de fila' }, this.menos, this.mas)),
      h('div', { clase: 'accesos' }, ZONAS.map(([z, ...q]) => h('div', { role: 'group', 'aria-label': z, clase: q.length === 1 ? 'una' : '' }, h('b', {}, z), q.map((c) => celda(c, z))))),
      h('div', { clase: 'pl-pie' }, boton('bt pri', 'compartir', 'Compartir esta vista', () => visor.app.compartir('Mi vista del Movistar Arena')), externo('https://www.movistararena.es/recinto/vista-virtual-3d/', 'Vista oficial en 3D ↗')), h('p', { clase: 'nota' }, 'Montaje orientativo hecho para Desvelo. Las filas no llevan la numeración oficial y cada concierto puede cambiar la pista.'));
    visor.nodo.append(this.nodo);
  }
  enPlano(e) { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.svg.getScreenCTM().inverse()); return [p.x, -p.y]; }
  abrir() { if (this.abierto) { this.cerrar(); return; } this.abierto = true; this.nodo.hidden = false; this.v.nodo.classList.add('con-plano'); this.marcar(true); this.v.margenes(); this.v.controles(); this.nodo.scrollTop = 0; this.nodo.querySelector('button').focus({ preventScroll: true }); anunciar('Plano abierto'); }
  cerrar() { if (!this.abierto) return; this.abierto = false; this.nodo.hidden = true; this.v.nodo.classList.remove('con-plano'); this.v.margenes(); if (this.v.visible) { this.v.controles(); this.v.nodo.querySelector('[data-foco=plano]')?.focus({ preventScroll: true }); } }
  ir(q) { this.v.saltar({ ...q, ...this.esc.mirarEscena(q) }); anunciar(this.esc.lugarDe(q)); this.marcar(true); }
  otraFila(d) { const a = this.actual(); if (!a) return; const i = this.filas.indexOf(a.f) + d, f = this.filas[i]; if (!f || f.g !== a.f.g) return; const t = lim(a.t, f.a, f.b), [x, y] = this.nave.pie(f, t); this.ir({ x, y, z: f.z }); }
  actual() { const v = this.v, d = v.viaje?.b?.ojo || v.cam.ojo; return this.nave.fila({ x: d[0], y: d[1], z: v.viaje?.b ? d[2] - 1.64 : v.pie }); }
  /** Sitúa el punto cobre y el cono en cada cuadro; los textos solo cuando cambia la fila. */
  marcar(fuerza = false) {
    if (!this.abierto) return; const c = this.v.cam, [x, y] = c.ojo; this.punto.setAttribute('transform', `translate(${n1(x)} ${n1(-y)})`); this.cono.setAttribute('transform', `rotate(${n1(c.giro)})`);
    const a = this.actual(), d = this.v.viaje?.b?.ojo || c.ojo, z = this.esc.zonaDe(d), k = `${z}:${a?.f.i}:${this.v.punto}`; if (k === this.clave && !fuerza) return; this.clave = k;
    this.donde.replaceChildren(h('b', {}, a ? a.f.g.nombre : z === 'escenario' ? 'Escenario' : 'Pista'), a ? ` fila ${a.f.i + 1} de ${a.f.g.n}` : ''); const i = a ? this.filas.indexOf(a.f) : -1; for (const [b, s] of [[this.menos, -1], [this.mas, 1]]) b.disabled = !a || this.filas[i + s]?.g !== a.f.g;
    this.trazos[this.en]?.classList.remove('en'); this.trazos[i]?.classList.add('en'); this.en = i; for (const [id, b] of this.botones) b.setAttribute('aria-pressed', String(this.v.punto ? this.v.punto === id : id === z));
  }
}
