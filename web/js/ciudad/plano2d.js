// Alternativa sin WebGL: el mismo Madrid en Canvas, con reloj, Metro y salas.
import { descargar, ajustar } from '../gl/motor.js';
import { atmosfera } from './atmosfera.js';
import { leerCalles } from './columnas.js';

export class Plano2D {
  constructor(lienzo, camara, { alPintar, alProgreso } = {}) { Object.assign(this, { lienzo, camara, alPintar, alProgreso }); this.plano = true; this.sucio = true; this.vivo = true; this.sol = { azimut: 240, altura: 1 }; this.minuto = 1060; }
  async cargar(info, relieve) {
    this.info = info; this.rel = relieve; this.arrancar();
    const b = leerCalles(await descargar('datos/ciudad/calles.bin.gz'), info, () => 0);
    const s = new Int16Array(b), u = new Uint8Array(b); let d = 0;
    this.calles = info.calles.celdas.map(({ celda, n }) => {
      const [x0, y0, nx] = info.rejilla, t = info.celda, o = [x0 + (celda % nx + .5) * t, y0 + (Math.floor(celda / nx) + .5) * t];
      const grupos = new Map(); let ini = true, g = null;
      for (let i = 0; i < n; i++, d++) { const w = u[d * 8 + 6], fl = u[d * 8 + 7]; if (ini) { g = grupos.get(w) || grupos.set(w, new Path2D()).get(w); } const x = o[0] + s[d * 4] * .05, y = o[1] + s[d * 4 + 1] * .05; ini ? g.moveTo(x, y) : g.lineTo(x, y); ini = !!(fl & 1); }
      return { o, grupos: [...grupos].sort((a, b) => a[0] - b[0]) };
    });
    this.alProgreso?.('calles'); this.pedir();
    const im = new Image(); im.src = 'datos/ciudad/capas-m.webp'; await im.decode().catch(() => {});
    if (im.naturalWidth) { // parques y agua, sin el canal de alumbrado
      const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 1024, 1024);
      const p = x.getImageData(0, 0, 1024, 1024); for (let i = 0; i < p.data.length; i += 4) { const g = p.data[i + 1], a = p.data[i + 2]; p.data.set(a > 90 ? [58, 96, 122, a] : [70, 104, 66, g * .55], i); }
      x.putImageData(p, 0, 0); this.fondo = c; this.pedir();
    }
  }
  luz(sol, minuto) { this.sol = sol; this.minuto = minuto; this.pedir(); }
  arrancar() { this.vivo = true; this.pedir(); }
  detener() { this.vivo = false; cancelAnimationFrame(this.r); this.r = 0; }
  mover() { this.pedir(); }
  pedir() { this.sucio = true; if (!this.r && this.vivo) this.r = requestAnimationFrame((t) => { this.r = 0; const v = this.camara.avanzar(t); if (this.vivo) this.pintar(); if (v) this.pedir(); }); }
  pintar() {
    const { camara: c, lienzo } = this, t = ajustar(lienzo), g = lienzo.getContext('2d');
    c.incl = 0; c.calcular(t.cw, t.ch);
    const n = atmosfera(this.sol).noche, mez = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * n)).join()})`;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = mez([190, 176, 158], [13, 18, 29]); g.fillRect(0, 0, t.w, t.h);
    const e = t.h / 2 / Math.tan(.349) / c.dist, r = c.rumbo * Math.PI / 180, m = c.margen;
    const cx = (t.cw + m.izq - m.der) / 2 * t.k, cy = (t.ch + m.arr - m.aba) / 2 * t.k;
    g.translate(cx, cy); g.rotate(-r); g.scale(e, -e); g.translate(-c.x, -c.y);
    const [x0, y0, nx, ny] = this.info.rejilla, L = nx * this.info.celda;
    if (this.fondo) { g.save(); g.translate(x0, y0 + ny * this.info.celda); g.scale(1, -1); g.globalAlpha = 1 - n * .45; g.drawImage(this.fondo, 0, 0, L, L); g.restore(); }
    const rad = Math.hypot(t.w, t.h) / 2 / e + 900; g.lineCap = g.lineJoin = 'round';
    for (const k of this.calles || []) {
      if (Math.hypot(k.o[0] - c.x, k.o[1] - c.y) > rad) continue;
      for (const [w, p] of k.grupos) { if (w * e < 7) continue; g.lineWidth = Math.max(w * .1, 1.1 / e); g.strokeStyle = w > 80 ? mez([252, 240, 218], [150, 98, 54]) : mez([226, 214, 196], [58, 52, 58]); g.stroke(p); }
    }
    this.alPintar?.(true);
  }
}
