// Descomprime y prepara las celdas fuera del hilo principal.
import { columna } from './columnas.js';
async function bajar(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
function celda(buf, desde) {
  const dv = new DataView(buf, desde);
  if (dv.getUint32(0, false) !== 0x45444933) throw new Error('Celda de edificios no reconocida');
  const n = dv.getUint32(4, true), ni = dv.getUint32(8, true), o = [dv.getFloat32(12, true), dv.getFloat32(16, true)];
  const u8 = new Uint8Array(buf, desde + 20);
  const sale = new Uint8Array(n * 12), s16 = new Uint16Array(sale.buffer);
  let p = 0;
  for (let campo = 0; campo < 5; campo++, p += 2 * n) { const v = columna(u8, p, n); for (let i = 0; i < n; i++) s16[i * 6 + campo] = v[i]; }
  for (let i = 0; i < n; i++) { sale[i * 12 + 10] = u8[p + i]; sale[i * 12 + 11] = u8[p + n + i]; }
  const ind = columna(u8, p + 2 * n, ni, 24);
  const z = new Int16Array(sale.buffer); let alto = 0;
  for (let i = 0; i < n; i++) alto = Math.max(alto, z[i * 6 + 3]);
  return { n, o, puntos: sale.buffer, indices: ind.buffer, ni, alto: alto / 10 };
}
onmessage = async ({ data: { id, url, celdas } }) => {
  try {
    const buf = await bajar(url);
    const lista = [];
    let d = 0;
    for (const c of celdas || [{ celda: -1, bytes: buf.byteLength }]) { lista.push({ celda: c.celda, ...celda(buf, d) }); d += c.bytes; }
    postMessage({ id, lista }, lista.flatMap((l) => [l.puntos, l.indices]));
  } catch (e) { postMessage({ id, error: String(e.message || e) }); }
};
