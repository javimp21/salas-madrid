// Constructor de geometría de las salas. Unidades en metros: x derecha, y fondo, z arriba.
// Cada vértice ocupa 32 bytes: posición, coordenadas en metros, normal, tinte y parámetros del material.
import { RAD } from '../gl/mat.js';

export const M = { LISO: 0, TABLAS: 1, LADRILLO: 2, HORMIGON: 3, METAL: 4, TELA: 5, AZULEJO: 6, PULIDO: 7, LUZ: 8, ATLAS: 9, TARIMA: 10, ASFALTO: 11, ACERA: 12, PERSIANA: 13, HOJA: 14, MOQUETA: 15, TOLDO: 16, REVOCO: 17, CORTINA: 18, ONDAS: 19, VENTANA: 20, REJA: 21, VIDRIO: 22, ROTULO: 23, BOTELLA: 24, TERRAZO: 25, PIEDRA: 26, PERFORADO: 27, CORTEZA: 28, BUTACA: 29, PANTALLA: 30, TIERRA: 31, CHAPA: 32, INTERIOR: 33 };

const hex = new Map();
const rgb = (c) => { if (Array.isArray(c)) return c; let v = hex.get(c); if (!v) { const n = parseInt(c.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; hex.set(c, v); } return v; };
/** Material: tipo, color, rugosidad 0–1, emisión 0–25, metal 0–1, escala libre 0–1. */
export const mat = (tipo, color = '#ffffff', { r = .7, e = 0, m = 0, k = .5, n = false } = {}) => ({ d: n ? 255 : 0, t: tipo, c: rgb(color), r: Math.round(r * 255), e: Math.min(255, Math.round(Math.sqrt(e / 25) * 255)), m: Math.round(m * 255), k: Math.round(k * 255), v: tipo === M.VIDRIO });

const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const comp = (a, b) => { const o = new Array(12); for (let c = 0; c < 4; c++) for (let f = 0; f < 3; f++) o[c * 3 + f] = a[f] * b[c * 3] + a[3 + f] * b[c * 3 + 1] + a[6 + f] * b[c * 3 + 2] + (c === 3 ? a[9 + f] : 0); return o; };

export class Malla {
  constructor(tope = 90000) { this.reservar(tope); this.n = 0; this.solidos = []; this.vidrios = []; this.T = ID; this.cajas = []; }
  reservar(n) {
    const b = new ArrayBuffer(n * 32);
    if (this.b) new Uint8Array(b).set(new Uint8Array(this.b));
    this.b = b; this.f = new Float32Array(b); this.i8 = new Int8Array(b); this.u8 = new Uint8Array(b); this.tope = n;
  }
  /** Ejecuta f con un sistema de referencia propio. g gira en planta, i inclina sobre x, a alabea sobre y. */
  en({ x = 0, y = 0, z = 0, g = 0, i = 0, a = 0, s = 1, sx = 1 }, f) {
    const cg = Math.cos(g * RAD), sg = Math.sin(g * RAD), ci = Math.cos(i * RAD), si = Math.sin(i * RAD), ca = Math.cos(a * RAD), sa = Math.sin(a * RAD);
    const rx = [ca, 0, -sa], ry = [0, 1, 0], rz = [sa, 0, ca]; // alabeo
    const q = ([X, Y, Z]) => { const Y2 = Y * ci - Z * si, Z2 = Y * si + Z * ci; return [X * cg - Y2 * sg, X * sg + Y2 * cg, Z2]; };
    const A = q(rx).map((v) => v * s * sx), B = q(ry).map((v) => v * s), C = q(rz).map((v) => v * s);
    const antes = this.T; this.T = comp(antes, [...A, ...B, ...C, x, y, z]);
    const r = f(this); this.T = antes; return r;
  }
  aMundo(x, y, z) { const t = this.T; return [t[0] * x + t[3] * y + t[6] * z + t[9], t[1] * x + t[4] * y + t[7] * z + t[10], t[2] * x + t[5] * y + t[8] * z + t[11]]; }
  dir(x, y, z) { const t = this.T, a = t[0] * x + t[3] * y + t[6] * z, b = t[1] * x + t[4] * y + t[7] * z, c = t[2] * x + t[5] * y + t[8] * z, l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; }
  v(x, y, z, u, w, nx, ny, nz, m) {
    if (this.n >= this.tope) this.reservar(this.tope * 2);
    const k = this.n * 8, o = this.n * 32, t = this.T;
    this.f[k] = t[0] * x + t[3] * y + t[6] * z + t[9]; this.f[k + 1] = t[1] * x + t[4] * y + t[7] * z + t[10]; this.f[k + 2] = t[2] * x + t[5] * y + t[8] * z + t[11];
    this.f[k + 3] = u; this.f[k + 4] = w;
    const a = t[0] * nx + t[3] * ny + t[6] * nz, b = t[1] * nx + t[4] * ny + t[7] * nz, c = t[2] * nx + t[5] * ny + t[8] * nz, l = 127 / (Math.hypot(a, b, c) || 1);
    this.i8[o + 20] = a * l; this.i8[o + 21] = b * l; this.i8[o + 22] = c * l; this.u8[o + 23] = m.t;
    this.u8[o + 24] = m.c[0]; this.u8[o + 25] = m.c[1]; this.u8[o + 26] = m.c[2]; this.u8[o + 27] = m.k;
    this.u8[o + 28] = m.r; this.u8[o + 29] = m.m; this.u8[o + 30] = m.e; this.u8[o + 31] = m.d || 0;
    return this.n++;
  }
  tri(a, b, c, m) { (m.v ? this.vidrios : this.solidos).push(a, b, c); }
  /** Cuadrilátero desde p con lados u y v (vectores). La normal es u × v. uv: [u0,v0,u1,v1] o metros. */
  placa(p, u, v, m, uv) {
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...u), H = Math.hypot(...v);
    const [a, b, c, d] = uv || [0, 0, L, H];
    const i = [[0, 0, a, b], [1, 0, c, b], [1, 1, c, d], [0, 1, a, d]].map(([s, t, U, W]) => this.v(p[0] + u[0] * s + v[0] * t, p[1] + u[1] * s + v[1] * t, p[2] + u[2] * s + v[2] * t, U, W, ...n, m));
    this.tri(i[0], i[1], i[2], m); this.tri(i[0], i[2], i[3], m);
  }
  /** Caja centrada en planta con base en z. caras: subconjunto de «xXyYzZ». */
  caja(x, y, z, w, d, h, m, caras = 'xXyYzZ') {
    const a = x - w / 2, b = x + w / 2, c = y - d / 2, e = y + d / 2, t = z + h, q = (p, u, v, U, V) => this.placa(p, u, v, m, [U, V, U + Math.hypot(...u), V + Math.hypot(...v)]);
    if (caras.includes('y')) q([a, c, z], [w, 0, 0], [0, 0, h], a, z);
    if (caras.includes('Y')) q([b, e, z], [-w, 0, 0], [0, 0, h], -b, z);
    if (caras.includes('X')) q([b, c, z], [0, d, 0], [0, 0, h], c, z);
    if (caras.includes('x')) q([a, e, z], [0, -d, 0], [0, 0, h], -e, z);
    if (caras.includes('Z')) q([a, c, t], [w, 0, 0], [0, d, 0], a, c);
    if (caras.includes('z')) q([a, e, z], [w, 0, 0], [0, -d, 0], a, -e);
  }
  /** Sólido de revolución: perfil [[radio, z], …] de abajo arriba. */
  torno(x, y, z, perfil, m, { n = 16, de = 0, a = 360, liso = true } = {}) {
    const paso = (a - de) / n * RAD; let arco = 0;
    for (let k = 0; k < perfil.length - 1; k++) {
      const [r0, z0] = perfil[k], [r1, z1] = perfil[k + 1], l = Math.hypot(r1 - r0, z1 - z0) || 1e-6, nr = (z1 - z0) / l, nz = -(r1 - r0) / l, R = Math.max(r0, r1);
      const f = []; for (let i = 0; i <= n; i++) {
        const t = de * RAD + paso * i, c = Math.cos(t), s = Math.sin(t);
        if (liso) f.push(this.v(x + c * r0, y + s * r0, z + z0, t * R, arco, c * nr, s * nr, nz, m), this.v(x + c * r1, y + s * r1, z + z1, t * R, arco + l, c * nr, s * nr, nz, m));
        else if (i < n) { const c2 = Math.cos(t + paso), s2 = Math.sin(t + paso), cm = Math.cos(t + paso / 2), sm = Math.sin(t + paso / 2); const q = [[c, s, r0, z0, 0, 0], [c2, s2, r0, z0, 1, 0], [c2, s2, r1, z1, 1, 1], [c, s, r1, z1, 0, 1]].map(([C, S, r, h, U, W]) => this.v(x + C * r, y + S * r, z + h, (i + U) * paso * R, arco + W * l, cm * nr, sm * nr, nz, m)); this.tri(q[0], q[1], q[2], m); this.tri(q[0], q[2], q[3], m); }
      }
      if (liso) for (let i = 0; i < n; i++) { const o = i * 2; this.tri(f[o], f[o + 2], f[o + 3], m); this.tri(f[o], f[o + 3], f[o + 1], m); }
      arco += l;
    }
  }
  cil(x, y, z, r, h, m, { n = 14, r2 = r, tapa = true, base = false, liso = true } = {}) { this.torno(x, y, z, [[r, 0], [r2, h]], m, { n, liso }); if (tapa) this.disco(x, y, z + h, r2, m, n); if (base) this.disco(x, y, z, r, m, n, true); }
  disco(x, y, z, r, m, n = 16, abajo = false, r0 = 0) {
    const s = abajo ? -1 : 1, f = [];
    for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, c = Math.cos(t), q = Math.sin(t); f.push(this.v(x + c * r0, y + q * r0, z, x + c * r0, y + q * r0, 0, 0, s, m), this.v(x + c * r, y + q * r, z, x + c * r, y + q * r, 0, 0, s, m)); }
    for (let i = 0; i < n; i++) { const o = i * 2; if (abajo) { this.tri(f[o], f[o + 3], f[o + 1], m); this.tri(f[o], f[o + 2], f[o + 3], m); } else { this.tri(f[o], f[o + 1], f[o + 3], m); this.tri(f[o], f[o + 3], f[o + 2], m); } }
  }
  esfera(x, y, z, r, m, { n = 12, k = 1, de = -90, a = 90 } = {}) { const p = []; for (let i = 0; i <= n / 2; i++) { const t = (de + (a - de) * i / (n / 2)) * RAD; p.push([Math.max(1e-4, Math.cos(t) * r), Math.sin(t) * r * k]); } this.torno(x, y, z, p, m, { n }); }
  /** Tubo que sigue una lista de puntos; con r a partir de cuatro lados. */
  tubo(pts, r, m, { n = 6, cerrado = false } = {}) {
    const P = cerrado ? [...pts, pts[0]] : pts; let ant = null, l = 0;
    for (let k = 0; k < P.length; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], ini = cerrado && (k === 0 || k === P.length - 1);
      let d = ini ? [pts[1][0] - pts.at(-1)[0], pts[1][1] - pts.at(-1)[1], pts[1][2] - pts.at(-1)[2]] : [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(...d) || 1; d = d.map((v) => v / L);
      const s = Math.abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; let e = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]]; const q = Math.hypot(...e) || 1; e = e.map((v) => v / q);
      const g = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
      if (k) l += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]);
      const fila = []; for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, c = Math.cos(t), w = Math.sin(t), N = [e[0] * c + g[0] * w, e[1] * c + g[1] * w, e[2] * c + g[2] * w]; fila.push(this.v(P[k][0] + N[0] * r, P[k][1] + N[1] * r, P[k][2] + N[2] * r, t * r, l, ...N, m)); }
      if (ant) for (let i = 0; i < n; i++) { this.tri(ant[i], fila[i], fila[i + 1], m); this.tri(ant[i], fila[i + 1], ant[i + 1], m); }
      ant = fila;
    }
  }
  barra(a, b, r, m, n = 5) { this.tubo([a, b], r, m, { n }); }
  /** Celosía entre dos puntos: cordones y diagonales. */
  celosia(a, b, canto, m, { r = .025, paso = canto * 1.4, ancho = canto } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (!(L > .05 && paso > .05)) return; const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], s = [-d[1], d[0], 0], ls = Math.hypot(...s) || 1, S = s.map((v) => v / ls * ancho / 2);
    const q = (t, l, h) => [a[0] + d[0] * t + S[0] * l, a[1] + d[1] * t + S[1] * l, a[2] + d[2] * t + h];
    const C = ancho ? [[-1, 0], [1, 0], [-1, canto], [1, canto]] : [[0, 0], [0, canto]];
    for (const [l, h] of C) this.barra(q(0, l, h), q(L, l, h), r, m, 4);
    const n = Math.max(1, Math.round(L / paso)), p = L / n;
    for (let i = 0; i < n; i++) for (const l of ancho ? [-1, 1] : [0]) { const u = i % 2; this.barra(q(i * p, l, u ? canto : 0), q((i + 1) * p, l, u ? 0 : canto), r * .7, m, 3); if (ancho && l > 0) this.barra(q(i * p, -1, 0), q(i * p, 1, 0), r * .6, m, 3); }
  }
  /** Pared con huecos: origen, dirección u en planta, ancho y alto; huecos {x,z,w,h,p}. La cara visible mira a u × z. */
  muro(o, u, W, H, m, huecos = [], { canto = m, prof = .2, z0 = 0 } = {}) {
    const X = [...new Set([0, W, ...huecos.flatMap((q) => [q.x, q.x + q.w])])].filter((v) => v >= 0 && v <= W).sort((a, b) => a - b), N = [u[1], -u[0], 0], P = (x, z, d = 0) => [o[0] + u[0] * x - N[0] * d, o[1] + u[1] * x - N[1] * d, o[2] + z];
    for (let i = 0; i < X.length - 1; i++) {
      const a = X[i], b = X[i + 1], c = (a + b) / 2, col = huecos.filter((q) => q.x < c && q.x + q.w > c).sort((p, q) => p.z - q.z); let z = 0;
      const pon = (z1) => { if (z1 - z > 1e-4) this.placa(P(a, z), [u[0] * (b - a), u[1] * (b - a), 0], [0, 0, z1 - z], m, [a, z + z0, b, z1 + z0]); };
      for (const q of col) { pon(q.z); z = q.z + q.h; } pon(H);
    }
    for (const q of huecos) {
      const d = q.p ?? prof, D = [-N[0] * d, -N[1] * d, 0], Z = [0, 0, q.h], w = [u[0] * q.w, u[1] * q.w, 0];
      this.placa(P(q.x, q.z), D, Z, canto); this.placa(P(q.x + q.w, q.z, d), D.map((v) => -v), Z, canto);
      this.placa(P(q.x, q.z + q.h), D, w, canto); if (q.z > .02) this.placa(P(q.x, q.z), w, D, canto);
    }
  }
  /** Polígono horizontal convexo o cóncavo sencillo (abanico desde su centro). */
  losa(poly, z, m, abajo = false) {
    const c = poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]), s = abajo ? -1 : 1;
    const k = this.v(c[0], c[1], z, c[0], c[1], 0, 0, s, m), f = poly.map((p) => this.v(p[0], p[1], z, p[0], p[1], 0, 0, s, m));
    f.forEach((a, i) => { const b = f[(i + 1) % f.length]; if (abajo) this.tri(k, b, a, m); else this.tri(k, a, b, m); });
  }
  /** Rejilla deformada: f(s,t) → [x,y,z]; normales por diferencias. */
  tejido(ns, nt, f, m, [U, V] = [1, 1]) {
    const e = 1e-3, id = [];
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) {
      const s = i / ns, t = j / nt, p = f(s, t), a = f(Math.min(1, s + e), t), a0 = f(Math.max(0, s - e), t), b = f(s, Math.min(1, t + e)), b0 = f(s, Math.max(0, t - e));
      const u = [a[0] - a0[0], a[1] - a0[1], a[2] - a0[2]], w = [b[0] - b0[0], b[1] - b0[1], b[2] - b0[2]];
      id.push(this.v(...p, s * U, t * V, u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0], m));
    }
    const q = ns + 1; for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const o = j * q + i; this.tri(id[o], id[o + 1], id[o + q + 1], m); this.tri(id[o], id[o + q + 1], id[o + q], m); }
  }
  /** Volumen simplificado para la versión CSS 3D. */
  esencial(x, y, z, w, d, h, color, extra) { this.cajas.push({ x, y, z, w, d, h, color, ...extra }); }
  datos() {
    const indices = new Uint32Array(this.solidos.length + this.vidrios.length);
    indices.set(this.solidos); indices.set(this.vidrios, this.solidos.length);
    return { vertices: new Uint8Array(this.b, 0, this.n * 32), indices, nSolidos: this.solidos.length, nVidrios: this.vidrios.length };
  }
}

/** Atlas de textos y dibujos de una escena. Los dibujos se hacen después de cargar las fuentes. */
export class Atlas {
  constructor(lado = 2048) { this.c = document.createElement('canvas'); this.c.width = lado; this.c.height = lado; this.g = this.c.getContext('2d'); this.g.fillStyle = '#000'; this.x = 2; this.y = 2; this.f = 0; this.lado = lado; }
  /** Reserva w×h píxeles y dibuja; devuelve uv [u0,v0,u1,v1] listo para placa(). */
  poner(w, h, dibuja) {
    if (this.x + w + 2 > this.lado) { this.x = 2; this.y += this.f + 4; this.f = 0; }
    if (this.y + h + 2 > this.lado) { console.warn('Atlas lleno'); return [0, 0, .001, .001]; }
    const g = this.g; g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); dibuja(g, w, h); g.restore();
    const L = this.lado, r = [(this.x + .5) / L, (this.y + h - .5) / L, (this.x + w - .5) / L, (this.y + .5) / L];
    this.x += w + 4; this.f = Math.max(this.f, h); return r;
  }
}
