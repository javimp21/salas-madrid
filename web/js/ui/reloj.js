// Reloj de la noche: onda con crestas en los inicios anunciados. Cambia el mapa, nunca la agenda.
import { $, h, icono, botonIcono, svg } from '../nucleo/dom.js';
import { INICIO, FIN, hora, horaMas, fechaCorta, relativo, sumarDias, aCivil, fechaLarga } from '../dominio/tiempo.js';
import { hitos } from '../dominio/sol.js';
import { azar } from '../gl/mat.js';

export class Reloj {
  constructor(app) {
    this.app = app; this.nodo = $('#reloj');
    this.tocar = botonIcono('tocar', 'Reproducir la noche', () => this.alternar());
    this.txt = h('b', {}); this.sub = h('span', {});
    this.cv = h('canvas', { 'aria-hidden': 'true' });
    this.rango = h('input', { type: 'range', min: INICIO, max: FIN, step: 1, 'aria-label': 'Hora mostrada en el mapa', oninput: () => { this.parar(); app.ponerHora(+this.rango.value); } });
    this.astro = h('button', { type: 'button', clase: 'ic', 'aria-label': 'Momento del día y noche', title: 'Momento del día y noche', 'aria-expanded': 'false', onclick: () => this.menu() });
    this.ahora = h('button', { type: 'button', clase: 'bt rl-ahora', onclick: () => { this.parar(); app.irAhora(); } }, 'Ahora');
    this.nodo.classList.add('vidrio');
    this.nodo.append(this.tocar, h('div', { clase: 'rl-hora' }, this.txt, this.sub), h('div', { clase: 'rl-onda' }, this.cv, this.rango), this.astro, this.ahora);
    new ResizeObserver(() => this.onda()).observe(this.cv);
  }
  alternar() { this.va ? this.parar() : this.arrancar(); }
  arrancar() {
    this.va = true; this.tocar.replaceChildren(icono('pausa')); this.tocar.setAttribute('aria-label', 'Pausar'); let t0 = performance.now(), ac = this.app.tiempo.min >= FIN ? INICIO : this.app.tiempo.min;
    const paso = (t) => { if (!this.va) return; ac += Math.min(.2, (t - t0) / 1000) * 22; t0 = t; if (ac >= FIN) { this.app.ponerHora(FIN); this.parar(); return; } if (Math.floor(ac) !== this.app.tiempo.min) this.app.ponerHora(Math.floor(ac)); requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }
  parar() { if (!this.va) return; this.va = false; this.tocar.replaceChildren(icono('tocar')); this.tocar.setAttribute('aria-label', 'Reproducir la noche'); }
  pintar() {
    const { noche, min, vivo } = this.app.tiempo, hoy = this.app.hoy().noche, hi = hitos(noche);
    this.txt.replaceChildren(hora(min), min >= 1440 ? h('small', {}, '+1') : '');
    this.sub.textContent = `${relativo(noche, hoy) || fechaCorta(noche)}${vivo ? '' : ' · simulada'}`;
    this.rango.value = min; this.rango.setAttribute('aria-valuetext', `${horaMas(min)}, noche del ${fechaLarga(noche)}${vivo ? '' : ', vista simulada'}`);
    const dia = min >= hi.amanecer && min < hi.puesta;
    if (this.dia !== dia) { this.dia = dia; this.astro.replaceChildren(icono(dia ? 'sol' : 'luna')); }
    this.ahora.setAttribute('aria-pressed', !!vivo);
    this.onda();
  }
  onda() {
    const { cv } = this, r = cv.getBoundingClientRect();
    if (!r.width) return;
    const k = Math.min(devicePixelRatio, 2), w = r.width, al = r.height; cv.width = w * k; cv.height = al * k;
    const c = cv.getContext('2d'), est = getComputedStyle(document.documentElement), ac = est.getPropertyValue('--acento').trim(), sec = est.getPropertyValue('--sec').trim();
    c.scale(k, k);
    const { noche, min } = this.app.tiempo, X = (m) => ((m - INICIO) / (FIN - INICIO)) * (w - 14) + 7;
    const inicios = this.app.datos.conciertos.filter((x) => x.noche === noche && x.inicio?.min != null && x.estado === 'programado').map((x) => x.inicio.min);
    const n = Math.max(36, Math.floor(w / 4.2)), medio = 19;
    for (let i = 0; i < n; i++) {
      const m = INICIO + ((i + .5) / n) * (FIN - INICIO), cerca = inicios.reduce((s, v) => s + Math.exp(-(((v - m) / 13) ** 2)), 0);
      const a = 2 + azar(i * 7 + 3) * 3.5 + Math.min(cerca, 2) * 6.5;
      c.fillStyle = m <= min ? ac : sec; c.globalAlpha = m <= min ? 1 : cerca > .3 ? .85 : .4;
      c.beginPath(); c.roundRect(X(m) - .95, medio - a, 1.9, a * 2, 1); c.fill();
    }
    c.globalAlpha = 1; c.font = '500 10.5px DM'; c.fillStyle = sec; c.textAlign = 'center';
    const paso = w < 230 ? 360 : 180;
    for (let m = 540; m < FIN; m += 180) { if ((m - 540) % paso) continue; c.fillText(hora(m).slice(0, 2), X(m), 47); }
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(X(min) - 1.5, 1, 3, 36, 1.5); c.fill(); c.beginPath(); c.arc(X(min), medio, 5.5, 0, 7); c.fill();
  }
  menu() {
    if (this.abierto) { this.cerrarMenu(); return; }
    const { app } = this, { noche } = app.tiempo, hi = hitos(noche), hoy = app.hoy().noche;
    const ir = (ic, t, m) => h('button', { type: 'button', onclick: () => { this.cerrarMenu(); this.parar(); app.irMomento(m, t); } }, h('span', {}, t), h('span', { clase: 'sec' }, hora(m)));
    const cambia = (n) => { app.ponerNoche(n); this.cerrarMenu(); this.menu(); };
    const m = h('div', { clase: 'atajos vidrio', role: 'dialog', 'aria-label': 'Momento del día' }, ir('sol', 'Amanecer', hi.amanecer), ir('sol', 'Mediodía solar', hi.mediodia), ir('sol', 'Atardecer', hi.puesta), ir('luna', 'Noche', hi.noche),
      h('div', { clase: 'noche' }, botonIcono('atras', 'Noche anterior', () => cambia(sumarDias(noche, -1)), { disabled: noche <= sumarDias(hoy, -1) }), h('label', {}, relativo(noche, hoy) || fechaCorta(noche), h('input', { type: 'date', value: noche, min: sumarDias(hoy, -1), max: sumarDias(hoy, 89), 'aria-label': 'Elegir noche', onchange: (e) => e.target.value && cambia(e.target.value) })), botonIcono('adelante', 'Noche siguiente', () => cambia(sumarDias(noche, 1)))));
    this.nodo.append(m); this.abierto = m; this.astro.setAttribute('aria-expanded', 'true');
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.cerrarMenu(); this.astro.focus(); } });
    m.querySelector('button').focus({ preventScroll: true });
    this.fuera = (e) => { if (!m.contains(e.target) && !this.astro.contains(e.target)) this.cerrarMenu(); };
    document.addEventListener('pointerdown', this.fuera, true);
  }
  cerrarMenu() { this.abierto?.remove(); this.abierto = null; this.astro.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', this.fuera, true); }
}
