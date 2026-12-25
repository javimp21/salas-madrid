// Luz de Madrid según la altura del sol. Colores en espacio lineal; es ambientación, no meteorología.
import { RAD, lim, mezcla, linea } from '../gl/mat.js';

// altura: cenit, medio, horizonte opuesto, horizonte junto al sol, luz del sol (rgb·i), ambiente cielo, ambiente suelo, exposición, noche
const T = [
  [60, '#2f63a6', '#7aa9d6', '#c3d6e3', '#d5e0e6', [3.1, 2.9, 2.6], [.42, .55, .74], [.30, .27, .22], .86, 0],
  [22, '#34639f', '#86add2', '#cdd6da', '#ecdfc8', [3.0, 2.6, 2.05], [.38, .48, .64], [.28, .24, .19], .9, 0],
  [8, '#33588c', '#8fa8c2', '#cfc3bb', '#ffdcae', [3.1, 2.1, 1.15], [.30, .37, .50], [.25, .19, .14], 1.0, .02],
  [2, '#2c4678', '#8a90b4', '#a99db4', '#f7ae78', [4.2, 2.05, .80], [.34, .37, .54], [.29, .205, .16], 1.42, .22],
  [-.5, '#22365f', '#6f709c', '#83799c', '#f08f5c', [2.2, .82, .30], [.27, .30, .48], [.22, .15, .13], 1.5, .48],
  [-4, '#152447', '#3d4775', '#4f5180', '#d0705a', [.12, .06, .05], [.135, .16, .30], [.10, .075, .08], 1.55, .8],
  [-8, '#0b1631', '#1b2a4d', '#2a335a', '#6b4f63', [.02, .02, .04], [.052, .070, .145], [.035, .03, .038], 1.62, .96],
  [-14, '#060c1d', '#0d1730', '#18233f', '#1d2742', [.03, .04, .075], [.030, .042, .092], [.022, .020, .027], 1.72, 1],
].map((f) => [f[0], ...f.slice(1, 5).map(linea), ...f.slice(5)]);

const mez = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mezcla(v, b[i], t)) : mezcla(a, b, t));

export function atmosfera({ azimut, altura }) {
  let i = 0;
  while (i < T.length - 2 && altura < T[i + 1][0]) i++;
  const t = lim((T[i][0] - altura) / (T[i][0] - T[i + 1][0]), 0, 1);
  const f = T[i].map((v, k) => mez(v, T[i + 1][k], t));
  const az = azimut * RAD, al = Math.max(altura, .6) * RAD;
  let dir = [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)];
  const noche = f[9];
  if (altura < -5) { // de noche, una luna tenue da volumen a los tejados
    const k = lim((-5 - altura) / 5, 0, 1);
    const l = [-.42, .35, .84];
    dir = dir.map((v, j) => mezcla(v, l[j], k)); const n = Math.hypot(...dir); dir = dir.map((v) => v / n);
  }
  const real = [Math.sin(az) * Math.cos(altura * RAD), Math.cos(az) * Math.cos(altura * RAD), Math.sin(altura * RAD)];
  return { cenit: f[1], medio: f[2], opuesto: f[3], junto: f[4], sol: f[5], cielo: f[6], suelo: f[7], exposicion: f[8], noche, dir, real, altura };
}

export const CIELO = `uniform vec3 uCenit,uMedio,uOpuesto,uJunto,uSolReal;uniform float uNoche;
vec3 cielo(vec3 d){float h=max(d.z,0.);vec2 s=normalize(uSolReal.xy+1e-5),e=normalize(d.xy+1e-5);float c=dot(s,e)*.5+.5;
 float bajo=1.-smoothstep(.05,.6,uSolReal.z);
 vec3 hz=mix(uOpuesto,uJunto,pow(c,mix(2.,7.,bajo)));vec3 rosa=mix(uMedio,vec3(.62,.27,.30),bajo*.55*(1.-uNoche*uNoche));vec3 r=mix(hz,mix(uMedio,rosa,pow(c,2.5)*bajo),smoothstep(0.,.15,h));
 r=mix(r,uCenit,smoothstep(.09,.72,h));float m=max(dot(normalize(d),uSolReal),0.);
 r+=uJunto*(pow(m,48.)*.55+pow(m,7.)*.16)*bajo*(1.-uNoche*.85);return r;}
vec3 niebla(vec3 col,vec3 p,vec3 ojo,float k){vec3 v=p-ojo;float l=length(v);vec3 d=v/l;float b=1./420.;
 float zz=max(ojo.z,0.)*b;float op=k*l*exp(-zz)*(abs(d.z)<1e-4?1.:(1.-exp(-l*d.z*b))/(l*d.z*b));
 float f=1.-exp(-op);vec3 n=cielo(vec3(d.xy,.012));return mix(col,n,clamp(f,0.,.985));}`;
