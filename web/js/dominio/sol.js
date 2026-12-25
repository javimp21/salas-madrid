// Posición del sol en Madrid (algoritmo de baja precisión de la NOAA, error < 0,1°).
import { epochDe, nocheDe, INICIO, FIN } from './tiempo.js';
export const LAT = 40.4168, LON = -3.7038;
const R = Math.PI / 180;

export function sol(epoch, lat = LAT, lon = LON) {
  const t = (epoch / 864e5 + 2440587.5 - 2451545) / 36525;
  const L = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360;
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * 0.000042037;
  const C = Math.sin(M * R) * (1.914602 - 0.004817 * t) + Math.sin(2 * M * R) * 0.019993 + Math.sin(3 * M * R) * 0.000289;
  const om = 125.04 - 1934.136 * t;
  const lam = L + C - 0.00569 - 0.00478 * Math.sin(om * R);
  const eps = 23.439291 - 0.0130042 * t + 0.00256 * Math.cos(om * R);
  const dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R));
  const y = Math.tan((eps * R) / 2) ** 2;
  const eq = 4 / R * (y * Math.sin(2 * L * R) - 2 * e * Math.sin(M * R) + 4 * e * y * Math.sin(M * R) * Math.cos(2 * L * R)
    - 0.5 * y * y * Math.sin(4 * L * R) - 1.25 * e * e * Math.sin(2 * M * R));
  const minutosUTC = (epoch % 864e5) / 60000;
  let H = (minutosUTC + eq + 4 * lon) / 4 - 180;
  H = ((H + 540) % 360) - 180;
  const f = lat * R, h = H * R;
  const geo = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) / R + 180;
  const g = geo / R; // refracción aproximada junto al horizonte
  const ref = g > 85 ? 0 : g > 5 ? 0.0161 / Math.tan(geo) : g > -0.575 ? (1735 - 518.2 * g + 103.4 * g * g - 12.79 * g ** 3 + 0.711 * g ** 4) / 3600 : -5.774e-3 / Math.tan(geo);
  return { azimut: (az + 360) % 360, altura: g, aparente: g + ref };
}

const memo = new Map();
/** Amanecer, mediodía solar y puesta, en minutos de reloj de la noche indicada. */
export function hitos(noche) {
  if (memo.has(noche)) return memo.get(noche);
  const alt = (m) => sol(epochDe(noche, m)).altura;
  const cruce = (a, b, sube) => {
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2; (alt(m) > -0.833) === sube ? (b = m) : (a = m); }
    return Math.round((a + b) / 2);
  };
  let mediodia = 0, mejor = -99;
  for (let m = 660; m < 960; m++) { const a = alt(m); if (a > mejor) { mejor = a; mediodia = m; } }
  const r = { amanecer: cruce(300, 720, true), mediodia, puesta: cruce(960, 1380, false), noche: 1320 };
  memo.set(noche, r);
  return r;
}

/** Portada: de día, siete minutos antes de la puesta; después, la hora real. */
export function vistaInicial(ahora) {
  const { noche, min } = nocheDe(ahora);
  const { puesta } = hitos(noche);
  return min < puesta - 7 ? { noche, min: puesta - 7, simulada: true } : { noche, min, simulada: false };
}
export const acotar = (min) => Math.min(FIN, Math.max(INICIO, Math.round(min)));
