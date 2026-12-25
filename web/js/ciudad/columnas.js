// Columnas de enteros guardadas como diferencias en zigzag y en planos de bytes (tools/prep/geo.py).
export function columna(u8, desde, n, bits = 16) {
  const p = bits / 8, sale = bits > 16 ? new Uint32Array(n) : new Int16Array(n), mascara = 2 ** bits - 1; let v = 0;
  for (let i = 0; i < n; i++) {
    let z = u8[desde + i] | (u8[desde + n + i] << 8); if (p > 2) z |= u8[desde + 2 * n + i] << 16;
    v = (v + ((z >>> 1) ^ -(z & 1))) & mascara; sale[i] = v;
  }
  return sale;
}
/** Azar repetible: la ciudad es la misma en cada visita. */
export function azar(semilla) { let s = semilla >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const origen = (info, celda) => { const [x0, y0, nx] = info.rejilla, t = info.celda; return [x0 + (celda % nx + .5) * t, y0 + (Math.floor(celda / nx) + .5) * t]; };

/** x, y, cota, ancho y marcas de cada punto de calle, 8 bytes por punto. */
export function leerCalles(buf, info, suelo) {
  const u8 = new Uint8Array(buf), n = u8.length / 6, x = columna(u8, 0, n), y = columna(u8, 2 * n, n), sale = new ArrayBuffer(n * 8), s = new Int16Array(sale), b = new Uint8Array(sale); let i = 0;
  for (const c of info.calles.celdas) { const [ox, oy] = origen(info, c.celda); for (const f = i + c.n; i < f; i++) { s[i * 4] = x[i]; s[i * 4 + 1] = y[i]; s[i * 4 + 2] = Math.round(suelo(ox + x[i] * .05, oy + y[i] * .05) * 10); b[i * 8 + 6] = u8[4 * n + i]; b[i * 8 + 7] = u8[5 * n + i]; } }
  return sale;
}
/** x, y (5 cm), cota, altura y tono de cada árbol, barajados dentro de su celda: dibujar menos aclara por igual. */
export function leerArboles(buf, info, suelo) {
  const u8 = new Uint8Array(buf), n = u8.length / 4, x = columna(u8, 0, n), y = columna(u8, 2 * n, n), sale = new ArrayBuffer(n * 8), s = new Int16Array(sale), b = new Uint8Array(sale), r = azar(11); let d = 0;
  for (const c of info.arboles.celdas) {
    const [ox, oy] = origen(info, c.celda), k = Uint32Array.from({ length: c.n }, (_, i) => d + i);
    for (let i = c.n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = k[i]; k[i] = k[j]; k[j] = t; }
    for (let i = 0; i < c.n; i++) { const o = d + i, q = k[i]; s[o * 4] = x[q] * 5; s[o * 4 + 1] = y[q] * 5; s[o * 4 + 2] = Math.round(suelo(ox + x[q] / 4, oy + y[q] / 4) * 10); b[o * 8 + 6] = Math.max(35, Math.min(150, 78 + (r() + r() + r() + r() - 2) * 35)); b[o * 8 + 7] = r() * 256; }
    d += c.n;
  }
  return sale;
}
export function leerFarolas(buf, suelo) {
  const u8 = new Uint8Array(buf), n = u8.length / 4, x = columna(u8, 0, n), y = columna(u8, 2 * n, n), s = new Int16Array(n * 4), r = azar(3);
  for (let i = 0; i < n; i++) { s[i * 4] = x[i]; s[i * 4 + 1] = y[i]; s[i * 4 + 2] = Math.round(suelo(x[i] * .2, y[i] * .2) * 10); s[i * 4 + 3] = r() * 65536 - 32768; }
  return s.buffer;
}
