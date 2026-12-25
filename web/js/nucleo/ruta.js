// Direcciones compartibles. Todo valor se valida; nunca se incluyen ubicación ni favoritos.
import { norm } from '../dominio/agenda.js';
import { valida } from '../dominio/tiempo.js';

const num = (v, a, b) => { const n = Number(v); return Number.isFinite(n) && String(v).trim() !== '' && n >= a && n <= b ? n : null; };
/** mirada = x,y,giro,inclinación,zoom — posición local de la sala; la altura la decide el modelo. */
export function leerMirada(t) {
  const p = String(t || '').split(',');
  if (p.length !== 5) return null;
  const v = [num(p[0], -120, 120), num(p[1], -120, 120), num(p[2], -3600, 3600), num(p[3], -79, 79), num(p[4], .6, 3)];
  return v.includes(null) ? null : { x: v[0], y: v[1], giro: ((v[2] % 360) + 360) % 360, incl: v[3], zoom: v[4] };
}
export const escribirMirada = (m) => [m.x.toFixed(2), m.y.toFixed(2), (((m.giro % 360) + 360) % 360).toFixed(1), m.incl.toFixed(1), m.zoom.toFixed(2)].join(',');

export function salaDe(texto, salas) {
  if (salas.has(texto)) return texto;
  const q = norm(texto).replace(/ /g, '');
  if (!q) return null;
  for (const s of salas.values()) if ([s.nombre, s.corto, ...s.alias].some((a) => norm(a).replace(/ /g, '') === q)) return s.id;
  for (const s of salas.values()) if (q.length >= 4 && s.alias.concat(s.nombre).some((a) => norm(a).replace(/ /g, '').startsWith(q))) return s.id;
  return null;
}
export function leerRuta(busqueda, { salas, conciertos }) {
  const p = new URLSearchParams(busqueda);
  const r = { lista: p.get('vista') === 'lista', sala: null, dentro: false, zona: null, mirada: null, concierto: null, ficha: false };
  if (p.has('sala')) r.sala = salaDe(p.get('sala').slice(0, 80), salas);
  if (r.sala) {
    r.lista = false; r.ficha = p.get('ficha') === '1';
    r.dentro = p.get('dentro') === '1' && !!salas.get(r.sala).interior;
    if (r.dentro) { const z = p.get('zona'); r.zona = /^[a-z0-9-]{1,24}$/.test(z || '') ? z : null; r.mirada = leerMirada(p.get('mirada')); }
  }
  const c = p.get('concierto');
  if (c && conciertos.some((x) => x.id === c)) r.concierto = c;
  const f = {};
  if (r.lista) {
    if (p.get('q')) f.q = p.get('q').slice(0, 80);
    const d = p.get('fecha'); if (['hoy', 'manana', 'semana', 'todo'].includes(d) || valida(d)) f.fecha = d;
    if (p.get('genero')) f.genero = p.get('genero').slice(0, 30);
  }
  r.filtros = f;
  r.perdido = (p.has('concierto') && !r.concierto) || (p.has('sala') && !r.sala);
  return r;
}
export function escribirRuta(r, filtros = {}) {
  const p = new URLSearchParams();
  if (r.lista) { p.set('vista', 'lista'); if (filtros.q) p.set('q', filtros.q); if (filtros.fecha && filtros.fecha !== 'todo') p.set('fecha', filtros.fecha); if (filtros.genero) p.set('genero', filtros.genero); }
  if (r.sala) { p.set('sala', r.sala); if (r.dentro) { p.set('dentro', '1'); if (r.zona) p.set('zona', r.zona); if (r.mirada) p.set('mirada', typeof r.mirada === 'string' ? r.mirada : escribirMirada(r.mirada)); } if (r.ficha) p.set('ficha', '1'); }
  if (r.concierto) p.set('concierto', r.concierto);
  const s = p.toString().replace(/%2C/g, ',');
  return s ? `?${s}` : './';
}
export const vistaDe = (r) => (r.lista ? 'lista' : r.sala ? (r.dentro ? 'dentro' : 'calle') : 'mapa');
