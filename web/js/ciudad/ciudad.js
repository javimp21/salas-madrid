// Madrid en WebGL 2: base ligera siempre dibujada y hasta seis celdas de detalle junto a la cámara.
import { Pospro, programa, bufer, vao, textura, descargar, imagen, ajustar, movil } from '../gl/motor.js';
import { ortografica, mirar, mul, tronco, visible, RAD, lim } from '../gl/mat.js';
import { atmosfera } from './atmosfera.js';
import { leerCalles, leerArboles, leerFarolas } from './columnas.js';
import * as G from './sombreadores.js';

const D = 'datos/ciudad/';
export const MAX_DETALLE = 6;

export class Relieve {
  constructor(buf) {
    const dv = new DataView(buf);
    this.n = dv.getUint32(4, true); this.x0 = dv.getFloat32(8, true); this.y0 = dv.getFloat32(12, true); this.paso = dv.getFloat32(16, true);
    this.z = new Int16Array(buf.slice(20));
  }
  en = (x, y) => {
    const n = this.n, fx = lim((x - this.x0) / this.paso, 0, n - 1.001), fy = lim((y - this.y0) / this.paso, 0, n - 1.001);
    const ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, z = this.z, i = iy * n + ix;
    const a = z[i], b = z[i + 1], c = z[i + n], d = z[i + n + 1];
    return (u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)) / 10;
  };
}

export class Ciudad {
  constructor(lienzo, ctx, camara, { alPintar, alProgreso } = {}) {
    Object.assign(this, { lienzo, ctx, gl: ctx.gl, camara, alPintar, alProgreso });
    this.movil = movil();
    this.sol = { azimut: 240, altura: 1 }; this.minuto = 1060;
    this.celdas = new Map(); this.detalle = new Map(); this.pedidas = new Set();
    this.capasVisibles = { arboles: true, calles: true };
    this.sucio = true; this.vivo = true; this.movida = 0;
    this.bucle = this.bucle.bind(this);
  }

  async cargar(info, relieve) {
    const { gl } = this;
    this.info = info; this.rel = relieve;
    const [x0, y0, nx, ny] = info.rejilla;
    this.dominio = [x0, y0, nx * info.celda, ny * info.celda];
    this.pos = new Pospro(this.ctx);
    const P = (n) => programa(gl, ...G[n], n);
    this.pg = Object.fromEntries(['MUROS', 'CUBIERTAS', 'TERRENO', 'CALLES', 'ARBOLES', 'FAROLAS', 'FONDO', 'PROFUNDIDAD_MUROS', 'PROFUNDIDAD_CUBIERTAS'].map((n) => [n, P(n)]));
    this.vacio = gl.createVertexArray();
    this.negra = textura(this.ctx, new Uint8Array([0, 0, 0, 255]), { w: 1, h: 1, mip: false });
    this.tierra = textura(this.ctx, new Uint8Array([118, 108, 84, 255]), { w: 1, h: 1, mip: false, srgb: true });
    this.crearSombra(this.movil ? 1024 : 2048);
    this.crearTerreno();
    this.arrancar();
    const avanza = (n) => { this.alProgreso?.(n); this.pedir(); };
    // Primero lo que define la imagen; los edificios llegan en una sola descarga.
    const base = this.trabajo(D + 'base.bin.gz', info.edificios.base.celdas).then((l) => { for (const c of l) this.celdas.set(c.celda, this.subirCelda(c)); this.sombraVieja = true; avanza('edificios'); });
    const color = Promise.all([
      imagen(D + (this.movil ? 'capas-m.webp' : 'capas.webp')).then((i) => { this.capas = textura(this.ctx, i); avanza('calles'); }),
      imagen(D + (this.movil ? 'orto-lejos-m.webp' : 'orto-lejos.webp')).then((i) => { this.orto = textura(this.ctx, i, { srgb: true }); avanza('suelo'); }),
      descargar(D + 'horizonte.bin.gz').then((b) => { this.crearHorizonte(b); avanza('horizonte'); }),
    ]);
    await Promise.all([base, color]);
    await this.segundaTanda(avanza);
  }

  async segundaTanda(avanza) {
    const { info, gl } = this;
    const tareas = [
      descargar(D + 'calles.bin.gz').then((b) => {
        const buf = bufer(gl, leerCalles(b, info, this.rel.en)); let d = 0;
        this.calles = info.calles.celdas.map(({ celda, n }) => { const c = { celda, n: n - 1, v: vao(gl, [{ loc: 0, b: buf, n: 4, tipo: gl.SHORT, paso: 8, desde: d, cada: 1 }, { loc: 1, b: buf, n: 4, tipo: gl.SHORT, paso: 8, desde: d + 8, cada: 1 }]) }; d += n * 8; return c; });
        avanza('calles');
      }),
      descargar(D + 'farolas.bin.gz').then((b) => { this.farolas = { n: b.byteLength / 4, v: vao(gl, [{ loc: 0, b: bufer(gl, leerFarolas(b, this.rel.en)), n: 4, tipo: gl.SHORT, paso: 8 }]) }; avanza('luces'); }),
      descargar(D + 'arboles.bin.gz').then((b) => { this.crearArboles(leerArboles(b, info, this.rel.en)); avanza('arboles'); }),
    ];
    if (info.orto?.centro) tareas.push(imagen(D + (this.movil ? 'orto-centro-m.webp' : 'orto-centro.webp')).then((i) => { this.ortoC = textura(this.ctx, i, { srgb: true }); avanza('ortofoto'); }));
    if (!this.movil) tareas.push(descargar(D + 'periferia.bin.gz').then((b) => { this.crearPeriferia(b); avanza('periferia'); }));
    await Promise.allSettled(tareas);
  }

  trabajo(url, celdas) {
    this.obrero ??= (() => {
      const w = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' }); this.esperas = new Map(); this.turno = 0;
      w.onmessage = ({ data }) => { const e = this.esperas.get(data.id); this.esperas.delete(data.id); data.error ? e[1](new Error(data.error)) : e[0](data.lista); };
      return w;
    })();
    return new Promise((ok, mal) => { const id = ++this.turno; this.esperas.set(id, [ok, mal]); this.obrero.postMessage({ id, url: new URL(url, document.baseURI).href, celdas }); });
  }

  subirCelda(c) {
    const { gl } = this;
    const b = bufer(gl, c.puntos), i = bufer(gl, c.indices, gl.ELEMENT_ARRAY_BUFFER);
    const campos = (cada, sig) => [{ loc: 0, b, n: 4, tipo: gl.SHORT, paso: 12, cada }, ...(sig ? [{ loc: 1, b, n: 4, tipo: gl.SHORT, paso: 12, desde: 12, cada }] : []),
      { loc: 2, b, n: 1, tipo: gl.UNSIGNED_SHORT, paso: 12, desde: 8, cada }, { loc: 3, b, n: 2, tipo: gl.UNSIGNED_BYTE, paso: 12, desde: 10, cada }];
    const h = this.info.celda / 2 + 90;
    return { o: c.o, n: c.n, ni: c.ni, muros: vao(gl, campos(1, true)), techo: vao(gl, campos(0, false), i), b, i,
      min: [c.o[0] - h, c.o[1] - h, -60], max: [c.o[0] + h, c.o[1] + h, c.alto + 5] };
  }

  crearTerreno() {
    const { gl, rel } = this;
    const k = this.movil ? 2 : 1, n = Math.floor((rel.n - 1) / k) + 1;
    const p = new Float32Array(n * n * 3), ind = new Uint32Array((n - 1) ** 2 * 6);
    for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++) { p[q++] = rel.x0 + i * k * rel.paso; p[q++] = rel.y0 + j * k * rel.paso; p[q++] = rel.z[j * k * rel.n + i * k] / 10; }
    for (let j = 0, q = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ind.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], q); q += 6; }
    this.terreno = { n: ind.length, v: vao(gl, [{ loc: 0, b: bufer(gl, p), n: 3 }], bufer(gl, ind, gl.ELEMENT_ARRAY_BUFFER)) };
  }

  crearHorizonte(buf) {
    const { gl } = this;
    const dv = new DataView(buf), nr = dv.getUint32(4, true), na = dv.getUint32(8, true);
    const r = new Float32Array(buf, 12, na), z = new Int16Array(buf, 12 + na * 4, nr * na);
    const p = new Float32Array(nr * na * 3), ind = [];
    for (let j = 0; j < na; j++) for (let i = 0; i < nr; i++) {
      const a = (i / nr) * Math.PI * 2, q = (j * nr + i) * 3;
      p[q] = Math.sin(a) * r[j]; p[q + 1] = Math.cos(a) * r[j]; p[q + 2] = z[j * nr + i] - (r[j] < 12500 ? 14 : 0);
      if (j < na - 1) { const s = (i + 1) % nr, b = j * nr; ind.push(b + i, b + s, b + nr + i, b + s, b + nr + s, b + nr + i); }
    }
    this.horizonte = { n: ind.length, v: vao(gl, [{ loc: 0, b: bufer(gl, p), n: 3 }], bufer(gl, new Uint32Array(ind), gl.ELEMENT_ARRAY_BUFFER)) };
  }

  crearArboles(buf) {
    const { gl } = this;
    // copa facetada: dos anillos y dos polos, con tronco fino
    const pts = [[0, 0, 1]], lados = 6;
    for (const [z, r, g] of [[.45, .82, 0], [-.35, 1, .5], [-.8, .5, 0]]) for (let i = 0; i < lados; i++) { const a = ((i + g) / lados) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r, z]); }
    const t = pts.length; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; pts.push([Math.cos(a) * .07, Math.sin(a) * .07, -.96], [Math.cos(a) * .07, Math.sin(a) * .07, -.7]); }
    const ind = [], a = (f, i) => 1 + f * lados + (i % lados);
    for (let i = 0; i < lados; i++) { ind.push(0, a(0, i), a(0, i + 1)); for (let f = 0; f < 2; f++) ind.push(a(f, i), a(f + 1, i), a(f, i + 1), a(f, i + 1), a(f + 1, i), a(f + 1, i + 1)); }
    for (let i = 0; i < 3; i++) { const u = t + i * 2, w = t + ((i + 1) % 3) * 2; ind.push(u, w, u + 1, u + 1, w, w + 1); }
    const m = bufer(gl, new Float32Array(pts.flat())), i = bufer(gl, new Uint16Array(ind), gl.ELEMENT_ARRAY_BUFFER), b = bufer(gl, buf);
    let d = 0;
    this.arboles = { n: ind.length, celdas: this.info.arboles.celdas.map(({ celda, n }) => {
      const v = vao(gl, [{ loc: 0, b: m, n: 3 }, { loc: 1, b, n: 3, tipo: gl.SHORT, paso: 8, desde: d, cada: 1 }, { loc: 2, b, n: 2, tipo: gl.UNSIGNED_BYTE, paso: 8, desde: d + 6, cada: 1 }], i);
      d += n * 8; return { celda, n, v };
    }) };
  }

  crearPeriferia(buf) {
    const { gl } = this;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], p = [];
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; p.push(...a, 0, ...b, 0, ...a, 1, ...a, 1, ...b, 0, ...b, 1); }
    p.push(...c[0], 1, ...c[1], 1, ...c[2], 1, ...c[0], 1, ...c[2], 1, ...c[3], 1);
    const b = bufer(gl, buf);
    this.pg.PERIFERIA = programa(gl, ...G.PERIFERIA, 'PERIFERIA'); this.pg.LEJANAS = programa(gl, ...G.LEJANAS, 'LEJANAS');
    this.periferia = { n: buf.byteLength / 16, v: vao(gl, [{ loc: 0, b: bufer(gl, new Float32Array(p)), n: 3 }, { loc: 1, b, n: 4, tipo: gl.SHORT, paso: 16, cada: 1 }, { loc: 2, b, n: 4, tipo: gl.UNSIGNED_SHORT, paso: 16, desde: 8, cada: 1 }]),
      luces: vao(gl, [{ loc: 0, b, n: 3, tipo: gl.SHORT, paso: 16 }, { loc: 1, b, n: 1, tipo: gl.UNSIGNED_SHORT, paso: 16, desde: 14 }]) };
  }

  crearSombra(lado) {
    const { gl } = this;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, lado, lado);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    this.sombra = { t, f, lado, m: new Float32Array(16), clave: '' };
  }

  luz(sol, minuto) { this.sol = sol; this.minuto = minuto; this.sombraVieja = true; this.pedir(); }
  origenCelda(c) { const [x0, y0, nx] = this.info.rejilla, t = this.info.celda; return [x0 + ((c % nx) + .5) * t, y0 + (Math.floor(c / nx) + .5) * t]; }

  /** Pinta solo cuando algo cambia. En movimiento baja la resolución y omite el detalle fino. */
  pedir() { this.sucio = true; if (!this.rafaga && this.vivo) { this.rafaga = requestAnimationFrame(this.bucle); } }
  arrancar() { this.vivo = true; this.pedir(); }
  detener() { this.vivo = false; cancelAnimationFrame(this.rafaga); this.rafaga = 0; }
  bucle(t) {
    this.rafaga = 0;
    if (!this.vivo || this.gl.isContextLost()) return;
    const vuela = this.camara.avanzar(t);
    if (vuela) this.mover(t);
    if (this.sucio) { this.sucio = false; const quieta = t - this.movida > 150; this.pintar(quieta); if (!quieta) { this.sucio = true; } else this.acercarDetalle(); }
    if (vuela || this.sucio) this.rafaga = requestAnimationFrame(this.bucle);
  }
  mover(t = performance.now()) { this.movida = t; this.pedir(); }

  acercarDetalle() {
    const { camara: c, info } = this;
    const [x0, y0, nx, ny] = info.rejilla, t = info.celda, foco = Math.min(c.dist, 1500);
    const r = c.rumbo * RAD, ojo = c.ojo, lejos = 3600;
    if (c.dist > 5200) return;
    const cand = [];
    for (let k = 0; k < nx * ny; k++) {
      const o = this.origenCelda(k), a = this.celdas.get(k);
      if (!a) continue;
      const cx = lim(ojo[0], o[0] - t / 2, o[0] + t / 2), cy = lim(ojo[1], o[1] - t / 2, o[1] + t / 2);
      const d = Math.hypot(cx - ojo[0], cy - ojo[1], ojo[2] * .5), delante = (o[0] - ojo[0]) * Math.sin(r) + (o[1] - ojo[1]) * Math.cos(r) > -t;
      const q = Math.hypot(o[0] - c.x, o[1] - c.y);
      if (d < lejos && delante) cand.push([d + q * .35 - foco * .1, k]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const max = this.movil ? 3 : MAX_DETALLE, elegidas = cand.slice(0, max).map((v) => v[1]);
    this.elegidas = new Set(elegidas);
    for (const [k, v] of this.detalle) if (!this.elegidas.has(k)) { this.gl.deleteVertexArray(v.muros); this.gl.deleteVertexArray(v.techo); this.gl.deleteBuffer(v.b); this.gl.deleteBuffer(v.i); this.detalle.delete(k); }
    for (const k of elegidas) {
      if (this.detalle.has(k) || this.pedidas.has(k)) continue;
      this.pedidas.add(k);
      this.trabajo(`${D}detalle/${k}.bin.gz`).then(([d]) => { if (this.vivo && this.elegidas.has(k)) { this.detalle.set(k, this.subirCelda(d)); this.sombraVieja = true; this.pedir(); } })
        .catch(() => { /* se conserva la base */ }).finally(() => this.pedidas.delete(k));
    }
  }

  lista() { const l = []; for (const [k, v] of this.celdas) l.push(this.detalle.get(k) || v); return l; }

  pintarSombra(at) {
    const { gl, camara: c, sombra: s } = this;
    const R = lim(c.dist * 1.15, 420, 3000);
    const clave = [Math.round(c.x / (R * .2)), Math.round(c.y / (R * .2)), Math.round(Math.log2(R) * 4), at.dir.map((v) => v.toFixed(3))].join();
    if (clave === s.clave && !this.sombraVieja) return;
    s.clave = clave; this.sombraVieja = false;
    const f = Math.min(c.dist, R) * .25, r = c.rumbo * RAD, z = this.rel.en(c.x, c.y);
    const cen = [c.x + Math.sin(r) * f, c.y + Math.cos(r) * f, z], L = 6000;
    s.m = mul(ortografica(-R, R, -R, R, 10, L * 2), mirar([cen[0] + at.dir[0] * L, cen[1] + at.dir[1] * L, cen[2] + at.dir[2] * L], cen));
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.viewport(0, 0, s.lado, s.lado); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    const pl = tronco(s.m), ve = this.lista().filter((k) => visible(pl, k.min, k.max));
    this.edificios(ve, this.pg.PROFUNDIDAD_MUROS, this.pg.PROFUNDIDAD_CUBIERTAS, { uVP: s.m });
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  edificios(lista, pm, pc, u) {
    const { gl } = this;
    pm.usar(u);
    for (const c of lista) { gl.uniform2fv(pm.u.uCelda, c.o); gl.bindVertexArray(c.muros); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n - 1); }
    pc.usar(u);
    for (const c of lista) { gl.uniform2fv(pc.u.uCelda, c.o); gl.bindVertexArray(c.techo); gl.drawElements(gl.TRIANGLES, c.ni, gl.UNSIGNED_INT, 0); }
  }

  pintar(quieta = true) {
    const { gl, camara: c, pg, lienzo } = this;
    const esc = this.movil ? (quieta ? .85 : .5) : quieta ? 1 : .7;
    const t = ajustar(lienzo, 1, this.movil ? 1700 : 2560);
    const w = Math.max(2, Math.round(t.w * esc)), h = Math.max(2, Math.round(t.h * esc));
    this.pos.medir(w, h, this.movil ? 2 : 4);
    c.calcular(t.cw, t.ch);
    const at = atmosfera(this.sol); this.at = at;
    if (this.celdas.size) this.pintarSombra(at);
    this.pos.empezar();
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    const m = this.minuto, tarde = lim((m - 1080) / 100, 0, 1), madrugada = 1 - lim((m - 1380) / 170, 0, 1) * .86;
    const u = { uVP: c.vp, uOjo: c.ojo, uSol: at.dir, uSolReal: at.real, uSolLuz: at.sol, uAmbCielo: at.cielo, uAmbSuelo: at.suelo, uCenit: at.cenit, uMedio: at.medio, uOpuesto: at.opuesto, uJunto: at.junto,
      uNoche: at.noche, uBruma: this.bruma ?? .000062, uCapas: this.capas || this.negra, uDominio: this.dominio, uSombra: this.sombra.t, uSombraM: this.sombra.m, uHaySombra: this.celdas.size ? 1 : 0,
      uOrto: this.orto || this.tierra, uOrtoC: this.ortoC || this.tierra, uHayC: this.ortoC ? 1 : 0, uLado: this.info.orto?.lejos || 20000,
      uVentanas: m < 480 ? .12 : .1 + .27 * tarde * madrugada, uComercio: m < 600 || m > 1330 ? .12 : .8, uDetalle: 1 };
    // la sombra se muestrea con comparador: su textura no puede quedar enlazada como destino
    pg.TERRENO.usar({ ...u, uLejos: 0 }); gl.bindVertexArray(this.terreno.v); gl.drawElements(gl.TRIANGLES, this.terreno.n, gl.UNSIGNED_INT, 0);
    if (this.horizonte) { pg.TERRENO.usar({ uLejos: 1 }); gl.bindVertexArray(this.horizonte.v); gl.drawElements(gl.TRIANGLES, this.horizonte.n, gl.UNSIGNED_INT, 0); }
    const pl = tronco(c.vp), l = this.lista().filter((k) => visible(pl, k.min, k.max));
    this.edificios(l, pg.MUROS, pg.CUBIERTAS, u);
    if (this.periferia) { pg.PERIFERIA.usar(u); gl.bindVertexArray(this.periferia.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, this.periferia.n); }
    if (this.calles && c.dist < 9000) {
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -6); pg.CALLES.usar(u);
      for (const k of this.calles) if (this.celdaVisible(pl, k.celda)) { gl.uniform2fv(pg.CALLES.u.uCelda, this.origenCelda(k.celda)); gl.bindVertexArray(k.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k.n); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if (this.arboles) {
      pg.ARBOLES.usar(u);
      for (const k of this.arboles.celdas) {
        const o = this.origenCelda(k.celda), d = Math.hypot(o[0] - c.ojo[0], o[1] - c.ojo[1], c.ojo[2]);
        if (!this.celdaVisible(pl, k.celda)) continue;
        const f = lim((1100 / d) ** 1.35, .05, 1) * (quieta ? 1 : .6) * (this.movil ? .6 : 1);
        gl.uniform2fv(pg.ARBOLES.u.uCelda, o); gl.bindVertexArray(k.v); gl.drawElementsInstanced(gl.TRIANGLES, this.arboles.n, gl.UNSIGNED_SHORT, 0, Math.ceil(k.n * f));
      }
    }
    pg.FONDO.usar({ ...u, uInv: c.inv }); gl.bindVertexArray(this.vacio); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.farolas && at.noche > .05) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      pg.FAROLAS.usar({ ...u, uEsc: h / 2 / Math.tan(.349) }); gl.bindVertexArray(this.farolas.v); gl.drawArrays(gl.POINTS, 0, this.farolas.n);
      if (this.periferia) { pg.LEJANAS.usar({ ...u, uEsc: h / 2 / Math.tan(.349) }); gl.bindVertexArray(this.periferia.luces); gl.drawArrays(gl.POINTS, 0, this.periferia.n); }
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);
    this.pos.terminar({ exposicion: at.exposicion, resplandor: .5 + at.noche * .75, umbral: 1.1 - at.noche * .35, vineta: .42, saturacion: 1.08, ancho: t.w, alto: t.h,
      oclusion: !this.movil || quieta ? { inversa: c.invP, cerca: c.cerca, lejos: c.lejos, radio: lim(c.dist * .012, 6, 26), escala: 1 / (2 * Math.tan(.349)) } : null });
    this.alPintar?.(quieta);
  }
  celdaVisible(pl, k) { const o = this.origenCelda(k), h = this.info.celda / 2 + 40; return visible(pl, [o[0] - h, o[1] - h, -60], [o[0] + h, o[1] + h, 120]); }
}
