// Piezas reutilizables de las salas y las calles. Todo es geometría propia y orientativa.
import { M, mat, Malla, Atlas } from './malla.js';
import { RAD, azar } from '../gl/mat.js';

export const C = {
  negro: mat(M.LISO, '#121214', { r: .7 }), negroMate: mat(M.TELA, '#0d0d10', { r: 1 }), metal: mat(M.METAL, '#8f9399', { r: .35, m: .9 }), hierro: mat(M.METAL, '#1b1c20', { r: .5, m: .5 }), acero: mat(M.METAL, '#c9ccd0', { r: .25, m: 1 }),
  laton: mat(M.METAL, '#b98a45', { r: .3, m: 1 }), goma: mat(M.LISO, '#0b0b0c', { r: .9 }), tolex: mat(M.TELA, '#17171a', { r: .9 }), rejaAmp: mat(M.PERFORADO, '#2a2a2e', { r: .8, k: .1 }), crema: mat(M.LISO, '#e8ddc8', { r: .6 }),
  roble: mat(M.TABLAS, '#7c5433', { r: .5, k: .4 }), nogal: mat(M.TABLAS, '#4a2f1e', { r: .42, k: .5 }), cuero: mat(M.CUERO, '#5a1f1c', { r: .38 }), vidrio: mat(M.VIDRIO, '#cfdde2', { r: .05, k: .12 }), blanco: mat(M.LISO, '#eeeae2', { r: .55 }),
  plato: mat(M.METAL, '#d9b25a', { r: .22, m: 1 }), parche: mat(M.LISO, '#efece4', { r: .5 }), vinilo: mat(M.LISO, '#0a0a0b', { r: .22 }), tela: mat(M.TELA, '#2a2426', { r: 1 }),
};
export const luz = (c, e = 6, n = false) => mat(M.LUZ, c, { e, n });
export const pintura = (c, r = .8) => mat(M.LISO, c, { r });

export class Escena {
  constructor(o = {}) {
    this.m = new Malla(o.vertices); this.at = new Atlas(o.atlas || 2048); this.luces = []; this.haces = []; this.obst = []; this.zonas = []; this.puntos = [];
    Object.assign(this, { alto: [.05, .05, .07], bajo: [.03, .025, .025], bruma: [.02, .02, .03], densidad: .012, exposicion: 1, resplandor: .7, humo: 1, reflejo: true }, o);
    this.malla = this.m; this.atlas = this.at; this.s = 1;
  }
  azar() { return azar(this.s++ * 7919 + 13); }
  entre(a, b) { return a + (b - a) * this.azar(); }
  en(t, f) { return this.m.en(t, () => f(this)); }
  /** Obstáculo del suelo en coordenadas locales de la pieza. */
  tope(w, d, { x = 0, y = 0, z0 = 0, z1 = 2, r } = {}) {
    const c = this.m.aMundo(x, y, 0), t = this.m.T, k = Math.hypot(t[0], t[1]);
    this.obst.push(r ? { x: c[0], y: c[1], r: r * k, z0: c[2] + z0, z1: c[2] + z1 } : { x: c[0], y: c[1], w: w * k, d: d * k, g: Math.atan2(t[1], t[0]), z0: c[2] + z0, z1: c[2] + z1 });
  }
  foco(p, h, c, { i = 30, a = 22, r = 14, haz = .35, sombra = false, cuerpo = true, luz: da = true } = {}) {
    const P = this.m.aMundo(...p), H = this.m.aMundo(...h);
    if (da) this.luces[sombra ? 'unshift' : 'push']({ p: P, h: H, c, i, a, r, sombra });
    if (haz) this.haces.push({ p: P, h: H, c, i: haz, a: a * .62 });
    if (cuerpo) { const d = [h[0] - p[0], h[1] - p[1], h[2] - p[2]], L = Math.hypot(...d), g = -Math.atan2(d[0], d[1]) / RAD, inc = Math.asin(d[2] / L) / RAD; this.m.en({ x: p[0], y: p[1], z: p[2], g, i: inc }, (m) => { m.en({ i: -90 }, (q) => { q.cil(0, 0, -.02, .085, .26, C.hierro, { n: 12, r2: .06, base: false }); q.disco(0, 0, -.012, .075, luz(c, 14), 12, true); }); m.barra([-.11, -.1, 0], [-.11, -.1, .22], .012, C.hierro, 4); m.barra([.11, -.1, 0], [.11, -.1, .22], .012, C.hierro, 4); m.barra([-.11, -.1, .22], [.11, -.1, .22], .012, C.hierro, 4); }); }
  }
  punto(p, c, i, r = 7, relleno = false, noct = false) { this.luces.push({ p: this.m.aMundo(...p), c, i, r, relleno, noct }); }
  /** Texto en el atlas. dibuja(g,w,h); devuelve un material y sus uv. */
  rotulo(w, h, dibuja, { e = 5, c = '#ffffff', n = false } = {}) { return { uv: this.at.poner(w, h, dibuja), m: e ? mat(M.ROTULO, c, { e, n }) : mat(M.ATLAS, c, { r: .7 }) }; }
  /** Reserva la hoja del cartel en la pared local; mira hacia −y. */
  cartel(x, y, z, alto = 1.35, torcido = -1.3) {
    const c = this.m.aMundo(x, y - .014, z), t = this.m.T, g = Math.atan2(t[1], t[0]), k = torcido * RAD, a = alto, w = a * 2 / 3;
    Object.assign(this, { hoja: { x: c[0], y: c[1], z: c[2], g, alto: a, torcido } });
    const X = [Math.cos(k), 0, -Math.sin(k)], Z = [Math.sin(k), 0, Math.cos(k)], uv = this.at.poner(480, 720, (q) => this.dibujarCartel?.(q));
    this.m.placa([x - X[0] * w / 2 - Z[0] * a / 2, y - .012, z - X[2] * w / 2 - Z[2] * a / 2], [X[0] * w, 0, X[2] * w], [Z[0] * a, 0, Z[2] * a], mat(M.ATLAS, '#ffffff', { r: .85 }), uv);
  }
  cartelito(x, y, z, w, h, r, { g = 0 } = {}) { this.m.en({ x, y, z, g }, (m) => m.placa([-w / 2, 0, 0], [w, 0, 0], [0, 0, h], r.m, r.uv)); }
}
export const letra = (g, t, x, y, fuente, color, max) => { g.font = fuente; g.fillStyle = color; g.textBaseline = 'middle'; if (max) { let n = 0; while (g.measureText(t).width > max && n++ < 40) { g.font = fuente = fuente.replace(/(\d+(?:\.\d+)?)px/, (_, v) => `${v * .95}px`); } } g.fillText(t, x, y); };
export const neon = (g, t, x, y, fuente, color, max) => { g.textAlign = 'center'; for (const [b, a] of [[22, .55], [9, .8], [0, 1]]) { g.save(); g.shadowColor = color; g.shadowBlur = b; g.globalAlpha = a; letra(g, t, x, y, fuente, b ? color : '#fff6ee', max); g.restore(); } };

// ------------------------------------------------ mobiliario
export const P = {
  taburete(e, x, y, { h = .76, asiento = C.cuero, g = 0 } = {}) {
    e.en({ x, y, g }, ({ m }) => { m.torno(0, 0, h - .07, [[.13, 0], [.185, .02], [.19, .055], [.16, .08], [0.001, .085]], asiento, { n: 14 }); m.cil(0, 0, 0, .025, h - .06, C.hierro, { n: 6 }); m.torno(0, 0, 0, [[.21, 0], [.2, .015], [.03, .04]], C.hierro, { n: 14 }); m.tubo(Array.from({ length: 12 }, (_, i) => [Math.cos(i / 12 * 6.283) * .15, Math.sin(i / 12 * 6.283) * .15, .26]), .011, C.metal, { n: 4, cerrado: true }); for (let i = 0; i < 3; i++) { const t = i / 3 * 6.283; m.barra([0, 0, .26], [Math.cos(t) * .15, Math.sin(t) * .15, .26], .009, C.metal, 3); } }); e.en({ x, y }, () => e.tope(0, 0, { r: .17, z1: h }));
  },
  silla(e, x, y, g = 0, { madera = C.nogal, asiento = madera } = {}) {
    e.en({ x, y, g }, ({ m }) => {
      m.torno(0, 0, .43, [[.19, 0], [.205, .015], [.2, .035], [0.001, .04]], asiento, { n: 14 });
      for (const [a, b] of [[-1, -1], [1, -1]]) m.barra([a * .15, b * .14, .44], [a * .19, b * .19, 0], .015, madera, 5);
      const ar = (r, z) => Array.from({ length: 9 }, (_, i) => { const t = (180 + i * 22.5) * RAD; return [Math.cos(t) * r, -.16 + Math.sin(t) * -.02 + (i > 1 && i < 7 ? .0 : 0), z + Math.sin((i / 8) * Math.PI) * .42]; });
      m.barra([-.16, .15, .44], [-.18, .2, 0], .015, madera, 5); m.barra([.16, .15, .44], [.18, .2, 0], .015, madera, 5);
      m.tubo(ar(.18, .44).map(([a, , c]) => [a, .17 + (c - .44) * .16, c]), .015, madera, { n: 5 }); m.tubo(ar(.11, .46).map(([a, , c]) => [a, .17 + (c - .46) * .16, .46 + (c - .46) * .72]), .011, madera, { n: 4 });
    });
  },
  mesaRedonda(e, x, y, { r = .34, h = .74, tapa = C.nogal, vela = '#ffb46a', pie = C.hierro, luz: conLuz = false, copas = true } = {}) {
    e.en({ x, y }, ({ m }) => {
      m.torno(0, 0, h - .035, [[r - .01, 0], [r, .01], [r, .028], [r - .012, .035], [0.001, .035]], tapa, { n: 22 }); m.cil(0, 0, .03, .032, h - .06, pie, { n: 8 }); m.torno(0, 0, 0, [[.21, 0], [.2, .02], [.05, .05]], pie, { n: 16 });
      if (vela) { m.cil(0, 0, h, .035, .075, mat(M.BOTELLA, vela, { e: 1.6 }), { n: 10 }); m.esfera(0, 0, h + .045, .014, luz(vela, 18), { n: 6, k: 1.6 }); }
      if (copas) for (let i = 0; i < 2; i++) { const t = e.azar() * 6.28; P.vaso(e, Math.cos(t) * r * .6, Math.sin(t) * r * .6, h); }
      e.tope(0, 0, { r: r * .92, z1: h }); if (conLuz) e.punto([0, 0, h + .16], vela, 1.1, 3.2);
    });
  },
  vaso(e, x, y, z) { e.m.torno(x, y, z, [[.024, 0], [.031, .11]], mat(M.VIDRIO, '#dfe8ea', { k: .3 }), { n: 8 }); if (e.azar() > .4) e.m.cil(x, y, z + .004, .024, .06, mat(M.BOTELLA, e.azar() > .5 ? '#a8551c' : '#c9a14a', { e: .1 }), { n: 8, r2: .028 }); },
  /** Barra con frente, reposapiés y encimera. Largo l en x, cliente en −y. */
  barra(e, x, y, l, { g = 0, frente = C.nogal, tapa = mat(M.TABLAS, '#3a2418', { r: .24, k: .8 }), h = 1.1, f = .62, pie = true, luzBaja } = {}) {
    e.en({ x, y, g }, ({ m }) => {
      m.caja(0, .06, 0, l, f - .2, h - .05, frente, 'xXyY'); m.caja(0, 0, h - .05, l + .08, f, .055, tapa); m.caja(0, -.19, 0, l, .06, .12, C.negro);
      m.caja(0, f / 2 + .02, h - .4, l - .1, .35, .03, C.acero);
      if (pie) { m.barra([-l / 2 + .1, -f / 2 - .02, .2], [l / 2 - .1, -f / 2 - .02, .2], .022, C.laton, 8); for (let i = 0; i <= Math.round(l / 1.3); i++) { const a = -l / 2 + .14 + i * (l - .28) / Math.round(l / 1.3); m.barra([a, -f / 2 - .02, .2], [a, -.17, .1], .012, C.laton, 5); } }
      if (luzBaja) m.caja(0, -f / 2 + .05, h - .07, l - .06, .02, .02, luz(luzBaja, 7));
      e.tope(l + .1, f + .1, { z1: h });
    });
  },
  /** Botellero retroiluminado; mira hacia −y. */
  botellero(e, x, y, z, w, { g = 0, filas = 3, luz: L = '#ffb070', fondo = pintura('#1a1412'), paso = .36, madera = C.nogal, tonos = ['#2c5a2c', '#7a4318', '#c9b27a', '#a0381f', '#d7dcd8', '#1f3b5c', '#6d1f2f'], brillo = 1 } = {}) {
    e.en({ x, y, z, g }, ({ m }) => {
      const H = filas * paso + .08; m.placa([-w / 2, .02, 0], [w, 0, 0], [0, 0, H], fondo);
      for (const s of [-1, 1]) m.caja(s * w / 2, -.1, 0, .04, .24, H, madera);
      for (let f = 0; f <= filas; f++) { m.caja(0, -.1, f * paso, w, .24, .028, madera); if (f < filas) m.caja(0, .0, f * paso + .03, w - .06, .012, .016, luz(L, 5 * brillo)); }
      for (let f = 0; f < filas; f++) for (let a = -w / 2 + .09; a < w / 2 - .07; a += e.entre(.082, .115)) {
        const c = tonos[Math.floor(e.azar() * tonos.length)], h = e.entre(.21, .27), r = e.entre(.031, .041), q = mat(M.BOTELLA, c, { e: .22 * brillo });
        m.torno(a, -.09 - e.azar() * .05, f * paso + .03, [[r * .9, 0], [r, .02], [r, h * .62], [.013, h * .78], [.013, h]], q, { n: 7 }); if (e.azar() > .35) m.torno(a, -.09, f * paso + .03 + h * .2, [[r + .012, 0], [r + .012, h * .26]], pintura(['#efe6d2', '#c8b68c', '#22252c'][Math.floor(e.azar() * 3)]), { n: 6, de: 180, a: 360 });
      }
    });
  },
  // -------------------------------------------- escenario e instrumentos
  escenario(e, x, y, w, d, h, { frente = C.negro, suelo = mat(M.TARIMA, '#2a211c', { r: .5 }), curva = 0, luzBorde } = {}) {
    e.en({ x, y }, ({ m }) => {
      if (curva) { const n = 18, P2 = [[-w / 2, d], [w / 2, d]], ar = []; for (let i = 0; i <= n; i++) { const t = i / n; ar.push([w / 2 - w * t, curva * -Math.sin(Math.PI * t)]); } const c = [...ar, P2[0], P2[1]]; m.losa(c.map((p) => p).reverse(), h, suelo); for (let i = 0; i < n; i++) { const a = ar[i], b = ar[i + 1]; m.placa([b[0], b[1], 0], [a[0] - b[0], a[1] - b[1], 0], [0, 0, h], frente); if (luzBorde) m.barra([b[0], b[1] - .01, h - .03], [a[0], a[1] - .01, h - .03], .012, luz(luzBorde, 7), 4); } } else { m.caja(0, d / 2, 0, w, d, h, frente, 'xXy'); m.caja(0, d / 2, h - .001, w, d, .001, suelo, 'Z'); m.caja(0, .015, h - .04, w, .05, .045, C.hierro); if (luzBorde) m.caja(0, -.016, h - .07, w - .04, .012, .02, luz(luzBorde, 7)); }
      e.tope(w, d + (curva ? curva : 0), { y: d / 2 - (curva || 0) / 2, z1: h + 2 });
    });
  },
  microfono(e, x, y, z, { g = 0, h = 1.42, jirafa = true } = {}) {
    e.en({ x, y, z, g }, ({ m }) => {
      m.torno(0, 0, 0, [[.14, 0], [.135, .025], [.02, .04]], C.hierro, { n: 16 }); m.barra([0, 0, .03], [0, 0, jirafa ? h - .28 : h - .05], .011, C.hierro, 6);
      const b = jirafa ? [0, -.42, h] : [0, -.03, h]; if (jirafa) { m.barra([0, .12, h - .36], [0, -.36, h - .02], .008, C.hierro, 5); m.esfera(0, 0, h - .28, .022, C.hierro, { n: 8 }); }
      m.en({ x: b[0], y: b[1], z: b[2], i: -62 }, (q) => { q.cil(0, 0, -.15, .012, .15, C.negro, { n: 8, r2: .02 }); q.esfera(0, 0, .02, .029, mat(M.PERFORADO, '#9ea1a6', { r: .4, m: .8, k: 0 }), { n: 12 }); q.torno(0, 0, .008, [[.0295, 0], [.0305, .006], [.0295, .012]], C.acero, { n: 12 }); });
    });
  },
  monitor(e, x, y, z, g = 0) { e.en({ x, y, z, g }, ({ m }) => { const w = .56; const pf = [[-.2, 0], [.2, 0], [.2, .16], [-.02, .34], [-.2, .12]]; for (const s of [-1, 1]) { const f = pf.map(([a, b]) => m.v(s * w / 2, a, b, a, b, s, 0, 0, C.tolex)); for (let i = 1; i < 4; i++) m.tri(f[0], f[i], f[i + 1], C.tolex); } for (let i = 0; i < 5; i++) { const a = pf[i], b = pf[(i + 1) % 5]; m.placa([-w / 2, a[0], a[1]], [w, 0, 0], [0, b[0] - a[0], b[1] - a[1]], i === 3 ? C.rejaAmp : C.tolex); } }); },
  ampli(e, x, y, z, { g = 0, w = .7, h = .55, color = C.tolex, tela = '#6d6558' } = {}) { e.en({ x, y, z, g }, ({ m }) => { m.caja(0, 0, 0, w, .28, h, color); m.placa([-w / 2 + .03, -.142, .04], [w - .06, 0, 0], [0, 0, h - .17], mat(M.TELA, tela, { r: 1 })); m.placa([-w / 2 + .03, -.143, h - .12], [w - .06, 0, 0], [0, 0, .08], C.metal); for (let i = 0; i < 6; i++) m.en({ x: -w / 2 + .1 + i * .08, y: -.15, z: h - .08, i: 90 }, (q) => q.cil(0, 0, 0, .013, .02, C.negro, { n: 8 })); m.esfera(w / 2 - .08, -.15, h - .08, .009, luz('#ff3a24', 12), { n: 6 }); m.barra([-.1, 0, h + .02], [.1, 0, h + .02], .012, C.goma, 5); }); },
  bateria(e, x, y, z, { g = 0, color = '#7c1f1a', texto } = {}) {
    const casco = mat(M.PULIDO, color, { r: .25 }), aro = C.acero;
    const tambor = (m, r, h) => { m.torno(0, 0, 0, [[r, 0], [r, h]], casco, { n: 22 }); m.disco(0, 0, h + .002, r * .98, C.parche, 22); m.disco(0, 0, 0, r * .98, C.parche, 22, true); for (const q of [.01, h - .015]) m.torno(0, 0, q, [[r + .012, 0], [r + .012, .022]], aro, { n: 22 }); for (let i = 0; i < 8; i++) { const t = i / 8 * 6.283; m.barra([Math.cos(t) * (r + .014), Math.sin(t) * (r + .014), .02], [Math.cos(t) * (r + .014), Math.sin(t) * (r + .014), h - .01], .006, aro, 4); } };
    e.en({ x, y, z, g }, ({ m }) => {
      m.en({ y: -.18, z: .3, i: 90 }, (q) => { tambor(q, .28, .42); if (texto) q.placa([-.2, -.2, .426], [.4, 0, 0], [0, .4, 0], texto.m, texto.uv); });
      m.en({ x: -.24, y: -.12, z: .62, i: 14, a: -8 }, (q) => tambor(q, .15, .2)); m.en({ x: .14, y: -.12, z: .62, i: 14, a: 6 }, (q) => tambor(q, .165, .22)); m.en({ x: .5, y: .22, z: .3 }, (q) => tambor(q, .2, .36)); m.en({ x: -.44, y: .26, z: .52, i: 6 }, (q) => tambor(q, .178, .14)); m.barra([-.44, .26, 0], [-.44, .26, .52], .014, aro, 5);
      const plato = (a, b, h, r, inc, al) => { m.barra([a, b, 0], [a, b, h], .012, aro, 5); for (let i = 0; i < 3; i++) { const t = i * 2.094; m.barra([a, b, .22], [a + Math.cos(t) * .24, b + Math.sin(t) * .24, 0], .009, aro, 4); } m.en({ x: a, y: b, z: h, i: inc, a: al }, (q) => { q.torno(0, 0, 0, [[r, -.012], [.05, 0], [.035, .022], [.001, .028]], C.plato, { n: 26 }); q.torno(0, 0, -.004, [[.05, 0], [r, -.012]], C.plato, { n: 26 }); }); };
      plato(-.72, .06, .86, .18, 0, 0); plato(-.6, -.35, 1.24, .22, 14, -10); plato(.62, -.3, 1.18, .25, 12, 12); m.cil(-.02, .62, .44, .17, .07, C.negro, { n: 16 }); m.cil(-.02, .62, 0, .02, .44, aro, { n: 6 });
      m.caja(0, .15, -.004, 2, 1.7, .01, mat(M.TELA, '#3a1c1c', { r: 1 }), 'Z');
    });
  },
  guitarra(e, x, y, z, { g = 0, color = '#a33a1c', bajo = false } = {}) {
    e.en({ x, y, z, g, i: 10 }, ({ m }) => { const c = mat(M.PULIDO, color, { r: .2 }), f = (s) => Array.from({ length: 20 }, (_, i) => { const t = i / 20 * 6.283; return [Math.sin(t) * (.155 + .045 * Math.cos(2 * t + .6) + .02 * Math.cos(3 * t)), s, .3 - Math.cos(t) * .2]; }); const a = f(-.022), b = f(.022); const k = m.v(0, -.024, .3, 0, 0, 0, -1, 0, c); const ia = a.map((p) => m.v(...p, p[0], p[2], 0, -1, 0, c)); ia.forEach((q, i) => m.tri(k, q, ia[(i + 1) % 20], c)); for (let i = 0; i < 20; i++) { const p = a[i], q = a[(i + 1) % 20], r = b[i]; m.placa(p, [r[0] - p[0], r[1] - p[1], 0], [q[0] - p[0], 0, q[2] - p[2]], c); } m.caja(0, -.034, .42, .048, .022, bajo ? .78 : .64, C.nogal); m.caja(-.01, -.03, (bajo ? 1.2 : 1.06), .07, .02, .16, C.nogal); m.caja(0, -.032, .22, .07, .016, .03, C.acero); m.caja(0, -.032, .32, .07, .014, .035, C.negro); });
    e.en({ x, y, z, g }, ({ m }) => { m.barra([0, .12, 0], [0, .05, .62], .01, C.hierro, 4); m.barra([-.16, -.12, 0], [0, .06, .3], .01, C.hierro, 4); m.barra([.16, -.12, 0], [0, .06, .3], .01, C.hierro, 4); });
  },
  teclado(e, x, y, z, { g = 0, w = 1.2 } = {}) { e.en({ x, y, z, g }, ({ m }) => { m.caja(0, 0, .84, w, .32, .09, C.negro); m.placa([-w / 2 + .05, .02, .936], [w - .1, 0, 0], [0, .13, 0], C.blanco); for (let i = 0; i < w * 24; i++) if (![2, 6].includes(i % 7)) m.caja(-w / 2 + .085 + i * .0415, .11, .936, .02, .08, .012, C.negro, 'xXyZ'); m.barra([-w / 2 + .15, 0, .84], [w / 2 - .15, 0, 0], .014, C.hierro, 5); m.barra([w / 2 - .15, 0, .84], [-w / 2 + .15, 0, 0], .014, C.hierro, 5); }); },
  /** Piano de cola: teclado hacia −y. */
  pianoCola(e, x, y, z, { g = 0, lacado = mat(M.PULIDO, '#0b0b0d', { r: .08 }) } = {}) {
    e.en({ x, y, z, g }, ({ m }) => {
      const p = [[-.74, 0], [.74, 0], [.74, .5]]; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([.74 - 1.02 * (t * t * (3 - 2 * t)) - (t > .8 ? (t - .8) * .9 : 0), .5 + 1.28 * t + (t > .85 ? .05 : 0)]); } p.push([-.66, 1.82], [-.74, 1.7]);
      m.losa(p, .98, lacado); m.losa(p, .68, lacado, true); p.forEach((a, i) => { const b = p[(i + 1) % p.length]; m.placa([a[0], a[1], .68], [b[0] - a[0], b[1] - a[1], 0], [0, 0, .3], lacado); });
      m.caja(0, -.15, .7, 1.48, .32, .06, lacado); m.placa([-.61, -.29, .775], [1.22, 0, 0], [0, .15, 0], C.blanco); for (let i = 0; i < 51; i++) if (![2, 6].includes(i % 7)) m.caja(-.598 + i * .0235, -.19, .775, .012, .09, .012, C.negro, 'xXyZ'); for (const s of [-1, 1]) m.caja(s * .68, -.15, .76, .12, .32, .07, lacado);
      m.en({ x: -.74, y: .3, z: 1, a: -38 }, (q) => { const t = p.slice(2).map(([a, b]) => [a + .74, b - .3]); t.push([0, 0]); q.losa(t, .02, lacado); q.losa(t, 0, lacado, true); }); m.barra([.45, .75, .98], [.27, .75, 1.76], .012, lacado, 5);
      m.en({ y: .1, z: 1, i: -16 }, (q) => q.caja(0, 0, 0, .7, .02, .24, lacado)); for (const [a, b] of [[-.6, .1], [.6, .1], [-.45, 1.5]]) m.torno(a, b, 0, [[.03, 0], [.04, .06], [.05, .5], [.07, .68]], lacado, { n: 10 });
      m.caja(0, -.62, .46, .72, .34, .07, C.negro); for (const s of [-1, 1]) m.caja(s * .3, -.62, 0, .05, .3, .46, lacado); e.tope(1.5, 2.6, { y: .7, z1: 1.2 });
    });
  },
  pianoPared(e, x, y, z, { g = 0, madera = mat(M.PULIDO, '#2b1810', { r: .2 }) } = {}) { e.en({ x, y, z, g }, ({ m }) => { m.caja(0, .15, 0, 1.5, .32, 1.2, madera); m.caja(0, -.12, .62, 1.5, .28, .1, madera); m.placa([-.61, -.25, .725], [1.22, 0, 0], [0, .14, 0], C.blanco); for (let i = 0; i < 51; i++) if (![2, 6].includes(i % 7)) m.caja(-.598 + i * .0235, -.16, .725, .012, .085, .012, C.negro, 'xXyZ'); for (const s of [-1, 1]) m.caja(s * .7, -.13, 0, .08, .24, .62, madera); m.caja(0, -.02, 1.0, .8, .02, .02, madera); m.caja(0, .15, 1.2, 1.54, .36, .03, madera); m.cil(0, -.62, .44, .18, .06, C.negro, { n: 14 }); m.cil(0, -.62, 0, .03, .44, madera, { n: 8 }); e.tope(1.5, 1.1, { y: -.2, z1: 1.2 }); }); },
  altavoz(e, x, y, z, { g = 0, w = .5, h = .8, d = .45, i = 0 } = {}) { e.en({ x, y, z, g, i }, ({ m }) => { m.caja(0, 0, 0, w, d, h, C.tolex); m.placa([-w / 2 + .02, -d / 2 - .004, .02], [w - .04, 0, 0], [0, 0, h - .04], C.rejaAmp); m.en({ y: -d / 2 - .001, z: h * .36, i: 90 }, (q) => q.torno(0, 0, 0, [[w * .4, 0], [w * .38, .012], [w * .1, -.02]], C.goma, { n: 18 })); }); },
  /** Subgrave con cabeza y trípode o pila junto al escenario. */
  pila(e, x, y, { g = 0, z = 0, alto = 2 } = {}) { e.en({ x, y, z, g }, () => { P.altavoz(e, 0, 0, 0, { w: .72, h: .62, d: .7 }); for (let i = 0; i < alto; i++) P.altavoz(e, 0, .05, .62 + i * .72, { w: .5, h: .72, d: .5 }); e.tope(.74, .74, { z1: 2 }); }); },
  platos(e, x, y, z, { g = 0, w = 1.9, color = '#ff7a3a' } = {}) {
    e.en({ x, y, z, g }, ({ m }) => {
      for (const s of [-1, 1]) m.en({ x: s * .52 }, (q) => { q.caja(0, 0, 0, .46, .36, .1, C.metal); q.cil(-.05, 0, .1, .165, .02, C.acero, { n: 28 }); q.cil(-.05, 0, .12, .152, .005, C.vinilo, { n: 28 }); q.disco(-.05, 0, .1262, .05, pintura(color), 18); q.cil(-.05, 0, .12, .004, .02, C.acero, { n: 6 }); q.cil(.17, .11, .1, .025, .04, C.negro, { n: 10 }); q.tubo([[.17, .11, .15], [.17, -.04, .15], [.1, -.09, .14]], .006, C.acero, { n: 5 }); q.esfera(-.2, -.15, .12, .008, luz('#ff4020', 12), { n: 6 }); });
      m.caja(0, 0, 0, .34, .36, .11, C.negro); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m.cil(-.12 + i * .08, .13 - j * .055, .11, .012, .018, C.metal, { n: 8 }); for (let i = 0; i < 4; i++) { m.caja(-.12 + i * .08, -.1, .11, .012, .09, .002, C.acero, 'Z'); m.caja(-.12 + i * .08, -.1 + (e.azar() - .5) * .05, .112, .026, .014, .012, C.blanco); for (let k = 0; k < 5; k++) m.caja(-.085 + i * .08, .02 + k * .018, .11, .008, .01, .003, luz(k > 3 ? '#ff4030' : '#48ff8a', 5), 'Z'); }
      void w;
    });
  },
  // -------------------------------------------- techo e iluminación
  bola(e, x, y, z, r = .2) { const { m } = e; const q = mat(M.AZULEJO, '#e9eef5', { r: .06, m: 1, k: 0 }); m.torno(x, y, z, Array.from({ length: 15 }, (_, i) => { const t = (-90 + i * 180 / 14) * RAD; return [Math.max(.001, Math.cos(t) * r), Math.sin(t) * r]; }), q, { n: 26, liso: false }); m.barra([x, y, z + r], [x, y, z + r + 1.5], .006, C.hierro, 4); },
  lampara(e, x, y, techo, z, { r = .17, c = '#ffb46a', i = 3, pant = C.hierro, forma = 'cono', da = true } = {}) { const { m } = e; m.barra([x, y, z + .2], [x, y, techo], .005, C.goma, 3); if (forma === 'cono') { m.torno(x, y, z, [[r, 0], [r * .92, .04], [.05, .17], [.03, .22]], pant, { n: 20 }); m.esfera(x, y, z + .045, .042, luz(c, 16), { n: 10 }); } else { m.cil(x, y, z + .14, .022, .06, C.laton, { n: 8 }); m.esfera(x, y, z + .06, .058, mat(M.VIDRIO, '#ffe2b8', { k: .25 }), { n: 12, k: 1.2 }); m.tubo([[x - .015, y, z + .1], [x - .02, y, z + .04], [x, y, z + .02], [x + .02, y, z + .04], [x + .015, y, z + .1]], .004, luz(c, 25), { n: 4 }); } if (da) e.punto([x, y, z - .05], c, i, 5.5); },
  salida(e, x, y, z, g = 0) { e.salidaR ??= e.rotulo(160, 60, (c, w, h) => { c.fillStyle = '#0d7a45'; c.fillRect(0, 0, w, h); letra(c, 'SALIDA', 52, h / 2 + 2, '700 27px Grotesk', '#effff5', 100); c.strokeStyle = '#effff5'; c.lineWidth = 4; c.beginPath(); c.moveTo(12, 30); c.lineTo(40, 30); c.moveTo(24, 18); c.lineTo(12, 30); c.lineTo(24, 42); c.stroke(); }, { e: 2.2 }); e.en({ x, y, z, g }, ({ m }) => { m.caja(0, .03, 0, .34, .05, .14, C.negro); m.placa([-.16, 0, .01], [.32, 0, 0], [0, 0, .12], e.salidaR.m, e.salidaR.uv); }); },
  puerta(e, x, y, { g = 0, w = 1.6, h = 2.15, color = pintura('#3b1414', .5), marco = C.negro, barra = true, ojos = false } = {}) { e.en({ x, y, g }, ({ m }) => { for (const s of [-1, 1]) { m.caja(s * (w / 2 + .05), 0, 0, .1, .14, h + .1, marco); m.caja(s * w / 4, 0, .01, w / 2 - .012, .05, h, color); if (barra) { m.barra([s * .06, -.07, 1.02], [s * (w / 2 - .08), -.07, 1.02], .018, C.acero, 6); } if (ojos) m.en({ x: s * w / 4, y: -.028, z: 1.55, i: 90 }, (q) => { q.torno(0, 0, 0, [[.17, 0], [.17, .02], [.13, .02], [.13, 0]], C.laton, { n: 24 }); q.disco(0, 0, .006, .13, mat(M.PULIDO, '#2a4654', { r: .08 }), 24); }); m.caja(s * w / 4, -.027, .02, w / 2 - .05, .003, .22, C.acero, 'y'); } m.caja(0, 0, h, w + .2, .14, .1, marco); }); },
  columna(e, x, y, h, { w = .4, m: q = pintura('#1b1618'), r } = {}) { e.en({ x, y }, ({ m }) => { if (r) m.torno(0, 0, 0, [[r, 0], [r, h]], q, { n: 20 }); else m.caja(0, 0, 0, w, w, h, q, 'xXyY'); e.tope(w, w, { r, z1: h }); }); },
  barandilla(e, a, b, { h = 1, z = 0, m: q = C.hierro, r = .02, paso = 1.4, medias = 2, tope = true } = {}) { const { m } = e, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / paso)), za = a[2] ?? z, zb = b[2] ?? z, p = (t, k) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, za + (zb - za) * t + k]; m.barra(p(0, h), p(1, h), r * 1.25, q, 7); for (let i = 1; i <= medias; i++) m.barra(p(0, h * i / (medias + 1)), p(1, h * i / (medias + 1)), r * .7, q, 5); for (let i = 0; i <= n; i++) m.barra(p(i / n, 0), p(i / n, h), r, q, 6); if (tope) { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; e.en({ x: c[0], y: c[1], z: Math.min(za, zb), g: Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD }, () => e.tope(L, .08, { z1: h + .3 })); } },
  escalera(e, x, y, { g = 0, w = 1.2, n = 8, h = .18, f = .28, m: q = C.nogal, zanca = true } = {}) { e.en({ x, y, g }, ({ m }) => { for (let i = 0; i < n; i++) { m.caja(0, f * (i + .5), zanca ? 0 : i * h, w, f, zanca ? (i + 1) * h : h, q, 'xXyZ'); m.caja(0, f * i + .015, (i + 1) * h - .012, w, .03, .014, C.laton, 'yZ'); } }); },
  planta(e, x, y, { h = .9, maceta = pintura('#7a4a34'), r = .16, z = 0, hojas = 13, color = '#2f5d34' } = {}) { e.en({ x, y, z }, ({ m }) => { m.torno(0, 0, 0, [[r * .75, 0], [r, .3], [r * 1.06, .31], [r * .92, .33]], maceta, { n: 14 }); m.disco(0, 0, .29, r * .92, mat(M.TIERRA, '#33241a'), 12); const v = mat(M.HOJA, color); for (let i = 0; i < hojas; i++) { const t = i * 2.4, L = h * e.entre(.55, 1), a = e.entre(.25, .85), W = e.entre(.03, .06); m.tejido(2, 5, (s, q) => { const o = (s - .5) * 2 * W * Math.sin(Math.PI * Math.min(1, q * .92 + .08)), rr = L * a * q, z2 = .3 + L * (q - q * q * a * .75); return [Math.cos(t) * rr - Math.sin(t) * o, Math.sin(t) * rr + Math.cos(t) * o, z2]; }, v); } }); },
  /** Palmera: tronco anillado y palmas arqueadas con foliolos. */
  palmera(e, x, y, z, { h = 5, inc = 0, giro = 0, hoja = '#2fae9f', palmas = 17, L = 2.3, r = .15, tronco = '#8a5f3c' } = {}) {
    e.en({ x, y, z, g: giro }, ({ m }) => {
      const eje = (t) => [inc * t * t, 0, h * t], tr = mat(M.CORTEZA, tronco); m.tubo(Array.from({ length: 13 }, (_, i) => eje(i / 12)), r, tr, { n: 12 }); m.torno(0, 0, 0, [[r * 1.7, 0], [r * 1.15, .35], [r, .6]], tr, { n: 12 });
      const c = eje(1), v = mat(M.HOJA, hoja); m.esfera(c[0], 0, c[2], r * 1.5, tr, { n: 10, k: 1.3 });
      for (let i = 0; i < palmas; i++) {
        const t = i * 2.39996, sube = 1.05 - 1.5 * (i / palmas) + e.entre(-.1, .1), l = L * e.entre(.86, 1.08), nerv = (q) => { const f = l * (q * Math.cos(sube * (1 - q * .55))), al = l * (Math.sin(sube) * q - .62 * q * q * q - .16 * q * q); return [c[0] + Math.cos(t) * f, Math.sin(t) * f, c[2] + r + al]; };
        const n = 24, ej = Array.from({ length: n + 1 }, (_, k) => nerv(k / n)); m.tubo(ej.filter((_, k) => k % 3 === 0), .014, v, { n: 3 });
        for (let k = 2; k < n; k++) { const q = k / n, a = ej[k], b = ej[Math.min(n, k + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ld = Math.hypot(...d), D = d.map((w) => w / ld), S = [-Math.sin(t), Math.cos(t), 0], lf = .66 * Math.sin(Math.PI * Math.min(1, q * .8 + .16)) * (l / 2.3) * e.entre(.88, 1.1); for (const s of [-1, 1]) { const u = [D[0] * .62 + S[0] * s * .78, D[1] * .62 + S[1] * s * .78, D[2] * .62 - .34 - .3 * q], w = .021 + .016 * Math.sin(Math.PI * q); const base1 = [a[0] - D[0] * w, a[1] - D[1] * w, a[2] - D[2] * w], base2 = [a[0] + D[0] * w, a[1] + D[1] * w, a[2] + D[2] * w], me = [a[0] + u[0] * lf * .55, a[1] + u[1] * lf * .55, a[2] + u[2] * lf * .45], pu = [a[0] + u[0] * lf, a[1] + u[1] * lf, a[2] + u[2] * lf - .1]; const N = [D[1] * u[2] - D[2] * u[1], D[2] * u[0] - D[0] * u[2], D[0] * u[1] - D[1] * u[0]].map((V) => V * s); const id = [base1, base2, [me[0] + D[0] * w * .8, me[1] + D[1] * w * .8, me[2]], [me[0] - D[0] * w * .8, me[1] - D[1] * w * .8, me[2]], pu].map((p, j) => m.v(...p, j * .1, q, ...N, v)); m.tri(id[0], id[1], id[2], v); m.tri(id[0], id[2], id[3], v); m.tri(id[3], id[2], id[4], v); } }
      }
    });
  },
};
