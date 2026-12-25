// Sala sin WebGL: paredes, suelo y muebles como planos CSS 3D con la misma cámara, colisiones y cartel.
import { h } from '../nucleo/dom.js';
import { Render } from './render.js';

const K = 60;
export class RenderCSS {
  constructor(caja) { this.caja = caja; this.at = null; this.matrices = Render.prototype.matrices; }
  cargar(esc) {
    this.esc = esc; const cajas = [...esc.m.cajas], ob = (esc.obst || []).slice(0, 190);
    if (esc.exterior) { const [a, b, z] = esc.puerta || [-1, 1, 2.4]; cajas.push({ x: 0, y: -8, z: 0, w: 44, d: 16, h: .01, color: '#23262d', t: 'suelo' }, { x: 0, y: 0, z: 0, w: 26, d: .01, h: 9, color: '#6d5c4e', t: 'n' }, { x: (a + b) / 2, y: -.05, z: 0, w: b - a, d: .06, h: z, color: '#1b1512' }, { x: 0, y: -.03, z: 0, w: 26, d: .04, h: .7, color: '#4a4038' }); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) cajas.push({ x: -8.4 + i * 4.2, y: -.04, z: 4.6 + j * 2.3, w: 1, d: .06, h: 1.7, color: i % 2 ? '#c99a5a' : '#20262f' }); }
    for (const o of ob) { const w = o.r ? o.r * 1.75 : o.w, d = o.r ? o.r * 1.75 : o.d; if (o.z1 - o.z0 < .04) continue; const tarima = w * d > 9 && o.z1 - o.z0 > 1.5; cajas.push({ x: o.x, y: o.y, z: o.z0, w, d, h: tarima ? .7 : Math.min(o.z1, 6) - o.z0, g: o.g || 0, color: o.r ? (o.r > 1 ? '#7a4c2a' : '#57483c') : '#3d3029' }); }
    this.mundo = h('div', {}); for (const c of cajas) this.caras(c); const n = cajas.find((c) => c.t === 'n');
    if (n) this.rotulo(n);
    this.caja.replaceChildren(this.mundo);
  }
  /** Coloca un plano: origen, eje horizontal y eje vertical (hacia abajo), en metros. */
  plano(o, u, v, w, alto, color, luz, hijo) {
    if (w < .02 || alto < .02) return; const f = (x) => (x * K).toFixed(2), n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]]; // hacia quien mira
    const e = h('i', { estilo: { width: `${f(w)}px`, height: `${f(alto)}px`, background: hijo ? 'none' : `linear-gradient(rgba(255,255,255,.07),rgba(0,0,0,.28)),color-mix(in srgb,${color} ${Math.round(luz * 100)}%,#05070c)`, transform: `matrix3d(${[...u, 0, ...v, 0, ...n, 0, ...o.map((x) => x * K), 1].map((x) => +x.toFixed(4)).join(',')})` } }, hijo); this.mundo.append(e);
  }
  caras(c) {
    const { x, y, z, w, d, h: a, color, t } = c, cs = Math.cos(c.g || 0), sn = Math.sin(c.g || 0), U = [cs, sn, 0], V = [-sn, cs, 0], P = (i, j, k) => [x + U[0] * i * w / 2 + V[0] * j * d / 2, y + U[1] * i * w / 2 + V[1] * j * d / 2, z + k * a], neg = (q) => q.map((v) => -v), D = [0, 0, -1];
    if (t === 'suelo') { this.plano([x - w / 2, y + d / 2, z], [1, 0, 0], [0, -1, 0], w, d, color, .8); return; }
    if (t === 'techo') { this.plano([x - w / 2, y - d / 2, z], [1, 0, 0], [0, 1, 0], w, d, color, .55); return; }
    if (t === 'n') { this.plano([x - w / 2, y, a], [1, 0, 0], D, w, a, color, .95); return; } if (t === 's') { this.plano([x + w / 2, y, a], [-1, 0, 0], D, w, a, color, .7); return; }
    if (t === 'o') { this.plano([x, y - d / 2, a], [0, 1, 0], D, d, a, color, .78); return; } if (t === 'e') { this.plano([x, y + d / 2, a], [0, -1, 0], D, d, a, color, .78); return; }
    this.plano(P(-1, -1, 1), U, D, w, a, color, .9); this.plano(P(1, 1, 1), neg(U), D, w, a, color, .7); this.plano(P(-1, 1, 1), neg(V), D, d, a, color, .78); this.plano(P(1, -1, 1), V, D, d, a, color, .78); this.plano(P(-1, 1, 1), U, neg(V), w, d, color, 1);
  }
  rotulo(n) { const q = Math.min(n.w * .5, 6), t = this.esc.nombre; if (!t) return; const e = h('b', { estilo: { color: '#ffb27f', width: `${q * K}px`, height: '100px' } }, t); this.plano([n.x - q / 2, n.y - .08, n.h * .66 + .8], [1, 0, 0], [0, 0, -1], q, 1.6, '', 1, e); }
  dibujar(cam) {
    const W = innerWidth, H = innerHeight, M = this.matrices(cam, W, H), f = H / 2 / Math.tan(M.fov / 2), m = cam.margen || {}, v = M.v, k = (a, b) => ((m[a] || 0) - (m[b] || 0)) / 2;
    this.caja.style.perspective = `${f}px`; this.caja.style.perspectiveOrigin = '0 0';
    // Vista (x derecha, y arriba, −z al frente) → CSS (y abajo); el foco queda en la distancia de perspectiva.
    const c = [v[0], -v[1], v[2], 0, v[4], -v[5], v[6], 0, v[8], -v[9], v[10], 0, v[12] * K, -v[13] * K, v[14] * K + f, 1];
    this.mundo.style.transform = `matrix3d(${c.map((x) => x.toFixed(5)).join(',')})`; this.mundo.style.left = `${W / 2 + k('izq', 'der')}px`; this.mundo.style.top = `${H / 2 + k('arr', 'aba')}px`; this.caja.style.perspectiveOrigin = `${W / 2 + k('izq', 'der')}px ${H / 2 + k('arr', 'aba')}px`; return M;
  }
}
