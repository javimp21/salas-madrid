// Vista de calle e interior: cámara a pie, cartel, puntos de vista y controles.
import { $, h, boton, botonIcono, externo, anunciar } from '../nucleo/dom.js';
import { movil, pocoMovimiento } from '../gl/motor.js';
import { lim, mezcla, RAD, vueltaCorta, linea } from '../gl/mat.js';
import { atmosfera } from '../ciudad/atmosfera.js';
import { sol } from '../dominio/sol.js';
import { epochDe } from '../dominio/tiempo.js';
import { esMovil } from '../ui/panel.js';
import { Nave } from './nave.js';
import { Papel, dibujarHoja } from './papel.js';
import { Render } from './render.js';

const OJO = 1.64;
const INTERIORES = { arena: () => import('./arena.js') };
const fuentes = () => Promise.all(['900 italic 40px Barlow', '700 30px Grotesk', '700 40px Caveat', '700 23px Kalam', '400 15px Kalam', '500 14px DM'].map((f) => document.fonts.load(f).catch(() => 0)));

export class Visor {
  constructor(app) {
    this.app = app; this.nodo = $('#escena'); this.teclas = new Set(); this.palanca = [0, 0]; this.cam = { ojo: [0, -9, OJO], giro: 0, incl: 0, zoom: 1, margen: {} }; this.pie = 0;
    this.lienzo = h('canvas', { clase: 'gl', tabIndex: 0, role: 'application', 'aria-label': 'Recreación de la sala' });
    this.capa = h('div', { clase: 'capa-papel' }); this.barra = h('div', { clase: 'barra-escena' }); this.base = h('div', { clase: 'pie-escena' });
    this.mando = h('div', { clase: 'mandar vidrio', role: 'slider', tabIndex: 0, 'aria-label': 'Mando para caminar. Usa W, A, S y D', 'aria-valuetext': 'Parado', title: 'Arrastra para caminar' }, h('i'));
    this.nodo.append(this.lienzo, this.capa, this.barra, this.base, this.mando); this.gestos(); this.conMando(); this.teclado();
    addEventListener('resize', () => { if (this.visible) { this.margenes(); if (this.cartelCerca) this.acercarCartel(true); this.pintar(); } });
    this.lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.aCSS(); });
  }
  get visible() { return !this.nodo.hidden; }
  async motor() { if (this.r) return this.r; try { if (window.desveloSinWebGL) throw new Error('sin-webgl'); this.r = new Render(this.lienzo); } catch (e) { if (!/sin-webgl/.test(e.message)) console.error(e); await this.aCSS(false); } return this.r; }
  /** Alternativa sin WebGL: los mismos volúmenes con CSS 3D. */
  async aCSS(redibujar = true) { const { RenderCSS } = await import('./css3d.js'); this.caja3d?.remove(); this.caja3d = h('div', { clase: 'css3d', 'aria-hidden': 'true' }); this.lienzo.after(this.caja3d); this.r = new RenderCSS(this.caja3d); if (redibujar && this.esc) { this.preparar(); this.pintar(); this.app.avisar('El dibujo 3D se ha detenido. Sigues con la versión sencilla de la sala.'); } }

  async abrir(sala, ruta) {
    const modo = ruta.dentro ? 'dentro' : 'calle', clave = `${sala.id}:${modo}`; this.sala = sala; this.modo = modo;
    if (this.clave === clave && this.esc) { const estaba = this.visible; this.nodo.hidden = false; if (!estaba) { this.preparar(); this.luzP = null; this.situar(ruta); } this.controles(); this.margenes(); this.pintar(); return; }
    this.lista = false; this.nodo.hidden = false; this.cartelCerca = false; this.antes = null; this.camino = null; this.viaje = null; this.capa.replaceChildren(); this.papel = null; this.luzP = null; this.nodo.classList.remove('leyendo');
    await fuentes(); await this.motor();
    const fechas = (this.app.datos.porSala.get(sala.id) || []).filter((c) => c.noche >= this.app.hoy().noche);
    const pinta = (g) => dibujarHoja(g, sala, 1, fechas);
    const mod = modo === 'calle' ? await import('./calle.js') : INTERIORES[sala.id] ? await INTERIORES[sala.id]() : await import('./interiores.js');
    const esc = await mod.construir(sala, pinta, this.app); if (this.sala !== sala || this.modo !== modo) return;
    this.clave = clave; this.esc = esc; esc.nombre = sala.nombre; this.nave = esc.nave || new Nave(esc); this.preparar();
    if (esc.hoja) { this.papel = new Papel(this, sala, fechas); this.capa.append(this.papel.nodo); this.papel.repartir(); }
    this.margenes(); this.situar(ruta); this.controles(); this.pintar(); this.lista = true;
    this.lienzo.setAttribute('aria-label', modo === 'calle' ? `Fachada de ${sala.nombre}. Arrastra o usa las flechas para mirar.` : `Interior de ${sala.nombre}. Arrastra o usa las flechas para mirar y W, A, S, D para caminar.`);
  }
  preparar() { this.r.at = this.atmosfera(); this.r.cargar(this.esc); }
  /** Luz real de la noche elegida, girada al sistema de la fachada. */
  atmosfera() { const t = this.app.tiempo, s = sol(epochDe(t.noche, t.min)); return atmosfera({ azimut: s.azimut - ((this.sala.rumbo || 0) + 180), altura: s.altura }); }
  situar(ruta) {
    const e = this.esc, m = ruta.mirada, p = e.puntos.find((q) => q.id === ruta.zona) || e.puntos[0]; this.punto = p.id;
    if (m && this.modo === 'dentro') { const q = this.nave.cerca(m.x, m.y, (p.z ?? 0) + .3) || p; this.poner({ x: q.x, y: q.y, z: q.z, giro: m.giro, incl: m.incl, zoom: m.zoom }); if (!ruta.zona) this.punto = null; } else this.poner(p);
  }
  poner(p) { const z = p.z ?? this.nave.suelo(p.x, p.y, 1) ?? 0; Object.assign(this.cam, { ojo: [p.x, p.y, z + (p.alto ?? OJO)], giro: p.giro || 0, incl: p.incl ?? 0, zoom: p.zoom || 1 }); this.pie = z; }
  cerrar() { this.nodo.hidden = true; cancelAnimationFrame(this.raf); this.raf = 0; this.rafaga = false; this.teclas.clear(); this.plano?.cerrar?.(); }
  /** Al salir a la ciudad se suelta la sala; el mapa y la calle no conviven en memoria. */
  direccion() { if (this.modo !== 'dentro' || !this.esc) return { zona: this.punto, mirada: null }; const c = this.cartelCerca ? this.antes : this.cam; return { zona: this.punto || this.esc.zonaDe?.(c.ojo) || null, mirada: { x: c.ojo[0], y: c.ojo[1], giro: c.giro, incl: c.incl, zoom: c.zoom } }; }
  margenes() {
    const p = $('#panel'), con = this.app.panel?.abierto, m = { izq: 0, der: 0, arr: 0, aba: 0 };
    if (con && !esMovil()) { const r = p.getBoundingClientRect(); if (r.left < innerWidth / 2 && r.width < innerWidth * .8) m.izq = r.right; else m.der = innerWidth - r.left; }
    if (this.plano?.abierto && !m.izq) { const r = this.plano.nodo.getBoundingClientRect(); if (r.width > innerWidth * .7) m.aba = innerHeight - r.top; else m.izq = r.right; }
    this.cam.margen = m; if (this.visible) { if (this.cartelCerca) this.acercarCartel(true); this.pintar(); }
  }
  escapar() { if (!this.visible) return false; if (this.app.panel.abierto) return false; if (this.plano?.abierto) { this.plano.cerrar(); return true; } if (this.cartelCerca) { this.alejarCartel(); return true; } return false; }

  // ------------------------------------------------ controles
  controles() {
    const { sala, modo, esc, app } = this, dentro = modo === 'dentro', cerca = this.cartelCerca;
    const ir = (d) => app.ir(d);
    this.barra.replaceChildren(h('div', { clase: 'vidrio' }, cerca ? boton('bt', 'atras', 'Alejarme', () => this.alejarCartel(), { 'data-foco': 'alejar' }) : dentro ? boton('bt', 'atras', 'Fachada', () => ir({ dentro: false, zona: null, mirada: null, concierto: null, ficha: false }), { 'data-foco': 'fachada' }) : boton('bt', 'atras', 'Mapa', () => app.volverAlMapa(), { 'data-foco': 'mapa' })),
      cerca ? h('span') : h('div', { clase: 'vidrio' }, botonIcono('atras', 'Girar a la izquierda', () => this.girar(-30)), botonIcono('encuadrar', 'Centrar la vista', () => this.centrar()), botonIcono('adelante', 'Girar a la derecha', () => this.girar(30)), botonIcono('ojo', 'Vista limpia', () => app.vistaLimpia()), dentro && botonIcono('compartir', 'Compartir esta vista', () => app.compartir(sala.nombre))));
    const enlace = sala.enlaces?.[0];
    const quien = h('div', { clase: 'quien' }, h('small', {}, `Recreación · ${dentro ? 'Interior orientativo' : 'Fachada'}`), h('h1', {}, sala.nombre), dentro && enlace && externo(enlace[1], `${enlace[0]} ↗`));
    const zonas = dentro && h('div', { clase: 'zonas vidrio', role: 'group', 'aria-label': 'Puntos de vista' }, esc.plano && h('button', { type: 'button', 'aria-pressed': String(!!this.plano?.abierto), 'data-foco': 'plano', onclick: () => this.abrirPlano() }, 'Plano'), esc.puntos.filter((p) => !p.oculto).map((p) => h('button', { type: 'button', 'aria-pressed': String(this.punto === p.id || (p.grupo && this.esc.puntos.find((q) => q.id === this.punto)?.grupo === p.grupo)), onclick: () => this.irPunto(p.id) }, p.nombre)));
    const acc = h('div', { clase: 'acciones vidrio' }, boton('bt pl', 'sitio', 'Ficha', () => ir({ ficha: true, concierto: null }), { 'data-foco': 'ficha-sala' }), !dentro && sala.interior && boton('bt pl', 'puerta', 'Entrar', () => ir({ dentro: true, zona: null, mirada: null, concierto: null, ficha: false }), { 'data-foco': 'entrar' }), esc.hoja && boton('bt pri', 'cartel', 'Cartel', () => this.acercarCartel(), { 'data-foco': 'cartel' }));
    this.base.replaceChildren(...(cerca ? [] : [quien, zonas, acc].filter(Boolean))); this.mando.hidden = !dentro || cerca;
  }
  irPunto(id) { const p = this.esc.puntos.find((q) => q.id === id); if (!p) return; this.camino = null; this.punto = id; const z = p.z ?? this.nave.suelo(p.x, p.y, 1) ?? 0; this.viajar({ ojo: [p.x, p.y, z + (p.alto ?? OJO)], giro: p.giro, incl: p.incl ?? 0, zoom: p.zoom || 1 }, 1100, () => { this.pie = z; }); this.controles(); anunciar(p.nombre); this.marcarRuta(); }
  marcarRuta() { this.app.ruta.zona = this.punto; }
  async abrirPlano() { const { Plano } = await import('./plano-arena.js'); if (this.plano?.esc !== this.esc) { this.plano?.nodo.remove(); this.plano = new Plano(this); } this.plano.abrir(); }
  /** Cambio de sitio sin camino a pie: otra grada, la pista o la tarima. */
  saltar(q) { this.camino = null; this.punto = null; this.viajar({ ojo: [q.x, q.y, q.z + OJO], giro: q.giro ?? this.cam.giro, incl: q.incl ?? this.cam.incl, zoom: q.giro == null ? this.cam.zoom : 1 }, 1100, () => { this.pie = q.z; }); this.controles(); }
  girar(g) { if (this.cartelCerca) return; this.viajar({ giro: this.cam.giro + g }, 380); }
  centrar() { const p = this.esc.puntos.find((q) => q.id === this.punto) || this.esc.puntos[0]; if (this.modo === 'calle' || this.punto) this.irPunto(p.id); else this.viajar({ incl: 0, zoom: 1 }, 400); }
  abrirPuerta() { if (this.modo !== 'calle' || this.cartelCerca) return; if (this.sala.interior) this.app.ir({ dentro: true, zona: null, mirada: null, concierto: null, ficha: false }); else this.app.ir({ ficha: true, concierto: null }); }

  // ------------------------------------------------ cartel
  destinoCartel() {
    const c = this.esc.hoja, m = this.cam.margen, W = innerWidth - m.izq - m.der, H = innerHeight, bajo = H < 500, arr = bajo ? 0 : 64, px = bajo ? Math.min(W * .86, 540) * 1.5 : Math.min((H - arr) * .955, W * .95 * 1.5, 940);
    const M0 = this.r.matrices({ ...this.cam, zoom: 1 }, innerWidth, innerHeight), D = c.alto * (H / 2) / Math.tan(M0.fov / 2) / px, N = [Math.sin(c.g), -Math.cos(c.g)], u = px / c.alto; this.panMax = bajo ? Math.max(0, (px * 1.03 - (H - 58)) / 2 / u) : 0; this.pan ??= this.panMax;
    return { ojo: [c.x + N[0] * D, c.y + N[1] * D, c.z + (bajo ? lim(this.pan, -this.panMax, this.panMax) + 29 / u : arr / 2 / u)], giro: vueltaCorta(this.cam.giro, -c.g / RAD), incl: 0, zoom: 1 };
  }
  acercarCartel(ajuste = false) {
    if (!this.papel) return;
    if (!this.cartelCerca) { this.antes = { ojo: [...this.cam.ojo], giro: this.cam.giro, incl: this.cam.incl, zoom: this.cam.zoom }; this.camino = null; this.cartelCerca = true; this.pan = undefined; this.controles(); this.nodo.classList.add('leyendo'); this.papel.nodo.classList.add('cerca'); anunciar(`Cartel de ${this.sala.nombre}`); requestAnimationFrame(() => (this.papel.ul.querySelector('button') || $('[data-foco=alejar]'))?.focus({ preventScroll: true })); } else if (!ajuste) return;
    this.viajar(this.destinoCartel(), ajuste ? 0 : 950);
  }
  alejarCartel() { if (!this.cartelCerca) return; this.cartelCerca = false; this.nodo.classList.remove('leyendo'); this.papel.nodo.classList.remove('cerca'); this.controles(); const a = this.antes; this.antes = null; this.viajar(a, 850); requestAnimationFrame(() => $('[data-foco=cartel]')?.focus({ preventScroll: true })); }

  // ------------------------------------------------ entrada
  gestos() {
    const L = this.nodo, pts = new Map(); let movido = 0, t0 = 0, sep = 0, v = [0, 0];
    const vale = (e) => e.target === this.lienzo || this.caja3d?.contains(e.target) || e.target === this.papel?.abre || (this.cartelCerca && this.panMax && this.papel.nodo.contains(e.target));
    L.addEventListener('pointerdown', (e) => { if (!vale(e) || e.button > 1) return; pts.set(e.pointerId, [e.clientX, e.clientY]); movido = 0; t0 = performance.now(); this.abreP = e.target === this.papel?.abre; if (!this.cartelCerca) this.viaje = null; v = [0, 0]; this.inercia = null; if (pts.size === 2) { const [a, b] = [...pts.values()]; sep = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); movido += Math.abs(dx) + Math.abs(dy); if (movido < 5) return;
      if (this.cartelCerca) { if (this.panMax) { const c = this.esc.hoja, u = this.pxCartel || 300; this.pan = lim(this.pan + dy / u, -this.panMax, this.panMax); void c; this.acercarCartel(true); } return; }
      if (pts.size === 2) { const [a, b] = [...pts.values()], s = Math.hypot(a[0] - b[0], a[1] - b[1]); this.cam.zoom = lim(this.cam.zoom * s / (sep || s), .6, 3); sep = s; } else { L.classList.add('arrastra'); const k = this.gradosPx(); this.cam.giro -= dx * k; this.cam.incl = lim(this.cam.incl + dy * k, -79, 79); v = [-dx * k, dy * k]; } this.punto = null; this.pintar(true);
    });
    const fin = (e) => {
      if (!pts.delete(e.pointerId)) return; L.classList.remove('arrastra');
      if (e.type === 'pointerup' && movido < 7 && performance.now() - t0 < 600) { if (!this.abreP && !this.cartelCerca) this.tocar(e.clientX, e.clientY); } else if (!pts.size && !this.cartelCerca && !pocoMovimiento() && Math.hypot(...v) > .25) { this.inercia = v; this.pintar(true); } else this.pintar();
      if (movido >= 7) { const f = (q) => { q.stopPropagation(); q.preventDefault(); }; L.addEventListener('click', f, { capture: true, once: true }); setTimeout(() => L.removeEventListener('click', f, { capture: true }), 60); }
    };
    addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
    L.addEventListener('wheel', (e) => { if (e.target.closest?.('.zonas,.plano')) return; e.preventDefault(); if (this.cartelCerca) { if (this.panMax) { this.pan = lim(this.pan - e.deltaY / 400, -this.panMax, this.panMax); this.acercarCartel(true); } else if (e.deltaY > 30) this.alejarCartel(); return; } this.cam.zoom = lim(this.cam.zoom * Math.exp(-e.deltaY * .0011), .6, 3); this.pintar(true); }, { passive: false });
  }
  gradosPx() { return (this.M ? this.M.fov / RAD : 58) / innerHeight; }
  rayo(px, py) { const W = innerWidth, H = innerHeight, p = this.M.p, v = this.M.v, a = (px / W * 2 - 1 + p[8]) / p[0], b = (1 - py / H * 2 + p[9]) / p[5]; const d = [a * v[0] + b * v[1] - v[2], a * v[4] + b * v[5] - v[6], a * v[8] + b * v[9] - v[10]], l = Math.hypot(...d); return d.map((q) => q / l); }
  tocar(px, py) {
    if (!this.M) return; const d = this.rayo(px, py), o = this.cam.ojo;
    if (this.modo === 'calle') { const t = (0 - o[1]) / d[1], x = o[0] + d[0] * t, z = o[2] + d[2] * t, q = this.esc.puerta; if (t > 0 && q && x > q[0] && x < q[1] && z > 0 && z < q[2]) this.abrirPuerta(); return; }
    const b = this.nave.tocar(o, d, this.pie); if (!b) return; const a = { x: o[0], y: o[1], z: this.pie }, r = this.nave.ruta(a, b); if (!r?.length) { if (b.salto) this.saltar(b); return; }
    if (pocoMovimiento()) { this.cam.ojo = [b.x, b.y, b.z + OJO]; this.pie = b.z; this.punto = null; this.controles(); this.pintar(); return; } this.camino = r; this.pintar(true);
  }
  conMando() {
    let id = null; const mv = (e) => { const r = this.mando.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R, l = Math.max(1, Math.hypot(x, y)); this.palanca = [x / l, -y / l]; this.mando.firstChild.style.transform = `translate(${x / l * R * .55}px,${y / l * R * .55}px)`; this.camino = null; this.pintar(true); };
    this.mando.addEventListener('pointerdown', (e) => { id = e.pointerId; this.mando.setPointerCapture(id); mv(e); e.preventDefault(); }); this.mando.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); });
    const f = () => { id = null; this.palanca = [0, 0]; this.mando.firstChild.style.transform = ''; }; this.mando.addEventListener('pointerup', f); this.mando.addEventListener('pointercancel', f); this.mando.addEventListener('lostpointercapture', f);
  }
  teclado() {
    const T = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'b' };
    addEventListener('keydown', (e) => { if (!this.visible || this.cartelCerca || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || $('#panel').contains(e.target) || document.querySelector('#emergentes').contains(e.target)) return; const k = T[e.code]; if (k) { if (k.length === 1 && 'lrub'.includes(k)) e.preventDefault(); this.teclas.add(k); this.viaje = null; this.camino = null; this.pintar(true); } else if (e.key === '+' || e.key === '-') { this.cam.zoom = lim(this.cam.zoom * (e.key === '+' ? 1.12 : .89), .6, 3); this.pintar(); } else if (e.key === 'Enter' && e.target === this.lienzo) this.abrirPuerta(); });
    addEventListener('keyup', (e) => this.teclas.delete(T[e.code])); addEventListener('blur', () => this.teclas.clear());
  }

  // ------------------------------------------------ bucle
  viajar(b, ms, fin) { const c = this.cam; if (pocoMovimiento()) ms = 0; if (!ms) { Object.assign(c, b, { ojo: b.ojo ? [...b.ojo] : c.ojo }); this.viaje = null; fin?.(); this.pintar(); return; } this.viaje = { a: { ojo: [...c.ojo], giro: c.giro, incl: c.incl, zoom: c.zoom }, b: { ojo: b.ojo || c.ojo, giro: vueltaCorta(c.giro, b.giro ?? c.giro), incl: b.incl ?? c.incl, zoom: b.zoom ?? c.zoom }, t0: null, ms, fin }; this.inercia = null; this.pintar(true); }
  pintar(mueve = false) { if (mueve) this.rafaga = true; this.raf ||= requestAnimationFrame((t) => this.cuadro(t)); }
  paso(t) {
    const dt = Math.min(.05, (t - (this.tA || t - 16)) / 1000); this.tA = t; const c = this.cam; let sigue = false;
    if (this.viaje) { const v = this.viaje; v.t0 ??= t; const k = lim((t - v.t0) / v.ms, 0, 1), s = k * k * k * (k * (6 * k - 15) + 10); c.ojo = v.a.ojo.map((q, i) => mezcla(q, v.b.ojo[i], s)); for (const q of ['giro', 'incl', 'zoom']) c[q] = mezcla(v.a[q], v.b[q], s); if (k >= 1) { this.viaje = null; v.fin?.(); } sigue = true; }
    if (this.inercia) { c.giro += this.inercia[0]; c.incl = lim(c.incl + this.inercia[1], -79, 79); this.inercia = this.inercia.map((q) => q * .9); if (Math.hypot(...this.inercia) < .02) this.inercia = null; sigue = true; }
    const T = this.teclas, g = 75 * dt; if (T.size) { if (T.has('l')) c.giro -= g; if (T.has('r')) c.giro += g; if (T.has('u')) c.incl = lim(c.incl + g * .7, -79, 79); if (T.has('b')) c.incl = lim(c.incl - g * .7, -79, 79); sigue = true; if ('lrub'.split('').some((q) => T.has(q))) this.punto = null; }
    if (this.modo === 'dentro' && !this.viaje) {
      let x = this.palanca[0] + (T.has('d') ? 1 : 0) - (T.has('a') ? 1 : 0), y = this.palanca[1] + (T.has('w') ? 1 : 0) - (T.has('s') ? 1 : 0); const l = Math.hypot(x, y);
      if (l > .05) { const f = 2.5 * dt * Math.min(1, l) / l * (this.esc.paso || 1), r = c.giro * RAD; [x, y] = [x * f, y * f]; this.andar(x * Math.cos(r) + y * Math.sin(r), -x * Math.sin(r) + y * Math.cos(r)); sigue = true; } else if (this.camino?.length) { const q = this.camino[0], dx = q.x - c.ojo[0], dy = q.y - c.ojo[1], d = Math.hypot(dx, dy), v = 3.1 * dt; if (d < v + .02) { this.andar(dx, dy); this.camino.shift(); } else this.andar(dx / d * v, dy / d * v); sigue = true; if (!this.camino.length) this.camino = null; }
      const zo = this.pie + OJO; if (!this.cartelCerca && Math.abs(c.ojo[2] - zo) > .002 && this.modo === 'dentro' && this.suave) { c.ojo[2] = mezcla(c.ojo[2], zo, Math.min(1, dt * 9)); sigue = true; } else if (this.suave) { c.ojo[2] = zo; this.suave = false; }
    }
    return sigue;
  }
  andar(dx, dy) { const c = this.cam, p = this.nave.mover({ x: c.ojo[0], y: c.ojo[1], z: this.pie }, dx, dy); c.ojo = [p.x, p.y, c.ojo[2]]; this.pie = p.z; this.suave = true; if (this.punto) { this.punto = null; this.controles(); } }
  cuadro(t) {
    this.raf = 0; if (!this.visible || !this.esc) { this.rafaga = false; return; }
    const sigue = this.paso(t), mov = sigue || this.rafaga, m = movil(); this.dib = (this.dib || 0) + 1;
    this.M = this.r.dibujar(this.cam, mov && !this.quietoYa ? { escala: m ? .58 : this.lento ? .6 : .85, muestras: m || this.lento ? 0 : 2 } : { escala: m ? .85 : 1, muestras: 4 }); this.papelear();
    const dt = performance.now() - t; if (mov) this.lento = dt > 42;
    if (sigue) { this.raf = requestAnimationFrame((q) => this.cuadro(q)); clearTimeout(this.fin); } else { this.tA = 0; if (mov) { clearTimeout(this.fin); this.fin = setTimeout(() => { this.rafaga = false; this.pintar(); }, 130); } }
  }
  papelear() {
    if (!this.papel || !this.M) return; const c = this.esc.hoja, o = this.cam.ojo, N = [Math.sin(c.g), -Math.cos(c.g)], fr = (o[0] - c.x) * N[0] + (o[1] - c.y) * N[1], d = Math.hypot(o[0] - c.x, o[1] - c.y), u = [Math.cos(c.g), Math.sin(c.g)], w = c.alto / 3, z = c.alto * .46;
    let ve = this.cartelCerca || (fr > .15 && d < 26); if (ve && !this.cartelCerca && this.modo === 'dentro') for (const [a, b] of [[0, 0], [w, z], [-w, z], [w, -z], [-w, -z]]) if (!this.nave.despejado(o, [c.x + u[0] * a + N[0] * .12, c.y + u[1] * a + N[1] * .12, c.z + b])) { ve = false; break; }
    this.luzP ??= this.luzCartel(c, N); const l = this.luzP; this.papel.colocar(this.M.vp, innerWidth, innerHeight, c, ve, this.cartelCerca ? Math.max(l, .93) : l);
    if (this.cartelCerca) this.pxCartel = innerHeight / 2 / Math.tan(this.M.fov / 2) / Math.max(.2, fr);
    const cc = this.esc; if (cc.alPintar) cc.alPintar(this);
  }
  /** Brillo de la hoja según las mismas luces de la escena. */
  luzCartel(c, N) {
    const e = this.esc, at = this.r.at, am = e.exterior ? at.cielo.map((v, i) => (v + at.suelo[i]) / 2) : e.alto; let l = am[0] * .3 + am[1] * .6 + am[2] * .1;
    if (e.exterior) { const d = at.dir[0] * N[0] + at.dir[1] * N[1]; l += Math.max(0, d) * at.sol[1] * .7; }
    for (const q of e.luces) { const v = [q.p[0] - c.x, q.p[1] - c.y, q.p[2] - c.z], D = Math.hypot(...v), nl = (v[0] * N[0] + v[1] * N[1]) / D, w = 1 - (D / (q.r || 12)) ** 4; if (nl <= 0 || w <= 0) continue; let at2 = w * w / (D * D + .06); if (q.a) { const h2 = q.h.map((s, i) => s - q.p[i]), L = Math.hypot(...h2), cs = -(h2[0] * v[0] + h2[1] * v[1] + h2[2] * v[2]) / (L * D), k = Math.cos(q.a * RAD); if (cs < k) continue; at2 *= Math.min(1, (cs - k) / ((1 - k) * .45)); } const col = typeof q.c === 'string' ? linea(q.c) : q.c; l += (col[0] * .3 + col[1] * .6 + col[2] * .1) * q.i * at2 * nl; }
    const x = l * .85 * (e.exterior ? at.exposicion : 1) * (e.exposicion || 1), y = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return lim(y ** (1 / 2.2) * 1.06, .2, 1);
  }
}
