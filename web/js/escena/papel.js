// El cartel pegado a la pared: papel dibujado en canvas y programación accesible en la misma perspectiva.
import { h, externo } from '../nucleo/dom.js';
import { fechaLarga as fechaDe, hora } from '../dominio/tiempo.js';
import { azar } from '../gl/mat.js';

export const HOJA = [480, 720];
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
// papel, tinta principal, segunda tinta, motivo
const E = {
  sol: ['#f0dfbd', '#2b1a1c', '#c23a22', 'sol'], clamores: ['#efe3cb', '#2a1830', '#a5355f', 'piano'], palma: ['#eadfc3', '#1f3528', '#b5472c', 'hojas'], libertad: ['#f0e6d0', '#26304a', '#9a3b2a', 'pluma'], funhouse: ['#ead9b2', '#1d1a1a', '#b3271f', 'casete'],
  honky: ['#ecdcb8', '#2c2018', '#b4552a', 'disco'], siroco: ['#dfe4e2', '#122a46', '#1f7f97', 'globo'], moby: ['#e3e4db', '#15304a', '#b2452f', 'ballena'], riviera: ['#efe3c8', '#1c2f4a', '#c8482c', 'palmera'], arena: ['#e9e8e2', '#16233f', '#2a63b8', 'estrella'],
  tempo: ['#eddfc4', '#33251c', '#a8612a', 'metronomo'], wurlitzer: ['#ead6b4', '#1f1719', '#b8242a', 'gramola'], barracudas: ['#dfe2d4', '#16282d', '#1c8583', 'pez'], cadavra: ['#dcdde0', '#1a1a26', '#4d63a8', 'calavera'],
};
const MUNI = ['#ecebe1', '#1d2f45', '#2f6f86', 'atril'];
export const estilo = (s) => E[s.id] || MUNI;

const MOT = {
  palmera(g) { g.beginPath(); g.moveTo(46, 92); g.quadraticCurveTo(42, 60, 54, 38); g.lineTo(60, 40); g.quadraticCurveTo(52, 62, 56, 92); g.fill(); for (const [a, b, c, d] of [[20, 24, 4, 46], [34, 8, 10, 14], [60, 4, 62, 2], [84, 10, 100, 18], [96, 28, 104, 52]]) { g.beginPath(); g.moveTo(57, 38); g.quadraticCurveTo(a, b, c, d); g.quadraticCurveTo((a + 57) / 2, (b + 38) / 2 + 9, 57, 42); g.fill(); } g.globalCompositeOperation = 'destination-over'; g.fillStyle = g.t2; g.beginPath(); g.arc(56, 48, 38, 0, 7); g.fill(); },
  sol(g) { g.fillStyle = g.t2; g.beginPath(); for (let i = 0; i < 32; i++) { const r = i % 2 ? 30 : 48, t = i / 32 * 6.283; g.lineTo(54 + Math.cos(t) * r, 50 + Math.sin(t) * r); } g.fill(); g.fillStyle = g.papel; g.beginPath(); g.arc(54, 50, 23, 0, 7); g.fill(); g.fillStyle = g.t1; g.beginPath(); g.arc(54, 50, 18, 0, 7); g.fill(); },
  globo(g) { g.fillStyle = g.t2; g.beginPath(); g.arc(54, 40, 36, 0, 7); g.fill(); g.strokeStyle = g.papel; g.lineWidth = 3; for (const k of [.35, .75]) { g.beginPath(); g.ellipse(54, 40, 36 * k, 36, 0, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(18, 40); g.lineTo(90, 40); g.stroke(); g.fillStyle = g.t1; g.fillRect(44, 84, 20, 13); g.lineWidth = 2; g.strokeStyle = g.t1; g.beginPath(); g.moveTo(34, 70); g.lineTo(46, 85); g.moveTo(74, 70); g.lineTo(62, 85); g.stroke(); },
  ballena(g) { g.fillStyle = g.t1; g.beginPath(); g.moveTo(6, 54); g.bezierCurveTo(10, 22, 66, 20, 82, 54); g.bezierCurveTo(88, 58, 92, 46, 88, 30); g.lineTo(98, 40); g.lineTo(108, 28); g.bezierCurveTo(108, 60, 92, 82, 60, 82); g.bezierCurveTo(28, 84, 8, 74, 6, 54); g.fill(); g.strokeStyle = g.papel; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(10 + i * 3, 64 + i * 4); g.quadraticCurveTo(34, 70 + i * 4, 58, 66 + i * 3); g.stroke(); } g.fillStyle = g.papel; g.beginPath(); g.arc(26, 50, 3, 0, 7); g.fill(); g.strokeStyle = g.t2; g.lineWidth = 5; g.beginPath(); g.moveTo(42, 24); g.quadraticCurveTo(40, 8, 26, 8); g.moveTo(42, 24); g.quadraticCurveTo(44, 8, 58, 8); g.stroke(); },
  piano(g) { g.fillStyle = g.t1; g.beginPath(); g.moveTo(8, 60); g.lineTo(8, 30); g.bezierCurveTo(20, 4, 48, 8, 60, 26); g.bezierCurveTo(72, 40, 92, 32, 100, 52); g.lineTo(100, 60); g.fill(); g.fillStyle = g.papel; g.fillRect(12, 50, 84, 8); g.fillStyle = g.t1; for (let i = 0; i < 16; i++) if (i % 7 !== 2 && i % 7 !== 6) g.fillRect(16 + i * 5.2, 50, 3, 5); g.fillRect(14, 60, 5, 34); g.fillRect(88, 60, 5, 34); g.fillStyle = g.t2; g.beginPath(); g.arc(78, 16, 11, 0, 7); g.fill(); },
  casete(g) { g.fillStyle = g.t2; g.fillRect(4, 18, 102, 66); g.fillStyle = g.papel; g.fillRect(14, 26, 82, 32); g.fillStyle = g.t1; g.fillRect(28, 38, 54, 16); g.fillStyle = g.papel; for (const x of [38, 72]) { g.beginPath(); g.arc(x, 46, 6, 0, 7); g.fill(); } g.fillStyle = g.t1; g.beginPath(); g.moveTo(24, 84); g.lineTo(30, 66); g.lineTo(80, 66); g.lineTo(86, 84); g.fill(); },
  disco(g) { g.fillStyle = g.t1; g.beginPath(); g.arc(54, 50, 46, 0, 7); g.fill(); g.strokeStyle = g.papel; g.globalAlpha = .4; for (const r of [40, 34, 28]) { g.beginPath(); g.arc(54, 50, r, 0, 7); g.stroke(); } g.globalAlpha = 1; g.fillStyle = g.t2; g.beginPath(); g.arc(54, 50, 18, 0, 7); g.fill(); g.fillStyle = g.papel; g.beginPath(); g.arc(54, 50, 3.5, 0, 7); g.fill(); },
  hojas(g) { for (let i = 0; i < 7; i++) { g.save(); g.translate(54, 92); g.rotate((i - 3) * .36); g.fillStyle = i % 2 ? g.t2 : g.t1; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(15, -46, 0, -86); g.quadraticCurveTo(-15, -46, 0, 0); g.fill(); g.restore(); } },
  pluma(g) { g.fillStyle = g.t1; g.beginPath(); g.moveTo(96, 4); g.bezierCurveTo(50, 8, 22, 44, 22, 78); g.lineTo(28, 80); g.bezierCurveTo(68, 74, 92, 48, 96, 4); g.fill(); g.strokeStyle = g.papel; g.lineWidth = 2.5; g.beginPath(); g.moveTo(88, 14); g.quadraticCurveTo(48, 40, 26, 78); g.stroke(); g.strokeStyle = g.t2; g.lineWidth = 5; g.beginPath(); g.moveTo(24, 78); g.lineTo(8, 96); g.moveTo(20, 96); g.lineTo(84, 96); g.stroke(); },
  estrella(g) { for (const [x, y, r, c] of [[44, 54, 40, g.t2], [88, 22, 19, g.t1]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .42 : r, t = i / 10 * 6.283 - 1.57; g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.fill(); } },
  metronomo(g) { g.fillStyle = g.t1; g.beginPath(); g.moveTo(40, 6); g.lineTo(68, 6); g.lineTo(90, 94); g.lineTo(18, 94); g.fill(); g.strokeStyle = g.t2; g.lineWidth = 5; g.beginPath(); g.moveTo(54, 80); g.lineTo(84, 14); g.stroke(); g.fillStyle = g.t2; g.fillRect(70, 28, 17, 13); },
  gramola(g) { g.fillStyle = g.t2; g.beginPath(); g.moveTo(16, 96); g.lineTo(16, 44); g.arc(54, 44, 38, Math.PI, 0); g.lineTo(92, 96); g.fill(); g.fillStyle = g.papel; g.beginPath(); g.arc(54, 46, 25, Math.PI, 0); g.lineTo(79, 58); g.lineTo(29, 58); g.fill(); g.fillStyle = g.t1; g.fillRect(29, 64, 50, 7); for (let i = 0; i < 5; i++) g.fillRect(31 + i * 10, 76, 6, 20); },
  pez(g) { g.fillStyle = g.t2; g.beginPath(); g.moveTo(4, 52); g.quadraticCurveTo(46, 14, 86, 48); g.lineTo(106, 28); g.lineTo(104, 72); g.lineTo(86, 54); g.quadraticCurveTo(46, 90, 4, 52); g.fill(); g.fillStyle = g.papel; g.beginPath(); for (let i = 0; i < 6; i++) { g.lineTo(6 + i * 5, 54); g.lineTo(8.5 + i * 5, 62); } g.lineTo(36, 54); g.fill(); g.fillStyle = g.t1; g.beginPath(); g.arc(30, 42, 5, 0, 7); g.fill(); },
  calavera(g) { g.fillStyle = g.t1; g.beginPath(); g.arc(54, 42, 36, 0, 7); g.fill(); g.fillRect(36, 66, 36, 26); g.fillStyle = g.papel; for (const x of [40, 68]) { g.beginPath(); g.ellipse(x, 44, 9, 11, 0, 0, 7); g.fill(); } g.fillStyle = g.t2; g.beginPath(); g.moveTo(54, 54); g.lineTo(48, 66); g.lineTo(60, 66); g.fill(); g.fillStyle = g.papel; for (let i = 0; i < 4; i++) g.fillRect(41 + i * 8, 74, 2.5, 18); },
  atril(g) { g.fillStyle = g.t2; g.beginPath(); g.moveTo(14, 18); g.lineTo(94, 10); g.lineTo(98, 52); g.lineTo(18, 60); g.fill(); g.strokeStyle = g.papel; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(22, 26 + i * 8); g.lineTo(90, 19 + i * 8); g.stroke(); } g.fillStyle = g.t1; for (const [x, y] of [[36, 38], [54, 30], [74, 34]]) { g.beginPath(); g.ellipse(x, y, 5, 4, -.3, 0, 7); g.fill(); g.fillRect(x + 3, y - 15, 2, 15); } g.strokeStyle = g.t1; g.lineWidth = 5; g.beginPath(); g.moveTo(56, 58); g.lineTo(56, 96); g.moveTo(34, 98); g.lineTo(56, 82); g.lineTo(78, 98); g.stroke(); },
};
/** Papel con pliegues, grano, esquina levantada, cinta y motivo; con texto resumido si se pide para la textura. */
export function dibujarHoja(g, sala, k = 1, filas = null) {
  const [P, T1, T2, mot] = estilo(sala), [W, H] = HOJA; let n = 3; const rnd = () => azar(n++ * 31 + sala.id.length * 977 + sala.id.charCodeAt(0));
  g.save(); g.scale(k, k); g.clearRect(0, 0, W, H);
  const borde = () => { g.beginPath(); g.moveTo(9, 24); for (let x = 9; x < W - 10; x += 24) g.lineTo(x, 22 + (rnd() - .5) * 1.6); g.lineTo(W - 9, 23); for (let y = 40; y < H - 60; y += 30) g.lineTo(W - 9 + (rnd() - .5) * 1.8, y); g.lineTo(W - 10, H - 62); g.lineTo(W - 58, H - 11); for (let x = W - 70; x > 10; x -= 26) g.lineTo(x, H - 10 + (rnd() - .5) * 1.8); g.lineTo(9, H - 11); g.closePath(); };
  borde(); g.save(); g.clip(); g.fillStyle = P; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * H, r = 40 + rnd() * 130, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rnd() > .5 ? 'rgba(255,250,235,.16)' : 'rgba(110,78,40,.085)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > .5 ? 'rgba(70,48,24,.07)' : 'rgba(255,255,250,.13)'; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.4, 1); }
  const pliegue = (x0, y0, x1, y1) => { const v = y0 === y1; for (const [d, c] of [[-1.6, 'rgba(255,255,255,.34)'], [0, 'rgba(70,45,20,.23)'], [1.6, 'rgba(255,255,255,.16)']]) { g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0 + (v ? 0 : d), y0 + (v ? d : 0)); g.lineTo(x1 + (v ? 0 : d), y1 + (v ? d : 0)); g.stroke(); } const q = v ? g.createLinearGradient(0, y0 - 34, 0, y0 + 34) : g.createLinearGradient(x0 - 34, 0, x0 + 34, 0); q.addColorStop(0, 'rgba(60,40,15,0)'); q.addColorStop(.49, 'rgba(60,40,15,.095)'); q.addColorStop(.51, 'rgba(255,255,255,.11)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; if (v) g.fillRect(0, y0 - 34, W, 68); else g.fillRect(x0 - 34, 0, 68, H); };
  pliegue(0, 372, W, 372); pliegue(243, 0, 243, H);
  const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, 'rgba(255,255,255,.1)'); s.addColorStop(.6, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(60,34,10,.14)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
  // Motivo impreso en dos tintas, algo gastado.
  const L = document.createElement('canvas'); L.width = 220; L.height = 210; const m = L.getContext('2d'); m.scale(2, 2); m.t1 = T1; m.t2 = T2; m.papel = P; m.fillStyle = T1; MOT[mot](m); m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { m.globalAlpha = .35; m.fillRect(rnd() * 220, rnd() * 210, 2, 1.5); }
  g.globalAlpha = .93; g.drawImage(L, W - 152, 50, 108, 103); g.globalAlpha = 1; g.strokeStyle = T1; g.lineWidth = 3; g.globalAlpha = .8; g.beginPath(); g.moveTo(42, 172); g.lineTo(W - 42, 169); g.stroke(); g.globalAlpha = 1;
  if (filas) { textoFijo(g, sala, filas, T1, T2, P); }
  g.restore();
  const e = g.createLinearGradient(W - 50, H - 50, W - 26, H - 28); e.addColorStop(0, 'rgba(90,64,34,.5)'); e.addColorStop(.35, '#fff6e2'); e.addColorStop(1, '#cdbb97'); g.fillStyle = e; g.beginPath(); g.moveTo(W - 58, H - 11); g.quadraticCurveTo(W - 46, H - 40, W - 50, H - 58); g.quadraticCurveTo(W - 30, H - 52, W - 10, H - 62); g.closePath(); g.fill();
  const cinta = (x, y, w, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(238,226,178,.62)'; g.fillRect(-w / 2, -15, w, 30); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .22})`; g.fillRect(-w / 2 + rnd() * w, -15, 1 + rnd() * 3, 30); } g.fillStyle = 'rgba(120,95,40,.17)'; g.fillRect(-w / 2, -15, w, 1.5); g.fillRect(-w / 2, 13.5, w, 1.5); g.restore(); };
  cinta(W / 2 - 14, 20, 128, -.035); cinta(26, H - 34, 78, .82); g.restore();
}
function textoFijo(g, sala, filas, T1, T2, P) {
  g.textBaseline = 'alphabetic'; g.fillStyle = T1; let t = 50; g.font = `700 ${t}px Caveat`; while (g.measureText(sala.corto).width > 285 && t > 28) { t -= 2; g.font = `700 ${t}px Caveat`; } g.fillText(sala.corto, 42, 96);
  g.save(); g.translate(42, 118); g.rotate(-.028); g.fillStyle = T2; g.fillRect(0, 0, 142, 32); g.fillStyle = P; g.font = 'italic 900 23px Barlow'; g.fillText('EN DIRECTO', 11, 24); g.restore();
  filas.slice(0, 5).forEach((c, i) => { const y = 226 + i * 84; g.fillStyle = T2; g.font = 'italic 900 45px Barlow'; g.fillText(String(+c.noche.slice(8)), 66, y); g.font = '700 14px Barlow'; g.fillStyle = T1; g.font = '700 23px Kalam'; g.fillText(c.titulo.length > 25 ? `${c.titulo.slice(0, 24)}…` : c.titulo, 142, y - 10); g.font = '400 15px Kalam'; g.fillText(linea(c), 142, y + 13); g.globalAlpha = .26; g.fillRect(44, y + 30, 390, 1.5); g.globalAlpha = 1; });
}
const linea = (c) => [c.inicio ? hora(c.inicio.min) : c.puertas ? `puertas ${hora(c.puertas.min)}` : 'hora por confirmar', c.precio?.replace(/ €/g, '\u00a0€')].filter(Boolean).join(' · ');

export class Papel {
  constructor(visor, sala, conciertos) {
    Object.assign(this, { visor, sala, conciertos, pagina: 0 });
    const [, t1, t2] = estilo(sala), c = document.createElement('canvas'); c.width = HOJA[0] * 2; c.height = HOJA[1] * 2; dibujarHoja(c.getContext('2d'), sala, 2);
    this.ul = h('ul'); this.pie = h('footer'); this.abre = h('button', { type: 'button', clase: 'abre', 'aria-label': `Acercarse al cartel de ${sala.nombre}`, onclick: () => visor.acercarCartel() });
    this.nodo = h('article', { clase: 'papel', estilo: { '--t1': t1, '--t2': t2 }, 'aria-label': `Cartel de ${sala.nombre}` }, h('div', { clase: 'hoja-p', 'aria-hidden': 'true' }, c), h('div', { clase: 'in' }, h('header', {}, h('div', {}, h('h2', {}, sala.corto), h('span', { clase: 'est' }, 'EN DIRECTO'))), this.ul, this.pie), this.abre);
    this.nodo.addEventListener('focusin', (e) => { if (e.target !== this.abre && !visor.cartelCerca) visor.acercarCartel(); });
  }
  fila(c) {
    const f = c.noche, hoy = f === this.visor.app.hoy().noche;
    return h('li', {}, h('button', { type: 'button', 'data-foco': `papel:${c.id}`, 'aria-label': `${fechaDe(f)}: ${c.titulo}, ${linea(c)}`, onclick: () => this.visor.app.ir({ concierto: c.id }) }, h('span', { clase: 'f' }, h('span', {}, String(+f.slice(8))), h('small', {}, MES[+f.slice(5, 7) - 1])), h('span', { clase: 'a' }, h('b', {}, c.titulo), h('i', {}, `${hoy ? 'Esta noche · ' : ''}${linea(c)}${c.disponibilidad === 'agotado' ? ' · agotado' : ''}`))));
  }
  /** Reparte las fechas en páginas midiendo cada línea con sus fuentes ya cargadas. */
  repartir() {
    this.paginas = [[]]; const t = this.nodo.style.transform; this.nodo.style.transform = 'none'; this.pie.replaceChildren(h('button', {}, 'Más fechas'));
    const h2 = this.nodo.querySelector('h2'); for (let n = 50; n > 28 && (h2.style.fontSize = `${n}px`, h2.scrollWidth > 290); n -= 2); // el nombre cabe en una línea, como en la hoja lejana
    const max = this.nodo.querySelector('.in').clientHeight - this.nodo.querySelector('header').offsetHeight - this.pie.offsetHeight - 16; let alto = 0;
    for (const c of this.conciertos) { const li = this.fila(c); this.ul.replaceChildren(li); const a = li.offsetHeight + .5, p = this.paginas.at(-1); if (p.length && (p.length >= 5 || alto + a > max)) { this.paginas.push([c]); alto = a; } else { p.push(c); alto += a; } }
    this.nodo.style.transform = t; this.pintar();
  }
  pintar(enfocar) {
    const n = this.paginas.length, p = this.paginas[this.pagina] || [];
    if (!this.conciertos.length) { this.ul.replaceChildren(h('li', { clase: 'nada' }, 'Sin fechas confirmadas en la última lectura. ', this.sala.agenda && externo(this.sala.agenda, 'Mira la agenda de la sala'))); this.pie.replaceChildren(); return; }
    this.ul.replaceChildren(...p.map((c) => this.fila(c)));
    const b = (t, d, off) => h('button', { type: 'button', disabled: off, onclick: () => { this.pagina += d; this.pintar(true); } }, t);
    this.pie.replaceChildren(...(n > 1 ? [b('Antes', -1, !this.pagina), h('span', { role: 'status' }, `${this.pagina + 1} de ${n}`), b('Más fechas', 1, this.pagina >= n - 1)] : [h('span'), this.sala.agenda ? externo(this.sala.agenda, 'Agenda original') : h('span')]));
    if (enfocar) this.ul.querySelector('button')?.focus({ preventScroll: true });
  }
  /** Lleva la hoja a la pared con la misma matriz que el resto de la escena. */
  colocar(vp, cw, ch, c, visible, luz) {
    if (!visible) { this.nodo.hidden = true; return; }
    const e = c.alto / HOJA[1], t = (c.torcido ?? -1.3) * Math.PI / 180, u = [Math.cos(c.g), Math.sin(c.g), 0], X = [u[0] * Math.cos(t), u[1] * Math.cos(t), -Math.sin(t)].map((v) => v * e), Y = [u[0] * -Math.sin(t), u[1] * -Math.sin(t), -Math.cos(t)].map((v) => v * e);
    const O = [0, 1, 2].map((i) => [c.x, c.y, c.z][i] - X[i] * HOJA[0] / 2 - Y[i] * HOJA[1] / 2);
    const col = (v, w) => { const r = [0, 1, 3].map((f) => vp[f] * v[0] + vp[4 + f] * v[1] + vp[8 + f] * v[2] + vp[12 + f] * w); return [cw * .5 * (r[0] + r[2]), ch * .5 * (r[2] - r[1]), 0, r[2]]; };
    const a = col(X, 0), b = col(Y, 0), o = col(O, 1); for (const [x, y] of [[0, 0], [480, 0], [0, 720], [480, 720]]) if (a[3] * x + b[3] * y + o[3] < .05) { this.nodo.hidden = true; return; }
    this.nodo.hidden = false; const k = 1 / o[3]; this.nodo.style.transform = `matrix3d(${[...a, ...b, 0, 0, 1, 0, ...o].map((v, i) => (i === 10 ? 1 : +(v * k).toPrecision(9))).join(',')})`;
    this.nodo.style.filter = luz < .97 ? `brightness(${luz.toFixed(2)})` : '';
  }
}
