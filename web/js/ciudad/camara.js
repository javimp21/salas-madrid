// Cámara orbital compartida por la ciudad 3D y el plano Canvas.
import { RAD, lim, mezcla, vueltaCorta, perspectiva, mirar, mul, invertir, aplicar } from '../gl/mat.js';

export const FOV = 40 * RAD;
export const LIMITES = { min: 90, max: 24000, inclMax: 84, x: [-6400, 8400], y: [-6400, 8600] };

export class Camara {
  constructor(suelo) {
    this.suelo = suelo;
    this.x = 300; this.y = 500; this.dist = 2600; this.rumbo = 0; this.incl = 70;
    this.margen = { izq: 0, der: 0, arr: 0, aba: 0 };
    this.w = this.h = 1;
    this.vuelo = null;
  }
  get estado() { return { x: this.x, y: this.y, dist: this.dist, rumbo: this.rumbo, incl: this.incl }; }
  poner(e) { Object.assign(this, e); this.acotar(); return this; }
  acotar() {
    this.x = lim(this.x, ...LIMITES.x); this.y = lim(this.y, ...LIMITES.y);
    this.dist = lim(this.dist, LIMITES.min, LIMITES.max); this.incl = lim(this.incl, 0, LIMITES.inclMax);
  }
  /** Viaje con curva: se aleja si el trayecto es largo y nunca da la vuelta larga. */
  volar(e, ms = 1400, alAcabar) {
    const a = this.estado, b = { ...a, ...e };
    b.rumbo = vueltaCorta(a.rumbo, b.rumbo);
    if (ms <= 0) { this.poner(b); this.vuelo = null; alAcabar?.(); return; }
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    this.vuelo = { a, b, t0: null, ms, alAcabar, cumbre: Math.max(0, d * 0.55 - Math.max(a.dist, b.dist)) };
  }
  parar() { this.vuelo = null; }
  avanzar(t) {
    const v = this.vuelo;
    if (!v) return false;
    v.t0 ??= t;
    const k = lim((t - v.t0) / v.ms, 0, 1), s = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    const { a, b } = v;
    this.poner({
      x: mezcla(a.x, b.x, s), y: mezcla(a.y, b.y, s), rumbo: mezcla(a.rumbo, b.rumbo, s), incl: mezcla(a.incl, b.incl, s),
      dist: Math.exp(mezcla(Math.log(a.dist), Math.log(b.dist), s)) + v.cumbre * Math.sin(Math.PI * s) ** 2,
    });
    if (k >= 1) { this.vuelo = null; v.alAcabar?.(); }
    return true;
  }
  calcular(w, h) {
    this.w = w; this.h = h;
    const m = this.margen, z = this.suelo(this.x, this.y);
    const r = this.rumbo * RAD, i = this.incl * RAD;
    const f = [Math.sin(r), Math.cos(r)];
    const d = this.dist;
    const ojo = [this.x - f[0] * d * Math.sin(i), this.y - f[1] * d * Math.sin(i), z + d * Math.cos(i)];
    const piso = this.suelo(ojo[0], ojo[1]) + 26;
    if (ojo[2] < piso) ojo[2] = piso;
    this.ojo = ojo;
    const cerca = Math.max(1, d * 0.012), lejos = 110000;
    this.cerca = cerca; this.lejos = lejos;
    const dx = (m.izq - m.der) / w, dy = (m.aba - m.arr) / h;
    this.p = perspectiva(FOV, w / h, cerca, lejos, dx, dy);
    this.v = mirar(ojo, [this.x, this.y, z], i < 0.02 ? [f[0], f[1], 0] : [f[0] * Math.cos(i), f[1] * Math.cos(i), Math.sin(i)]);
    this.vp = mul(this.p, this.v); this.inv = invertir(this.vp); this.invP = invertir(this.p);
    return this;
  }
  /** Punto del mundo a píxeles CSS, o null si queda detrás. */
  proyectar(x, y, z) {
    const r = aplicar(this.vp, x, y, z);
    if (r[3] < this.cerca * 0.5) return null;
    return [(r[0] / r[3] * 0.5 + 0.5) * this.w, (0.5 - r[1] / r[3] * 0.5) * this.h, r[3]];
  }
  rayo(px, py) {
    const nx = (px / this.w) * 2 - 1, ny = 1 - (py / this.h) * 2;
    const a = aplicar(this.inv, nx, ny, -1), b = aplicar(this.inv, nx, ny, 1);
    const o = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], q = [b[0] / b[3] - o[0], b[1] / b[3] - o[1], b[2] / b[3] - o[2]];
    const l = Math.hypot(...q);
    return { o: this.ojo, d: q.map((v) => v / l) };
  }
  /** Punto del terreno bajo un píxel. */
  tocar(px, py) {
    const { o, d } = this.rayo(px, py);
    if (d[2] > -0.004) return null;
    let t = (this.suelo(this.x, this.y) - o[2]) / d[2];
    for (let i = 0; i < 6; i++) t = (this.suelo(o[0] + d[0] * t, o[1] + d[1] * t) - o[2]) / d[2];
    return t > 0 && t < 60000 ? [o[0] + d[0] * t, o[1] + d[1] * t] : null;
  }
  /** Acerca al punto que está bajo el cursor. */
  acercar(f, px, py) {
    const a = px == null ? null : this.tocar(px, py);
    this.parar();
    const antes = this.dist;
    this.dist = lim(this.dist * f, LIMITES.min, LIMITES.max);
    if (a) {
      const k = this.dist / antes;
      const l = Math.hypot(a[0] - this.x, a[1] - this.y), tope = this.dist * 6;
      const q = l > tope ? tope / l : 1;
      this.x += (a[0] - this.x) * q * (1 - k); this.y += (a[1] - this.y) * q * (1 - k);
    }
    this.acotar();
  }
}
