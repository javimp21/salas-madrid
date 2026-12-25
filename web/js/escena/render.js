// Dibuja una escena ya construida: sombras fijas, reflejo del suelo, materiales, vidrio, haces y revelado.
import { crearGL, programa, bufer, vao, textura, Pospro, ajustar, movil } from '../gl/motor.js';
import { perspectiva, ortografica, mirar, mul, invertir, tronco, visible, RAD, suma, linea } from '../gl/mat.js';
import { FONDO } from '../ciudad/sombreadores.js';
import { VS, FS, VS_SOMBRA, FS_SOMBRA, HAZ } from './materiales.js';

const PASO = 32;
const ATR = (b) => [{ loc: 0, b, n: 3, paso: PASO }, { loc: 1, b, n: 2, paso: PASO, desde: 12 }, { loc: 2, b, n: 3, tipo: 5120, norm: true, paso: PASO, desde: 20 }, { loc: 3, b, n: 1, tipo: 5121, entero: true, paso: PASO, desde: 23 }, { loc: 4, b, n: 4, tipo: 5121, norm: true, paso: PASO, desde: 24 }, { loc: 5, b, n: 4, tipo: 5121, norm: true, paso: PASO, desde: 28 }];
export const FOV_BASE = 58;

export class Render {
  constructor(lienzo) {
    this.lienzo = lienzo; this.ctx = crearGL(lienzo);
    if (!this.ctx) throw new Error('sin-webgl');
    const { gl } = this.ctx;
    this.pos = new Pospro(this.ctx); this.vacio = gl.createVertexArray();
    this.negro = textura(this.ctx, new Uint8Array([0, 0, 0, 255]), { w: 1, h: 1, mip: false });
    this.tSomb = gl.createTexture(); this.lado = movil() ? 1024 : 2048;
    gl.bindTexture(gl.TEXTURE_2D, this.tSomb); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.lado, this.lado);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fSomb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSomb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tSomb, 0); gl.drawBuffers([gl.NONE]);
    this.recursos = [];
  }
  get gl() { return this.ctx.gl; }
  prog(n) { this.P ??= {}; return this.P[n] ??= n === 'base' ? programa(this.gl, VS, FS, 'sala') : n === 'inst' ? programa(this.gl, `#define INST\n${VS}`, FS, 'butacas') : n === 'sbase' ? programa(this.gl, VS_SOMBRA, FS_SOMBRA) : n === 'sinst' ? programa(this.gl, `#define INST\n${VS_SOMBRA}`, FS_SOMBRA) : n === 'haz' ? programa(this.gl, ...HAZ, 'haz') : programa(this.gl, ...FONDO, 'cielo'); }

  soltar() { const { gl } = this; for (const r of this.recursos) r(gl); this.recursos = []; this.esc = null; }
  malla(m) {
    const { gl } = this, d = m.datos(), b = bufer(gl, d.vertices), i = bufer(gl, d.indices, gl.ELEMENT_ARRAY_BUFFER), v = vao(gl, ATR(b), i);
    this.recursos.push((g) => { g.deleteBuffer(b); g.deleteBuffer(i); g.deleteVertexArray(v); });
    return { v, b, i, n: d.nSolidos, nv: d.nVidrios };
  }
  cargar(e) {
    this.soltar(); const { gl } = this; this.esc = e;
    this.base = this.malla(e.malla);
    if (e.atlas) { const c = e.atlas.c; this.tAtlas = textura(this.ctx, c, { srgb: true }); const t = this.tAtlas; this.recursos.push((g) => g.deleteTexture(t)); } else this.tAtlas = this.negro;
    // Textos: el lienzo tiene el origen arriba; las uv ya lo compensan.
    this.inst = (e.instancias || []).map((x) => {
      const b = bufer(gl, x.datos); this.recursos.push((g) => g.deleteBuffer(b));
      const con = (m) => { const q = this.malla(m); gl.bindVertexArray(q.v); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const l of [6, 7]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, (l - 6) * 16); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null); return q; };
      return { b, cerca: con(x.cerca), medio: x.medio && con(x.medio), lejos: con(x.lejos), bloques: x.bloques, d1: x.d1 || 9, d2: x.d2 || 30 };
    });
    this.luces(e.luces); this.haces(e.haces || []);
    this.sucia = true;
  }
  luces(l) {
    const n = Math.min(16, l.length), P = new Float32Array(64), C = new Float32Array(64), D = new Float32Array(64);
    l.slice(0, 16).forEach((q, i) => {
      P.set([...q.p, q.r || 12], i * 4); C.set([...(typeof q.c === 'string' ? linea(q.c) : q.c), q.i * (q.noct ? Math.max(.04, this.at?.noche ?? 1) : 1)], i * 4);
      if (q.a) { const d = [q.h[0] - q.p[0], q.h[1] - q.p[1], q.h[2] - q.p[2]], L = Math.hypot(...d); D.set([d[0] / L, d[1] / L, d[2] / L, Math.cos(q.a * RAD)], i * 4); } else D.set([0, 0, -1, q.relleno ? -2 : -1], i * 4);
    });
    Object.assign(this, { nL: n, uLP: P, uLC: C, uLD: D, focos: l });
  }
  haces(l) {
    const { gl } = this, d = [], N = 18;
    for (const q of l) {
      const e = [q.h[0] - q.p[0], q.h[1] - q.p[1], q.h[2] - q.p[2]], L = Math.hypot(...e), D = e.map((v) => v / L), s = Math.abs(D[2]) > .9 ? [1, 0, 0] : [0, 0, 1];
      const a = [D[1] * s[2] - D[2] * s[1], D[2] * s[0] - D[0] * s[2], D[0] * s[1] - D[1] * s[0]], m = Math.hypot(...a); a.forEach((v, i) => { a[i] = v / m; });
      const b = [D[1] * a[2] - D[2] * a[1], D[2] * a[0] - D[0] * a[2], D[0] * a[1] - D[1] * a[0]], c = typeof q.c === 'string' ? linea(q.c) : q.c, r0 = q.r0 ?? .06, r1 = Math.tan(q.a * RAD) * L;
      const v = (i, t) => { const w = (i / N) * Math.PI * 2, r = r0 + (r1 - r0) * t; d.push(...[0, 1, 2].map((j) => q.p[j] + D[j] * L * t + (a[j] * Math.cos(w) + b[j] * Math.sin(w)) * r), ...c, q.i ?? .4, ...q.p, ...e); };
      for (let i = 0; i < N; i++) { v(i, 0); v(i + 1, 0); v(i + 1, 1); v(i, 0); v(i + 1, 1); v(i, 1); }
    }
    this.nHaz = d.length / 13; if (!this.nHaz) return;
    const b = bufer(gl, new Float32Array(d)), v = vao(gl, [{ loc: 0, b, n: 3, paso: 52 }, { loc: 1, b, n: 4, paso: 52, desde: 12 }, { loc: 2, b, n: 3, paso: 52, desde: 28 }, { loc: 3, b, n: 3, paso: 52, desde: 40 }]);
    this.vHaz = v; this.recursos.push((g) => { g.deleteBuffer(b); g.deleteVertexArray(v); });
  }

  geometria(prog, vp, ojo, extra, vidrio, reflejo) {
    const { gl } = this, p = this.prog(prog).usar(extra), tr = this.inst.length ? tronco(vp) : null;
    if (vidrio) { if (!this.base.nv) return; gl.bindVertexArray(this.base.v); gl.drawElements(gl.TRIANGLES, this.base.nv, gl.UNSIGNED_INT, this.base.n * 4); return; }
    gl.bindVertexArray(this.base.v); gl.drawElements(gl.TRIANGLES, this.base.n, gl.UNSIGNED_INT, 0); void p;
    if (!this.inst.length || extra.sinInst) return;
    this.prog(prog === 'base' ? 'inst' : 'sinst').usar(extra); let dib = 0;
    for (const x of this.inst) for (const q of x.bloques) {
      if (!reflejo && !visible(tr, q.min, q.max)) continue;
      const d = Math.hypot(Math.max(q.min[0] - ojo[0], 0, ojo[0] - q.max[0]), Math.max(q.min[1] - ojo[1], 0, ojo[1] - q.max[1]), Math.max(q.min[2] - ojo[2], 0, ojo[2] - q.max[2]));
      const m = reflejo ? x.lejos : d < x.d1 ? x.cerca : d < x.d2 && x.medio ? x.medio : x.lejos; dib += q.n;
      gl.bindVertexArray(m.v); gl.bindBuffer(gl.ARRAY_BUFFER, x.b); for (const l of [6, 7]) gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, q.desde * 32 + (l - 6) * 16);
      gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, q.n);
    }
    this.instancias = dib;
  }
  sombras() {
    const { gl, esc, lado } = this, t = lado / 2, mats = new Float32Array(64), q = [];
    if (esc.exterior) { const d = this.at.dir; q.push(mul(ortografica(-30, 30, -22, 30, -60, 90), mirar(suma([0, -4, 2], d, 20), [0, -4, 2]))); } else this.focos.slice(0, 16).forEach((f, i) => { if (i < 4 && f.sombra && f.a) q[i] = mul(perspectiva(Math.min(f.a * 2.15, 160) * RAD, 1, .25, f.r || 12), mirar(f.p, f.h)); });
    this.nS = 0; q.forEach((m, i) => { if (m && this.nS === i) { mats.set(m, i * 16); this.nS = i + 1; } }); this.uSM = mats;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSomb); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, lado, lado); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
    for (let i = 0; i < this.nS; i++) { gl.viewport((i & 1) * t, (i >> 1) * t, t, t); const m = mats.subarray(i * 16, i * 16 + 16); this.geometria('sbase', m, [0, 0, 0], { uVP: m }); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  espejo(w, h) {
    const { gl } = this, a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); if (this.rw === a && this.rh === b) return;
    if (this.tRef) { gl.deleteTexture(this.tRef); gl.deleteRenderbuffer(this.zRef); gl.deleteFramebuffer(this.fRef); }
    this.rw = a; this.rh = b; this.tRef = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tRef);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(a, b))) + 1, this.ctx.hdr ? gl.RGBA16F : gl.RGBA8, a, b);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.zRef = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.zRef); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, a, b);
    this.fRef = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fRef); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tRef, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.zRef);
  }
  /** cam: {ojo, giro, incl, zoom, margen}. Devuelve la matriz de proyección usada. */
  matrices(cam, w, h) {
    const asp = w / h, m = cam.margen || {}, util = (w - (m.izq || 0) - (m.der || 0)) / Math.max(1, h - (m.arr || 0) - (m.aba || 0));
    const base = FOV_BASE * RAD, vert = util < 1 ? 2 * Math.atan(Math.tan(base / 2) * Math.min(1.42, 1 / Math.sqrt(Math.max(util, .3)))) : base;
    const fov = 2 * Math.atan(Math.tan(vert / 2) / cam.zoom), k = cam.fov ? cam.fov * RAD : fov, g = (cam.giro + .0113) * RAD, i = cam.incl * RAD, d = [Math.sin(g) * Math.cos(i), Math.cos(g) * Math.cos(i), Math.sin(i)];
    const p = perspectiva(k, asp, .06, this.esc?.exterior ? 900 : 260, ((m.izq || 0) - (m.der || 0)) / w, ((m.aba || 0) - (m.arr || 0)) / h);
    // Un desvío imperceptible evita vértices justo en el plano del ojo (w = 0), que algún rasterizador recorta mal.
    const ojo = [cam.ojo[0] + .0007, cam.ojo[1] + .0011, cam.ojo[2] + .0003], v = mirar(ojo, suma(ojo, d), [Math.sin(g) * -Math.sin(i), Math.cos(g) * -Math.sin(i), Math.cos(i)]);
    return { p, v, vp: mul(p, v), fov: k, dir: d };
  }
  dibujar(cam, { escala = 1, muestras = 4 } = {}) {
    const { gl, esc, ctx } = this; if (!esc || gl.isContextLost()) return null;
    const { w, h, cw, ch } = ajustar(this.lienzo, escala, movil() ? 1700 : 2400); this.pos.medir(w, h, muestras);
    const M = this.matrices(cam, cw, ch);
    if (this.sucia) { this.sombras(); this.sucia = false; }
    const at = this.at, ext = !!esc.exterior, com = {
      uAtlas: this.tAtlas, uSombra: this.tSomb, uNL: this.nL, uLP: this.uLP, uLC: this.uLC, uLD: this.uLD, uNS: this.nS, uSM: this.uSM, uExt: ext ? 1 : 0, uRes: [w, h],
      uAlto: ext ? at.cielo : esc.alto.map((v) => v * 3 * (esc.relleno ?? 1.7)), uBajo: ext ? at.suelo : esc.bajo.map((v) => v * 3 * (esc.relleno ?? 1.7)), uBruma: esc.bruma || [0, 0, 0], uDens: ext ? .0011 : esc.densidad ?? .012, uSolDir: ext ? at.dir : [0, 0, 1], uSolCol: ext ? at.sol : [0, 0, 0],
      uCenit: at?.cenit || [0, 0, 0], uMedio: at?.medio || [0, 0, 0], uOpuesto: at?.opuesto || [0, 0, 0], uJunto: at?.junto || [0, 0, 0], uSolReal: at?.real || [0, 0, 1], uNoche: at?.noche ?? 1,
    };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const ref = esc.reflejo && cam.ojo[2] > .1 && cam.ojo[2] < 14;
    if (ref) {
      this.espejo(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fRef); gl.viewport(0, 0, this.rw, this.rh); gl.depthMask(true); gl.clearColor(...(esc.bruma || [0, 0, 0]), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.geometria('base', M.vp, cam.ojo, { ...com, uVP: M.vp, uOjo: [cam.ojo[0], cam.ojo[1], -cam.ojo[2]], uEspejo: 1, uHayRef: 0, uRef: this.negro }, false, true);
      gl.bindTexture(gl.TEXTURE_2D, this.tRef); gl.generateMipmap(gl.TEXTURE_2D);
    }
    this.pos.empezar();
    const pas = { ...com, uVP: M.vp, uOjo: cam.ojo, uEspejo: 0, uHayRef: ref ? 1 : 0, uRef: ref ? this.tRef : this.negro };
    this.geometria('base', M.vp, cam.ojo, pas);
    if (ext) { gl.bindVertexArray(this.vacio); gl.depthMask(false); this.prog('cielo').usar({ ...com, uInv: invertir(M.vp), uOjo: cam.ojo }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); this.geometria('base', M.vp, cam.ojo, pas, true);
    if (this.nHaz) { gl.blendFunc(gl.ONE, gl.ONE); this.prog('haz').usar({ uVP: M.vp, uOjo: cam.ojo, uK: esc.humo ?? 1 }); gl.bindVertexArray(this.vHaz); gl.drawArrays(gl.TRIANGLES, 0, this.nHaz); }
    gl.disable(gl.BLEND); gl.depthMask(true);
    this.pos.terminar({ exposicion: ext ? at.exposicion * (esc.exposicion || 1) : esc.exposicion || 1, resplandor: esc.resplandor ?? .7, umbral: 1.1, vineta: .42, saturacion: 1.04, oclusion: { inversa: invertir(M.p), cerca: .06, lejos: ext ? 900 : 260, radio: ext ? .7 : .5, escala: .5 / Math.tan(M.fov / 2) }, ancho: w, alto: h });
    void ctx; return M;
  }
}
