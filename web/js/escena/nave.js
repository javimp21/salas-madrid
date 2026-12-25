// Navegación a pie: suelos con cota, obstáculos con altura, deslizamiento en paredes y rutas al tocar.
const R = .23, CELDA = .25, ESCALON = .42;
const dentro = (z, x, y) => {
  if (z.r) return x >= z.r[0] && x <= z.r[2] && y >= z.r[1] && y <= z.r[3];
  if (z.c) { const d = Math.hypot(x - z.c[0], y - z.c[1]); return d <= z.c[2] && d >= (z.c[3] || 0); }
  let q = false; for (let i = 0, j = z.p.length - 1; i < z.p.length; j = i++) { const [a, b] = z.p[i], [c, d] = z.p[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) q = !q; } return q;
};
export class Nave {
  constructor({ zonas, obst }) { this.zonas = zonas; this.obst = obst.map((o) => (o.r ? o : { ...o, c: Math.cos(o.g || 0), s: Math.sin(o.g || 0) })); this.cache = new Map(); }
  /** Cota del suelo más alto alcanzable desde zRef, o null fuera de la sala. */
  suelo(x, y, zRef = 0) { let m = null; for (const z of this.zonas) if (dentro(z, x, y)) { const c = typeof z.z === 'function' ? z.z(x, y) : z.z || 0; if (c <= zRef + ESCALON && (m === null || c > m)) m = c; } return m; }
  choca(x, y, z, r = R) { for (const o of this.obst) { if (o.z0 > z + 1.6 || o.z1 < z + .3) continue; const dx = x - o.x, dy = y - o.y; if (o.r) { if (dx * dx + dy * dy < (o.r + r) ** 2) return true; continue; } const a = Math.abs(dx * o.c + dy * o.s) - o.w / 2, b = Math.abs(-dx * o.s + dy * o.c) - o.d / 2; if (a < r && b < r && (a < 0 || b < 0 || a * a + b * b < r * r)) return true; } return false; }
  /** Devuelve la cota si se puede estar de pie ahí sin asomar fuera del suelo. */
  libre(x, y, zRef) {
    const z = this.suelo(x, y, zRef); if (z === null || z < zRef - ESCALON || this.choca(x, y, z)) return null;
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4, s = this.suelo(x + Math.cos(t) * R, y + Math.sin(t) * R, z); if (s === null || Math.abs(s - z) > ESCALON) return null; } return z;
  }
  mover(p, dx, dy) {
    const L = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(L / .06)); let { x, y, z } = p;
    for (let i = 0; i < n; i++) { const a = dx / n, b = dy / n; let q = this.libre(x + a, y + b, z); if (q !== null) { x += a; y += b; z = q; continue; } q = this.libre(x + a, y, z); if (q !== null) { x += a; z = q; continue; } q = this.libre(x, y + b, z); if (q !== null) { y += b; z = q; continue; } break; }
    return { x, y, z };
  }
  /** Punto libre más próximo, en espiral. */
  cerca(x, y, zRef = 0, tope = 14) { let q = this.libre(x, y, zRef); if (q !== null) return { x, y, z: q }; for (let r = .15; r < tope; r += .15) { const n = Math.max(8, Math.round(r * 24)); for (let i = 0; i < n; i++) { const t = i / n * 6.2832, a = x + Math.cos(t) * r, b = y + Math.sin(t) * r; q = this.libre(a, b, zRef); if (q !== null) return { x: a, y: b, z: q }; } } return null; }
  /** Suelo bajo un rayo; se detiene ante muebles y paredes. */
  tocar(o, d, zPie) {
    let u = null; for (let t = .2; t < 60; t += .04) {
      const x = o[0] + d[0] * t, y = o[1] + d[1] * t, h = o[2] + d[2] * t, s = this.suelo(x, y, Math.max(h, zPie) + .1);
      if (s === null) { if (u && h < zPie + 3.4) return this.cerca(u[0], u[1], u[2], 2.5); if (h < -1) return null; continue; }
      if (h <= s + .02) return this.cerca(x, y, s, 2.5);
      for (const q of this.obst) { if (h < q.z0 || h > q.z1) continue; const dx = x - q.x, dy = y - q.y; if (q.r ? dx * dx + dy * dy < q.r * q.r : Math.abs(dx * q.c + dy * q.s) < q.w / 2 && Math.abs(-dx * q.s + dy * q.c) < q.d / 2) return u ? this.cerca(u[0], u[1], u[2], 2.5) : null; }
      u = [x, y, s];
    } return null;
  }
  /** ¿Se ve el punto b desde a sin muebles en medio? */
  despejado(a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / .08); for (let i = 1; i < n - 1; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, h = a[2] + (b[2] - a[2]) * t; for (const q of this.obst) { if (h < q.z0 || h > q.z1 || q.paso) continue; const dx = x - q.x, dy = y - q.y; if (q.r ? dx * dx + dy * dy < q.r * q.r : Math.abs(dx * q.c + dy * q.s) < q.w / 2 && Math.abs(-dx * q.s + dy * q.c) < q.d / 2) return false; } } return true; }
  ruta(a, b) {
    const k = (i, j, z) => `${i},${j},${Math.round(z / .5)}`, I = (v) => Math.round(v / CELDA), ini = [I(a.x), I(a.y)], fin = [I(b.x), I(b.y)], ab = [{ i: ini[0], j: ini[1], z: a.z, g: 0, f: 0, p: null }], g = new Map([[k(ini[0], ini[1], a.z), 0]]); let pasos = 0;
    const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    while (ab.length && pasos++ < 9000) {
      let m = 0; for (let q = 1; q < ab.length; q++) if (ab[q].f < ab[m].f) m = q; const n = ab.splice(m, 1)[0];
      if (Math.abs(n.i - fin[0]) <= 1 && Math.abs(n.j - fin[1]) <= 1 && Math.abs(n.z - b.z) < .6) { const r = [b]; for (let q = n; q.p; q = q.p) r.unshift({ x: q.i * CELDA, y: q.j * CELDA, z: q.z }); return this.alisar(a, r); }
      for (const [dx, dy] of D) { const i = n.i + dx, j = n.j + dy, c = `${i},${j},${Math.round(n.z * 4)}`; let z = this.cache.get(c); if (z === undefined) { z = this.libre(i * CELDA, j * CELDA, n.z); this.cache.set(c, z); } if (z === null) continue; const q = k(i, j, z), c2 = n.g + Math.hypot(dx, dy); if (c2 < (g.get(q) ?? 1e9)) { g.set(q, c2); ab.push({ i, j, z, g: c2, f: c2 + Math.hypot(i - fin[0], j - fin[1]) + Math.abs(z - b.z) * 2, p: n }); } }
    } return null;
  }
  recto(a, b) { const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / .1); let z = a.z; for (let i = 1; i <= n; i++) { z = this.libre(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, z); if (z === null) return false; } return Math.abs(z - b.z) < .3; }
  alisar(a, r) { const o = []; let p = a, i = 0; while (i < r.length) { let j = r.length - 1; while (j > i && !this.recto(p, r[j])) j--; o.push(r[j]); p = r[j]; i = j + 1; } return o; }
}
