// Utilidades WebGL 2 y posprocesado común a la ciudad y a las salas.
import { lim } from './mat.js';

export const movil = () => matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
export const pocoMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function crearGL(lienzo) {
  const gl = lienzo.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  return { gl, hdr, aniso, maxAniso: aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 0 };
}

const CAB = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n';
export function programa(gl, vs, fs, nombre = '') {
  const p = gl.createProgram();
  const piezas = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => {
    const s = gl.createShader(t);
    gl.shaderSource(s, CAB + src); gl.compileShader(s); gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    const avisos = piezas.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p);
    throw new Error(`Sombreador ${nombre}: ${avisos}`);
  }
  piezas.forEach((s) => gl.deleteShader(s));
  const u = {}, tipos = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  let unidad = 0;
  gl.useProgram(p);
  for (let i = 0; i < n; i++) {
    const { name, type } = gl.getActiveUniform(p, i);
    const k = name.replace('[0]', '');
    u[k] = gl.getUniformLocation(p, name); tipos[k] = type;
    if (type === gl.SAMPLER_2D || type === gl.SAMPLER_2D_SHADOW) { gl.uniform1i(u[k], unidad); tipos[k] = { unidad: unidad++ }; }
  }
  const pon = {
    [gl.FLOAT]: (l, v) => (v.length ? gl.uniform1fv(l, v) : gl.uniform1f(l, v)), [gl.INT]: (l, v) => gl.uniform1i(l, v), [gl.BOOL]: (l, v) => gl.uniform1i(l, v),
    [gl.FLOAT_VEC2]: (l, v) => gl.uniform2fv(l, v), [gl.FLOAT_VEC3]: (l, v) => gl.uniform3fv(l, v), [gl.FLOAT_VEC4]: (l, v) => gl.uniform4fv(l, v),
    [gl.FLOAT_MAT4]: (l, v) => gl.uniformMatrix4fv(l, false, v), [gl.FLOAT_MAT3]: (l, v) => gl.uniformMatrix3fv(l, false, v),
  };
  return {
    p, u,
    usar(valores = {}) {
      gl.useProgram(p);
      for (const k in valores) {
        if (!(k in u) || valores[k] == null) continue;
        const t = tipos[k];
        if (t.unidad !== undefined) { gl.activeTexture(gl.TEXTURE0 + t.unidad); gl.bindTexture(gl.TEXTURE_2D, valores[k]); } else pon[t](u[k], valores[k]);
      }
      return this;
    },
  };
}

export function bufer(gl, datos, tipo = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer();
  gl.bindBuffer(tipo, b); gl.bufferData(tipo, datos, gl.STATIC_DRAW);
  return b;
}
/** Configura un VAO. attrs: [{loc,b,n,tipo,paso,desde,cada,norm,entero}] */
export function vao(gl, attrs, indices = null) {
  const v = gl.createVertexArray();
  gl.bindVertexArray(v);
  for (const a of attrs) {
    gl.bindBuffer(gl.ARRAY_BUFFER, a.b);
    gl.enableVertexAttribArray(a.loc);
    if (a.entero) gl.vertexAttribIPointer(a.loc, a.n, a.tipo, a.paso || 0, a.desde || 0);
    else gl.vertexAttribPointer(a.loc, a.n, a.tipo ?? gl.FLOAT, !!a.norm, a.paso || 0, a.desde || 0);
    if (a.cada) gl.vertexAttribDivisor(a.loc, a.cada);
  }
  if (indices) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bindVertexArray(null);
  return v;
}

export function textura(ctx, fuente, { repetir = false, mip = true, srgb = false, w, h } = {}) {
  const { gl } = ctx;
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const interno = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
  if (ArrayBuffer.isView(fuente) || fuente === null) gl.texImage2D(gl.TEXTURE_2D, 0, interno, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
  else { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, interno, gl.RGBA, gl.UNSIGNED_BYTE, fuente); }
  const m = repetir ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, m);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  if (mip && ctx.aniso) gl.texParameterf(gl.TEXTURE_2D, ctx.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, ctx.maxAniso));
  return t;
}

export async function descargar(url, aviso) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!url.endsWith('.gz')) return r.arrayBuffer();
  if (aviso) aviso(+r.headers.get('content-length') || 0);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function imagen(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

const PANTALLA = 'out vec2 v;void main(){v=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(v*2.-1.,0.,1.);}';

/** Destino HDR multimuestra + oclusión de contacto + resplandor + curva fílmica. */
export class Pospro {
  constructor(ctx) {
    this.ctx = ctx;
    const { gl } = ctx;
    this.vacio = gl.createVertexArray();
    this.pBaja = programa(gl, PANTALLA, `in vec2 v;out vec4 o;uniform sampler2D uT;uniform vec2 uP;uniform float uUmbral;
      vec3 q(vec2 d){vec3 c=texture(uT,v+d*uP).rgb;return dot(c,c)<1e9?min(c,vec3(24.)):vec3(0);}
      void main(){vec3 c=q(vec2(0))*.125+(q(vec2(-1,-1))+q(vec2(1,-1))+q(vec2(-1,1))+q(vec2(1,1)))*.125
        +(q(vec2(-2,-2))+q(vec2(2,-2))+q(vec2(-2,2))+q(vec2(2,2)))*.03125+(q(vec2(-2,0))+q(vec2(2,0))+q(vec2(0,-2))+q(vec2(0,2)))*.0625;
        if(uUmbral>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uUmbral*.6,uUmbral*1.6,l);}o=vec4(c,1);}`, 'baja');
    this.pSube = programa(gl, PANTALLA, `in vec2 v;out vec4 o;uniform sampler2D uT;uniform vec2 uP;uniform float uK;
      void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float w=(i==0?2.:1.)*(j==0?2.:1.);c+=texture(uT,v+vec2(i,j)*uP).rgb*w;}o=vec4(c/16.*uK,1);}`, 'sube');
    this.pOcl = programa(gl, PANTALLA, `in vec2 v;out vec4 o;uniform sampler2D uZ;uniform mat4 uInv;uniform vec2 uP;uniform vec2 uCerca;uniform float uRadio,uEsc;
      float lin(vec2 c){float z=texture(uZ,c).r*2.-1.;return 2.*uCerca.x*uCerca.y/(uCerca.y+uCerca.x-z*(uCerca.y-uCerca.x));}
      vec3 pos(vec2 c){float d=lin(c);vec4 r=uInv*vec4(c*2.-1.,1,1);return r.xyz/abs(r.z)*d;}
      void main(){vec3 p=pos(v);float d=-p.z;if(d>uCerca.y*.6){o=vec4(1);return;}
        vec3 a=pos(v+vec2(uP.x,0))-p,b=p-pos(v-vec2(uP.x,0));vec3 dx=abs(a.z)<abs(b.z)?a:b;
        a=pos(v+vec2(0,uP.y))-p;b=p-pos(v-vec2(0,uP.y));vec3 dy=abs(a.z)<abs(b.z)?a:b;
        vec3 n=normalize(cross(dx,dy));float r=uRadio;float sr=min(r*uEsc/d,.12);if(sr<uP.y*1.5){o=vec4(1);return;}
        float giro=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.067,.00584))))*6.283,s=0.;const int N=12;
        for(int i=0;i<N;i++){float t=(float(i)+.5)/float(N);float an=giro+t*15.;vec2 q=v+vec2(cos(an)*uP.x/uP.y,sin(an))*sr*t;vec3 w=pos(q)-p;float l=length(w);
          s+=max(dot(w/max(l,1e-4),n)-.09,0.)*smoothstep(r*1.6,r*.3,l);}
        o=vec4(clamp(1.-s*2.4/float(N),0.,1.));}`, 'oclusión');
    this.pFin = programa(gl, PANTALLA, `in vec2 v;out vec4 o;uniform sampler2D uT,uB,uO;uniform float uK,uExp,uVin,uHayO,uGrano,uSat;uniform vec2 uP;
      vec3 aces(vec3 x){x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;vec3 a=x*(x+.0245786)-.000090537,b=x*(.983729*x+.432951)+.238081;x=a/b;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
      void main(){vec3 c=texture(uT,v).rgb;if(uHayO>.5){float a=0.;for(int i=0;i<2;i++)for(int j=0;j<2;j++)a+=texture(uO,v+(vec2(i,j)*2.-1.)*uP).r;a*=.25;float l=dot(c,vec3(.3,.6,.1));c*=mix(a,1.,smoothstep(.5,2.5,l));}
        c+=texture(uB,v).rgb*uK;vec2 d=v-.5;c*=1.-uVin*dot(d,d)*1.5;float g=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(g),c,uSat),0.);c=aces(c*uExp);
        c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
        float r=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);o=vec4(c+(r-.5)*uGrano,1);}`, 'final');
  }

  destino(w, h, formato, filtro) {
    const { gl } = this.ctx;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, formato, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filtro], [gl.TEXTURE_MAG_FILTER, filtro], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  medir(w, h, muestras = 4) {
    if (this.w === w && this.h === h && this.m === muestras) return;
    this.soltar();
    const { gl, hdr } = this.ctx;
    Object.assign(this, { w, h, m: muestras });
    const fmt = hdr ? gl.RGBA16F : gl.RGBA8;
    const n = Math.min(muestras, gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES)?.[0] || 0);
    this.fbMs = gl.createFramebuffer(); this.rbC = gl.createRenderbuffer(); this.rbZ = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbMs);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rbC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rbC);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.rbZ); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rbZ);
    this.tC = this.destino(w, h, fmt, gl.LINEAR); this.tZ = this.destino(w, h, gl.DEPTH_COMPONENT24, gl.NEAREST);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tC, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tZ, 0);
    this.niveles = [];
    let a = w, b = h;
    for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) {
      a = Math.max(1, a >> 1); b = Math.max(1, b >> 1);
      const t = this.destino(a, b, fmt, gl.LINEAR), f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.niveles.push({ t, f, w: a, h: b });
    }
    const ow = Math.max(1, w >> 1), oh = Math.max(1, h >> 1);
    this.tO = this.destino(ow, oh, gl.R8, gl.LINEAR); this.fO = gl.createFramebuffer(); this.ow = ow; this.oh = oh;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fO); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tO, 0);
  }

  soltar() {
    const { gl } = this.ctx;
    if (!this.w) return;
    [this.fbMs, this.fb, this.fO, ...this.niveles.map((n) => n.f)].forEach((f) => gl.deleteFramebuffer(f));
    [this.rbC, this.rbZ].forEach((r) => gl.deleteRenderbuffer(r));
    [this.tC, this.tZ, this.tO, ...this.niveles.map((n) => n.t)].forEach((t) => gl.deleteTexture(t));
    this.w = 0;
  }

  empezar() {
    const { gl } = this.ctx;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbMs); gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  resolver() {
    const { gl } = this.ctx;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbMs); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  }

  terminar({ exposicion = 1, resplandor = 0.6, umbral = 1, vineta = 0.5, saturacion = 1, oclusion = null, destino = null, ancho, alto }) {
    const { gl } = this.ctx;
    this.resolver();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(this.vacio);
    if (oclusion) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fO); gl.viewport(0, 0, this.ow, this.oh);
      this.pOcl.usar({ uZ: this.tZ, uInv: oclusion.inversa, uP: [1 / this.ow, 1 / this.oh], uCerca: [oclusion.cerca, oclusion.lejos], uRadio: oclusion.radio, uEsc: oclusion.escala });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    let t = this.tC, w = this.w, h = this.h;
    this.niveles.forEach((n, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, n.f); gl.viewport(0, 0, n.w, n.h);
      this.pBaja.usar({ uT: t, uP: [1 / w, 1 / h], uUmbral: i ? 0 : umbral }); gl.drawArrays(gl.TRIANGLES, 0, 3);
      ({ t, w, h } = n);
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.niveles.length - 1; i > 0; i--) {
      const a = this.niveles[i], b = this.niveles[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h);
      this.pSube.usar({ uT: a.t, uP: [1 / a.w, 1 / a.h], uK: 0.85 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, destino); gl.viewport(0, 0, ancho, alto);
    this.pFin.usar({ uT: this.tC, uB: this.niveles[0].t, uO: this.tO, uK: resplandor / this.niveles.length, uExp: exposicion, uVin: vineta, uHayO: oclusion ? 1 : 0, uGrano: 0.012, uSat: saturacion, uP: [0.5 / this.ow, 0.5 / this.oh] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }
}

/** Tamaño del lienzo en píxeles reales, con techo de resolución. */
export function ajustar(lienzo, escala = 1, maximo = 2560) {
  const r = lienzo.getBoundingClientRect();
  let k = Math.min(devicePixelRatio || 1, 2) * escala;
  k = Math.min(k, maximo / Math.max(r.width, r.height, 1));
  const w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
  if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
  return { w, h, cw: r.width, ch: r.height, k: lim(k, 0.1, 4) };
}
