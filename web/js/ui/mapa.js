// Portada: ciudad, gestos, marcadores, rótulos y Metro nocturno.
import { $, h, icono, botonIcono, anunciar } from '../nucleo/dom.js';
import { crearGL, descargar, movil, pocoMovimiento } from '../gl/motor.js';
import { lim, RAD } from '../gl/mat.js';
import { Camara, LIMITES } from '../ciudad/camara.js';
import { sol, hitos } from '../dominio/sol.js';
import { epochDe, hora } from '../dominio/tiempo.js';
import { ESTADOS } from '../dominio/agenda.js';
import { avisosDe, brilloTramo, vuelta } from '../dominio/transporte.js';
import { iconoSala, directorio } from './ficha.js';

const RUMBOS = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'];
export const cardinal = (g) => { const a = ((g % 360) + 360) % 360; return `${RUMBOS[Math.round(a / 45) % 8]} ${Math.round(a) % 360}°`; };
const INICIAL = { x: 120, y: 620, dist: 2150, rumbo: 287, incl: 76.5 };
const INICIAL_MOVIL = { x: 40, y: 760, dist: 2500, rumbo: 287, incl: 73 };

export class Mapa {
  constructor(app) { this.app = app; this.nodo = $('#mapa'); this.metro = false; this.pines = new Map(); this.grupos = []; this.listos = false; }

  async iniciar() {
    if (this.listos) return;
    this.listos = true;
    this.carga = h('div', { id: 'cargando', clase: 'vidrio', role: 'status' }, 'Dibujando Madrid', h('i')); this.nodo.append(this.carga);
    const [info, rel, { Relieve, Ciudad }] = await Promise.all([fetch('datos/ciudad/ciudad.json').then((r) => r.json()), descargar('datos/ciudad/relieve.bin.gz'), import('../ciudad/ciudad.js')]);
    this.app.info = info; this.rel = new Relieve(rel); this.info = info;
    this.camara = new Camara(this.rel.en).poner(this.guardada || (innerWidth < 768 ? INICIAL_MOVIL : INICIAL));
    this.creditos();
    const op = { alPintar: (q) => this.superponer(q), alProgreso: (n) => this.progreso(n) };
    const lienzo = $('#lienzo'), ctx = new URLSearchParams(location.search).get('gl') === '0' ? null : crearGL(lienzo);
    this.prepararPines(); this.gestos(); this.mandos(); this.luz(); this.margenes(true);
    if (ctx) {
      this.motor = new Ciudad(lienzo, ctx, this.camara, op);
      lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.caer('Se ha perdido la aceleración gráfica. Sigues en el plano.'); });
      try { this.luz(); await this.motor.cargar(info, this.rel); } catch (e) { console.warn('Ciudad 3D no disponible', e); if (!this.motor.plano) await this.caer('No se pudo dibujar la ciudad en 3D. Este es el plano.'); }
    } else await this.caer('Este navegador no tiene WebGL 2. Este es el plano.');
    this.carga.remove();
  }
  progreso(n) { this.pasos = (this.pasos || 0) + 1; this.carga.querySelector('i').style.setProperty('--p', `${Math.min(100, 20 + this.pasos * 11)}%`); if (n === 'edificios') this.carga.remove(); }

  /** Sin WebGL 2 o tras perder el contexto: plano Canvas con las mismas funciones. */
  async caer(aviso) {
    this.motor?.detener?.();
    const { Plano2D } = await import('../ciudad/plano2d.js');
    const nuevo = h('canvas', { id: 'lienzo', 'aria-hidden': 'true' }); $('#lienzo').replaceWith(nuevo);
    this.motor = new Plano2D(nuevo, this.camara, { alPintar: (q) => this.superponer(q), alProgreso: () => this.carga?.remove() });
    this.camara.poner({ incl: 0, rumbo: 0, dist: Math.min(this.camara.dist, 5200) });
    document.body.classList.add('sin-gl'); $('#m-3d')?.setAttribute('disabled', '');
    this.luz(); anunciar(aviso); this.app.avisar?.(aviso);
    await this.motor.cargar(this.info, this.rel).catch(() => {});
    if (document.body.dataset.vista !== 'mapa') this.motor.detener();
  }

  creditos() {
    const o = this.info.orto?.centro ? 'PNOA, IGN' : 'Copernicus Sentinel-2';
    $('#creditos').replaceChildren(`${o} · © OpenStreetMap · Overture${this.app.datos.red?.oficial ? ' · Powered by CRTM' : ''}. `, h('button', { type: 'button', onclick: () => this.app.menus.licencias() }, 'Créditos'));
  }
  mostrar() { this.iniciar().then(() => { if (document.body.dataset.vista === 'mapa') { this.motor?.arrancar(); this.refrescar(); } }); }
  ocultar() { this.motor?.detener(); }
  redibujar() { this.motor?.pedir(); }

  luz() {
    const { noche, min } = this.app.tiempo;
    this.motor?.luz(sol(epochDe(noche, min)), min);
  }
  hora() { this.luz(); this.refrescar(); }

  // ------------------------------------------------ marcadores
  prepararPines() {
    const cont = $('#pines');
    for (const s of this.app.datos.salas.values()) {
      if (!s.xy) continue;
      const sg = h('span', { clase: 'sg' }), hr = h('span', { clase: 'hr' });
      const b = h('button', { type: 'button', clase: 'pin', 'data-foco': `p:${s.id}`, onclick: () => { if (!this.movio) this.viajar(s); } }, sg, h('span', {}, s.corto), hr);
      const hilo = h('i', { clase: 'hilo' }), pie = h('i', { clase: 'pie' });
      cont.append(hilo, pie, b);
      this.pines.set(s.id, { s, b, sg, hr, hilo, pie, z: this.rel.en(...s.xy) + 3 });
    }
    this.refrescar();
  }
  refrescar() {
    const hoy = this.app.tiempo;
    for (const p of this.pines.values()) {
      const { estado: e, concierto: c } = this.app.estadoSala(p.s.id, true);
      p.e = e; p.b.dataset.e = p.pie.dataset.e = e;
      p.sg.replaceChildren(['directo', 'vacio'].includes(e) ? iconoSala(p.s) : ESTADOS[e].signo);
      const t = c && c.noche === hoy.noche && c.inicio && ['proximo', 'empezado', 'directo', 'estimado', 'calendario'].includes(e) ? hora(c.inicio.min) : '';
      p.hr.textContent = t; p.hr.hidden = !t;
      p.b.setAttribute('aria-label', `${p.s.nombre}. ${ESTADOS[e].texto}${c ? `: ${c.titulo}` : ''}`);
      p.w = null; p.b.classList.toggle('elegida', p.s.id === this.elegida); p.oculto = !this.app.salaVisible(p.s.id) && p.s.id !== this.elegida;
    }
    this.redibujar();
  }

  colocar() {
    const c = this.camara, m = c.margen, W = c.w, H = c.h, l = [];
    for (const p of this.pines.values()) {
      const a = p.oculto ? null : c.proyectar(p.s.xy[0], p.s.xy[1], p.z);
      const dentro = a && a[0] > m.izq - 40 && a[0] < W - m.der + 40 && a[1] > m.arr + 40 && a[1] < H - m.aba + 30;
      if (!dentro) { p.b.hidden = p.hilo.hidden = p.pie.hidden = true; continue; }
      p.b.hidden = false; p.w ??= p.b.offsetWidth || 90;
      l.push({ ...p, p, x: a[0], y: a[1], lejos: a[2] });
    }
    l.sort((a, b) => (b.p.s.id === this.elegida) - (a.p.s.id === this.elegida) || ESTADOS[a.e].orden - ESTADOS[b.e].orden || a.lejos - b.lejos);
    // Primero se separan por altura; lo que no cabe se agrupa y se abre al tocarlo o al acercarse.
    this.obst ??= ['#cabecera>*', '#mandos', '#capas', '#reloj', '.cardinal'].flatMap((q) => [...document.querySelectorAll(q)]).map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ x0: r.left - 6, x1: r.right + 6, y0: r.top - 6, y1: r.bottom + 4 }));
    const pisa = (r) => (k) => k.x0 < r.x1 && k.x1 > r.x0 && k.y0 < r.y1 && k.y1 > r.y0;
    const puestos = [], grupos = [], niveles = innerWidth < 768 ? [44, 80, 116] : [48, 84, 120, 156];
    for (const q of l) {
      const g = grupos.find((k) => Math.hypot(k.x - q.x, k.y - q.y) < 15) || puestos.find((k) => Math.hypot(k.x - q.x, k.y - q.y) < 12);
      let sitio = null;
      if (!g) for (const n of niveles) {
        for (const d of [0, -.42, .42]) {
          const cx = lim(q.x + d * q.w, m.izq + q.w / 2 + 6, W - m.der - q.w / 2 - (innerWidth < 768 ? 62 : 96)), r = { x0: cx - q.w / 2 - 4, x1: cx + q.w / 2 + 4, y0: q.y - n - 34, y1: q.y - n + 1 };
          if (r.y0 < m.arr + 60) continue;
          if (!this.obst.some(pisa(r)) && !puestos.some((k) => pisa(r)(k.r))) { sitio = { ...q, r, cx, cy: q.y - n - 32 }; break; }
        }
        if (sitio) break;
      }
      if (sitio) { puestos.push(sitio); continue; }
      const cerca = g || [...puestos].sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
      if (!cerca) { q.p.b.hidden = q.p.hilo.hidden = q.p.pie.hidden = true; continue; }
      (cerca.otros ||= []).push(q.p);
      if (!grupos.includes(cerca)) grupos.push(cerca);
    }
    this.rects = puestos.map((k) => k.r);
    const poner = (k, el, w) => {
      el.style.transform = `translate(${(k.cx - w / 2).toFixed(1)}px,${k.cy.toFixed(1)}px)`; el.style.zIndex = 3;
      const dx = k.x - k.cx, y0 = k.cy + 30, dy = k.y - y0, ln = Math.hypot(dx, dy);
      k.p.hilo.hidden = k.p.pie.hidden = false; k.p.hilo.style.height = `${ln.toFixed(1)}px`;
      k.p.hilo.style.transform = `translate(${k.cx.toFixed(1)}px,${y0.toFixed(1)}px) rotate(${Math.atan2(-dx, dy).toFixed(4)}rad)`; k.p.pie.style.transform = `translate(${k.x.toFixed(1)}px,${k.y.toFixed(1)}px)`;
    };
    let i = 0;
    for (const k of puestos) {
      if (!k.otros) { poner(k, k.p.b, k.w); continue; }
      const b = this.grupos[i] ||= this.nuevoGrupo(); i++;
      const ids = [k.p, ...k.otros].map((p) => p.s.id), cl = ids.join();
      if (b.dataset.ids !== cl || b.dataset.e !== k.e) { b.dataset.ids = cl; b.dataset.e = k.e; b.replaceChildren(h('span', { clase: 'sg' }, String(ids.length)), h('span', {}, k.p.s.corto), h('span', { clase: 'n' }, `+${ids.length - 1}`)); b.setAttribute('aria-label', `${ids.length} salas: ${[k.p, ...k.otros].map((p) => p.s.nombre).join(', ')}`); b._w = null; }
      b.hidden = false; b._w ??= b.offsetWidth; poner(k, b, b._w);
      k.p.b.hidden = true; for (const o of k.otros) o.b.hidden = o.hilo.hidden = o.pie.hidden = true;
    }
    for (; i < this.grupos.length; i++) this.grupos[i].hidden = true;
    if (this.focoEn) { // de vuelta de una sala, el teclado sigue en su marcador (o en el grupo que lo contiene)
      const id = this.focoEn, b = this.pines.get(id)?.b; this.focoEn = null;
      if (document.activeElement === document.body) (b && !b.hidden ? b : this.grupos.find((g) => !g.hidden && g.dataset.ids.split(',').includes(id)))?.focus({ preventScroll: true });
    }
  }
  nuevoGrupo() {
    const b = h('button', { type: 'button', clase: 'pin grupo-pin', 'data-foco': 'grupo', onclick: () => { if (!this.movio) this.app.verGrupo(b.dataset.ids.split(',')); } });
    $('#pines').append(b); return b;
  }

  // ------------------------------------------------ rótulos y Metro
  superponer(quieta) {
    this.colocar();
    if (!this.rotulos && !this.pideRotulos && quieta) { this.pideRotulos = true; fetch('datos/ciudad/rotulos.json').then((r) => r.json()).then((r) => { this.rotulos = r; this.redibujar(); }).catch(() => {}); }
    this.letreros(quieta); this.trazarMetro();
    const g = this.camara.rumbo; this.aguja?.style.setProperty('transform', `rotate(${-g}deg)`);
    if (this.cardinalTxt) this.cardinalTxt.textContent = cardinal(g);
  }
  letreros(quieta) {
    const cont = $('#rotulos'), c = this.camara;
    if (!this.rotulos) return;
    if (quieta || !this.elegidos) {
      const cand = [], d = c.dist, alcance = d * 3.4 + 700, nivel = d > 5200 ? 0 : d > 1500 ? 1 : 2;
      const mira = (l, clase, peso, tope, alto = 26) => { for (const v of l) { const k = Math.hypot(v[1] - c.ojo[0], v[2] - c.ojo[1]); if (k < tope) cand.push({ t: v[0], x: v[1], y: v[2], z: v[3] + (clase === 'rl' ? 6 : alto), clase, o: peso + k / 9000 }); } };
      mira(this.rotulos.lugares, 'rl', 0, Math.min(alcance, 9000));
      mira(this.rotulos.barrios.filter((b) => b[4] <= nivel), 'rb', 1, alcance * 1.4, 34);
      if (d < 1500) mira(this.rotulos.calles.filter((b) => b[4] <= (d < 620 ? 2 : d < 1000 ? 1 : 0)), 'rc', 2, d * 2.2 + 150, 4);
      if (this.metro) for (const e of Object.values(this.app.datos.red?.estaciones || {})) { const k = Math.hypot(e.x - c.x, e.y - c.y); if (k < d * .8 && d < 3400) cand.push({ t: e.nombre, x: e.x, y: e.y, z: this.rel.en(e.x, e.y) + 14, clase: 'rm', o: .5 + k / 9000, bajo: true }); }
      cand.sort((a, b) => a.o - b.o);
      const cr = $('#creditos').getBoundingClientRect(), ocupado = [...(this.rects || []), { x0: cr.left, x1: cr.right, y0: cr.top, y1: cr.bottom }], sale = [], max = innerWidth < 768 ? 13 : 34, m = c.margen;
      for (const q of cand) {
        if (sale.length >= max) break;
        const p = c.proyectar(q.x, q.y, q.z); if (!p) continue;
        const w = q.t.length * (q.clase === 'rb' ? 10.8 : 6.6) + 14, hh = 15;
        const r = { x0: p[0] - w / 2, x1: p[0] + w / 2, y0: p[1] - hh, y1: p[1] + hh * .4 };
        if (r.x0 < m.izq + 4 || r.x1 > c.w - m.der - 4 || r.y0 < m.arr + 70 || r.y1 > c.h - m.aba - 74) continue;
        if (ocupado.some((k) => k.x0 < r.x1 + 8 && k.x1 > r.x0 - 8 && k.y0 < r.y1 + 5 && k.y1 > r.y0 - 5)) continue;
        ocupado.push(r); sale.push(q);
      }
      this.elegidos = sale;
      while (cont.children.length < sale.length) cont.append(h('span'));
      [...cont.children].forEach((e, i) => { const q = sale[i]; e.hidden = !q; if (q && (e.textContent !== q.t || e.className !== q.clase)) { e.textContent = q.t; e.className = q.clase; } });
    }
    this.elegidos.forEach((q, i) => { const p = c.proyectar(q.x, q.y, q.z), e = cont.children[i]; if (!e) return; e.style.opacity = p ? 1 : 0; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; });
  }

  alternarMetro(v = !this.metro) { this.metro = v; $('#b-metro')?.setAttribute('aria-pressed', v); this.elegidos = null; this.redibujar(); if (v && !this.app.datos.red) this.app.avisar('No hay datos de la red de Metro cargados.'); }
  trazarMetro() {
    const cv = $('#trazos'), c = this.camara, red = this.app.datos.red, k = Math.min(devicePixelRatio || 1, 2);
    const g = cv.getContext('2d');
    if (!red || (!this.metro && !this.paseo)) { if (cv.width > 1) cv.width = cv.height = 1; return; }
    if (cv.width !== Math.round(c.w * k) || cv.height !== Math.round(c.h * k)) { cv.width = Math.round(c.w * k); cv.height = Math.round(c.h * k); }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, c.w, c.h); g.lineCap = g.lineJoin = 'round';
    if (this.paseo) this.trazarPaseo(g, red);
    if (!this.metro) return;
    const { noche, min } = this.app.tiempo, aspas = [], gr = lim(7.5 - Math.log2(c.dist / 900) * 1.3, 2.6, 7);
    for (const t of red.tramos) {
      const cortes = avisosDe(red, noche, null, t.linea).filter((a) => a.corte && (!a.tramos?.length || a.tramos.includes(t.id)) && (a.entre?.length ? a.entre.includes(t.a) && a.entre.includes(t.b) : !a.estaciones?.length));
      const b = brilloTramo(t, min, cortes, noche, red.festivos); let ab = false; t.z ||= t.puntos.map((p) => this.rel.en(p[0], p[1]) + 7);
      g.beginPath(); let medio = null;
      t.puntos.forEach((p, i) => { const q = c.proyectar(p[0], p[1], t.z[i]); if (!q || q[0] < -900 || q[0] > c.w + 900 || q[1] < -600 || q[1] > c.h + 900) { ab = false; return; } ab ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); ab = true; if (i === t.puntos.length >> 1) medio = q; });
      const col = red.lineas[t.linea]?.color || '#fff';
      g.setLineDash(b.incierto ? [gr * 1.6, gr * 2] : []);
      g.globalAlpha = b.nivel * .26; g.lineWidth = gr * 2.7; g.strokeStyle = col; g.stroke();
      g.globalAlpha = b.nivel; g.lineWidth = gr + 1.6; g.strokeStyle = 'rgba(8,11,18,.75)'; g.stroke(); g.lineWidth = gr; g.strokeStyle = col; g.stroke();
      if (b.corte && medio) aspas.push(medio);
    }
    g.setLineDash([]); g.globalAlpha = 1;
    if (c.dist < 9000) for (const e of Object.values(red.estaciones)) {
      const p = c.proyectar(e.x, e.y, this.rel.en(e.x, e.y) + 7); if (!p || p[0] < 0 || p[0] > c.w || p[1] < 0 || p[1] > c.h) continue;
      const inter = e.lineas.length > 1, r = (inter ? 1.05 : .72) * gr * .82; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fillStyle = '#fff6e9'; g.fill(); g.lineWidth = inter ? 2.4 : 1.8; g.strokeStyle = inter ? '#0b101a' : red.lineas[e.lineas[0]]?.color || '#0b101a'; g.stroke();
      if (inter && c.dist < 2400) { g.font = '700 10.5px DM'; g.textAlign = 'center'; g.textBaseline = 'middle'; e.lineas.forEach((l, i) => { const x = p[0] + (i - (e.lineas.length - 1) / 2) * 17, y = p[1] + 16; g.fillStyle = red.lineas[l]?.color || '#888'; g.beginPath(); g.roundRect(x - 7.5, y - 7.5, 15, 15, 4); g.fill(); g.fillStyle = red.lineas[l]?.texto || '#fff'; g.fillText(l, x, y + .5); }); }
    }
    g.strokeStyle = '#ff897f'; g.lineWidth = 3; for (const p of aspas) { g.beginPath(); g.moveTo(p[0] - 6, p[1] - 6); g.lineTo(p[0] + 6, p[1] + 6); g.moveTo(p[0] + 6, p[1] - 6); g.lineTo(p[0] - 6, p[1] + 6); g.stroke(); }
  }

  /** Camino a pie desde la puerta hasta la boca que recomienda la ficha. */
  trazarPaseo(g, red) {
    const c = this.camara, { camino, boca } = this.paseo; this.paseo.z ||= camino.map((p) => this.rel.en(p[0], p[1]) + 3);
    g.beginPath(); let ab = false; camino.forEach((p, i) => { const q = c.proyectar(p[0], p[1], this.paseo.z[i]); if (!q) { ab = false; return; } ab ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); ab = true; });
    g.setLineDash([]); g.lineWidth = 8; g.strokeStyle = 'rgba(8,11,18,.72)'; g.stroke(); g.setLineDash([.1, 8.5]); g.lineWidth = 4.4; g.strokeStyle = '#fff6e9'; g.stroke(); g.setLineDash([]);
    const f = camino[camino.length - 1], p = c.proyectar(f[0], f[1], this.paseo.z[camino.length - 1]); if (!p) return;
    g.beginPath(); g.arc(p[0], p[1], 5.5, 0, 7); g.fillStyle = '#fff6e9'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#0b101a'; g.stroke();
    const t = boca.estacionNombre, ls = red.estaciones[boca.estacion]?.lineas || []; g.font = '600 13px DM'; const w = g.measureText(t).width + ls.length * 19 + 20, x = lim(p[0] - w / 2, c.margen.izq + 8, c.w - c.margen.der - w - 8), y = p[1] + 13;
    g.fillStyle = 'rgba(11,16,26,.92)'; g.beginPath(); g.roundRect(x, y, w, 26, 13); g.fill(); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff6e9'; g.fillText(t, x + 10, y + 13.5); let q = x + 14 + g.measureText(t).width;
    g.textAlign = 'center'; g.font = '700 10.5px DM'; for (const l of ls) { g.fillStyle = red.lineas[l]?.color || '#888'; g.beginPath(); g.roundRect(q, y + 5, 16, 16, 4); g.fill(); g.fillStyle = red.lineas[l]?.texto || '#fff'; g.fillText(l, q + 8, y + 13.5); q += 19; }
  }
  /** La ficha encuadra su sala y el paseo; al cerrarla vuelve la vista anterior. */
  async enfocar(s, noche) {
    this.elegida = s.id; await this.iniciar(); if (this.elegida !== s.id || !this.camara) return;
    this.previa ??= this.camara.vuelo?.b.x != null ? { ...this.camara.vuelo.b } : this.camara.estado;
    const red = this.app.datos.red, v = red && vuelta({ red, sala: s.id, noche: noche || this.app.tiempo.noche, ahora: this.app.ahora(), fin: null }), boca = v && (v.boca || v.cercana);
    this.paseo = boca?.camino?.length > 1 ? { camino: boca.camino, boca } : null;
    const ps = [s.xy, ...(this.paseo?.camino || [])], xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), a = [Math.min(...xs), Math.max(...xs)], b = [Math.min(...ys), Math.max(...ys)];
    this.volar({ x: (a[0] + a[1]) / 2, y: (b[0] + b[1]) / 2, dist: lim(Math.max(a[1] - a[0], b[1] - b[0]) * (innerWidth < 768 ? 3.4 : 2.7), 950, 4200), incl: this.motor.plano ? 0 : 42, rumbo: this.camara.rumbo }, 1300); this.refrescar();
  }
  soltar() {
    if (!this.elegida) return; this.elegida = this.paseo = null; const p = this.previa; this.previa = null;
    if (!this.camara) return; if (p && document.body.dataset.vista === 'mapa') this.volar(p, 1000); else if (p) { this.camara.parar(); this.camara.poner(p); }
    this.refrescar();
  }

  // ------------------------------------------------ cámara
  margenes(ya) {
    const c = this.camara; if (!c) return; this.obst = null;
    const p = $('#panel'), abierto = !p.hidden, r = abierto ? p.getBoundingClientRect() : null, estrecho = innerWidth < 768 && innerHeight > 500;
    const m = { izq: 0, der: 0, arr: 0, aba: 0 };
    if (abierto && estrecho) m.aba = p.dataset.hoja === 'completa' ? 0 : r.height; else if (abierto && r.left < innerWidth / 3) m.izq = r.right; else if (abierto) m.der = innerWidth - r.left;
    if (ya || pocoMovimiento()) { c.margen = m; this.redibujar(); return; }
    const a = { ...c.margen }, t0 = performance.now(); clearInterval(this.tm);
    const paso = () => { const k = lim((performance.now() - t0) / 320, 0, 1), s = 1 - (1 - k) ** 3; for (const q in m) c.margen[q] = a[q] + (m[q] - a[q]) * s; this.motor?.mover(); if (k < 1) requestAnimationFrame(paso); };
    paso();
  }
  volar(e, ms = 1400, fin) { this.camara.volar(e, pocoMovimiento() ? 0 : ms, fin); this.motor.mover(); }
  /** Del aire a la puerta; la escena de calle recoge el testigo. */
  viajar(s) {
    this.guardada = this.previa || this.camara.estado;
    const abrir = () => this.app.ir({ lista: false, sala: s.id, dentro: false, zona: null, mirada: null, ficha: false, concierto: null });
    if (this.motor.plano || pocoMovimiento()) { abrir(); return; }
    this.app.precargarEscena();
    this.volar({ x: s.xy[0], y: s.xy[1], dist: 118, rumbo: s.rumbo + 180, incl: 71 }, lim(700 + Math.hypot(s.xy[0] - this.camara.x, s.xy[1] - this.camara.y) * .45, 1100, 2300), abrir);
  }
  recuperar() { if (this.guardada && this.camara) { this.camara.parar(); this.camara.poner(this.guardada); this.guardada = null; this.redibujar(); } }
  /** Se orienta al horizonte por donde sale o se pone el sol. */
  mirarSol() { const { noche, min } = this.app.tiempo; const a = sol(epochDe(noche, min)); if (!this.motor || this.motor.plano) return; this.volar({ rumbo: a.azimut + (a.azimut > 180 ? 22 : -22), incl: Math.max(this.camara.incl, 76) }, 1500); }

  mandos() {
    const m = $('#mandos'); m.classList.add('vidrio');
    const bru = botonIcono('brujula', 'Volver al norte', () => this.volar({ rumbo: Math.round(this.camara.rumbo / 360) * 360 }, 500)); this.aguja = bru.firstChild;
    const gira = h('button', { type: 'button', clase: 'ic tx', id: 'm-360', 'aria-pressed': 'false', 'aria-label': 'Girar e inclinar con un dedo o el ratón', title: 'Girar e inclinar', onclick: () => this.modo360() }, '360°');
    const td = h('button', { type: 'button', clase: 'ic tx', id: 'm-3d', 'aria-label': 'Cambiar entre plano y relieve', title: 'Plano o relieve', onclick: () => { const a = this.camara.incl > 25; this.volar({ incl: a ? 0 : 70 }, 700); td.textContent = a ? '3D' : '2D'; } }, '2D');
    if (this.motor?.plano) td.disabled = true;
    m.replaceChildren(bru, gira, h('hr'), botonIcono('mas', 'Acercar', () => this.volar({ dist: this.camara.dist * .58 }, 380)), botonIcono('menos', 'Alejar', () => this.volar({ dist: Math.min(LIMITES.max, this.camara.dist * 1.7) }, 380)), h('hr', { clase: 'solo-gr' }),
      botonIcono('encuadrar', 'Encuadrar todas las salas', () => this.encuadrar(), { clase: 'ic solo-gr' }), td, (() => { const b = botonIcono('ojo', 'Vista limpia', () => this.app.vistaLimpia()); b.classList.add('ojo'); return b; })());
    const cp = $('#capas'); cp.classList.add('vidrio');
    cp.replaceChildren(h('button', { type: 'button', id: 'b-metro', 'aria-pressed': 'false', onclick: () => this.alternarMetro() }, icono('metro'), 'Metro'), botonIcono('ayuda', 'Leyenda', () => this.app.menus.leyenda()));
  }
  encuadrar() { this.volar({ x: 1250, y: 1250, dist: innerWidth < 768 ? 11500 : 8800, rumbo: this.camara.rumbo, incl: Math.min(this.camara.incl, 48) }, 1300); }
  modo360(v = !this.gira) {
    this.gira = v; $('#m-360').setAttribute('aria-pressed', v); this.nodo.classList.toggle('gira', v); this.rosa?.remove(); this.rosa = this.cardinalTxt = null;
    if (!v) return;
    this.cardinalTxt = h('output', {}, cardinal(this.camara.rumbo));
    const g = (d) => () => this.volar({ rumbo: (this.camara.vuelo?.b.rumbo ?? this.camara.rumbo) + d }, 380);
    this.rosa = h('div', { clase: 'cardinal vidrio' }, botonIcono('atras', 'Girar 30 grados a la izquierda', g(-30)), this.cardinalTxt, botonIcono('adelante', 'Girar 30 grados a la derecha', g(30)));
    document.body.append(this.rosa);
  }

  gestos() {
    const n = this.nodo, dedos = new Map(); let modo = null, agarre = null, prev = null, vel = [0, 0], ult = 0, freno = 1;
    const c = this.camara, xy = (e) => { const r = n.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const girar = (dx, dy) => { c.parar(); c.rumbo += dx * .26; c.incl = lim(c.incl + (this.motor.plano ? 0 : dy * -.18), 0, LIMITES.inclMax); this.motor.mover(); };
    // Un punto junto al horizonte avanzaría kilómetros por píxel: se frena para no perder la ciudad.
    const coger = (p) => { c.calcular(c.w, c.h); agarre = c.tocar(...p); const d = agarre ? Math.hypot(agarre[0] - c.ojo[0], agarre[1] - c.ojo[1], c.ojo[2] - c.suelo(...agarre)) : 0; freno = d ? Math.min(1, (1.35 * c.dist / d) ** 1.8) : 1; };
    const arrastrar = (p) => {
      c.calcular(c.w, c.h);
      const q = agarre && c.tocar(...p);
      if (q && p[1] > c.h * .16) { const t = c.dist * .5, dx = lim((agarre[0] - q[0]) * freno, -t, t), dy = lim((agarre[1] - q[1]) * freno, -t, t); c.x += dx; c.y += dy; if (freno < 1) { c.calcular(c.w, c.h); agarre = c.tocar(...p) || agarre; } } else if (prev) { const k = c.dist / c.h * .8, r = c.rumbo * RAD, dx = (prev[0] - p[0]) * k, dy = (p[1] - prev[1]) * k * 1.6; c.x += dx * Math.cos(r) + dy * Math.sin(r); c.y += -dx * Math.sin(r) + dy * Math.cos(r); }
      c.acotar(); this.motor.mover();
    };
    // Cada dedo llega en un evento distinto: el gesto se lee una vez por fotograma, con los dos ya movidos.
    let espera = 0;
    const pellizco = () => {
      cancelAnimationFrame(espera); espera = 0; if (modo !== 'pinza' || dedos.size !== 2) return;
      const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let da = an - prev.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      const dy = m[1] - prev.m[1], otro = Math.max(Math.abs(d - prev.d), Math.abs(da) * d / 2);
      if (!this.motor.plano && Math.abs(dy) > 1.5 * otro) c.incl = lim(c.incl - dy * .22, 0, LIMITES.inclMax);
      else if (otro > .3) { c.acercar(prev.d / d, ...m); c.rumbo -= da / RAD; }
      prev = { d, a: an, m }; this.motor.mover();
    };
    n.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.hoja')) return;
      dedos.set(e.pointerId, xy(e)); this.movio = false; c.parar();
      if (dedos.size === 1) { modo = this.gira || e.button === 2 || e.shiftKey ? 'giro' : 'mano'; prev = xy(e); this.origen = prev; coger(prev); vel = [0, 0]; }
      if (dedos.size === 2) { modo = 'pinza'; const [a, b] = [...dedos.values()]; prev = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; agarre = c.tocar(...prev.m); this.movio = true; }
    });
    addEventListener('pointermove', (e) => {
      if (!dedos.has(e.pointerId)) return;
      const p = xy(e); dedos.set(e.pointerId, p);
      if (modo === 'pinza' && dedos.size === 2) { espera ||= requestAnimationFrame(pellizco); return; }
      if (!this.movio && Math.hypot(p[0] - this.origen[0], p[1] - this.origen[1]) < 5) return;
      if (!this.movio) { this.movio = true; n.classList.add('arrastra'); try { n.setPointerCapture(e.pointerId); } catch { /* el puntero ya no existe */ } }
      if (modo === 'giro') girar(p[0] - prev[0], p[1] - prev[1]); else arrastrar(p);
      const t = performance.now(), dt = Math.max(8, t - ult); vel = [(p[0] - prev[0]) / dt, (p[1] - prev[1]) / dt]; ult = t; prev = p;
    });
    const suelta = (e) => {
      if (espera) pellizco();
      if (!dedos.delete(e.pointerId)) return;
      if (dedos.size === 1) { modo = this.gira ? 'giro' : 'mano'; prev = [...dedos.values()][0]; coger(prev); return; }
      if (dedos.size) return;
      n.classList.remove('arrastra');
      if (this.movio && modo === 'mano' && Math.hypot(...vel) > .35 && performance.now() - ult < 60 && !pocoMovimiento()) { const k = c.dist / c.h * 190, r = c.rumbo * RAD, dx = -lim(vel[0], -2, 2) * k, dy = lim(vel[1], -2, 2) * k * 1.3; c.vuelo = { a: c.estado, b: { ...c.estado, x: c.x + dx * Math.cos(r) + dy * Math.sin(r), y: c.y - dx * Math.sin(r) + dy * Math.cos(r) }, t0: performance.now() - 260, ms: 760, cumbre: 0 }; this.motor.mover(); }
      setTimeout(() => { this.movio = false; }, 30);
      this.motor.mover();
    };
    addEventListener('pointerup', suelta); addEventListener('pointercancel', suelta);
    n.addEventListener('contextmenu', (e) => e.preventDefault());
    n.addEventListener('wheel', (e) => { e.preventDefault(); c.calcular(c.w, c.h); const d = lim(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240); c.acercar(Math.exp(d * (e.ctrlKey ? .008 : .0016)), ...xy(e)); this.motor.mover(); }, { passive: false });
    n.addEventListener('dblclick', (e) => { if (e.target.closest('.pin')) return; const q = c.tocar(...xy(e)); if (q) this.volar({ x: q[0], y: q[1], dist: c.dist * .5 }, 600); });
    n.addEventListener('keydown', (e) => {
      if (e.target !== n) return;
      const r = c.rumbo * RAD, k = c.dist * .12, mv = (a, b) => this.volar({ x: c.x + (a * Math.cos(r) + b * Math.sin(r)) * k, y: c.y + (-a * Math.sin(r) + b * Math.cos(r)) * k }, 180);
      const f = { ArrowLeft: () => (e.shiftKey ? this.volar({ rumbo: c.rumbo - 30 }, 300) : mv(-1, 0)), ArrowRight: () => (e.shiftKey ? this.volar({ rumbo: c.rumbo + 30 }, 300) : mv(1, 0)), ArrowUp: () => (e.shiftKey ? this.volar({ incl: c.incl + 8 }, 200) : mv(0, 1)), ArrowDown: () => (e.shiftKey ? this.volar({ incl: c.incl - 8 }, 200) : mv(0, -1)), '+': () => this.volar({ dist: c.dist * .7 }, 250), '-': () => this.volar({ dist: c.dist * 1.4 }, 250), n: () => this.volar({ rumbo: Math.round(c.rumbo / 360) * 360 }, 400) }[e.key];
      if (f) { e.preventDefault(); f(); }
    });
    new ResizeObserver(() => { this.obst = null; this.margenes(true); this.elegidos = null; this.redibujar(); }).observe(n);
  }
}
export { directorio, hitos, movil };
