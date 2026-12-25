// Estado de cada concierto. Es la única fuente para mapa, lista, cartel y ficha.
import { epochDe, DIA } from './tiempo.js';

export const CADUCA_H = 48;

/** Antigüedad de la lectura en horas; Infinity si no hay sello válido. */
export const antiguedad = (c, ahora) => {
  const t = Date.parse(c.comprobado || '');
  return Number.isFinite(t) && t <= ahora + 36e5 ? Math.max(0, (ahora - t) / 36e5) : Infinity;
};
export const revisar = (c, ahora) => !!c.revisar || antiguedad(c, ahora) > CADUCA_H;

export const ESTADOS = {
  directo: { texto: 'En directo confirmado', corto: 'Directo', signo: '●', orden: 0 },
  estimado: { texto: 'En curso · fin estimado', corto: 'Fin est.', signo: '◐', orden: 1 },
  calendario: { texto: 'En curso · fin de calendario', corto: 'Fin cal.', signo: '◑', orden: 2 },
  empezado: { texto: 'Ya ha empezado · fin sin confirmar', corto: 'Empezado', signo: '◔', orden: 3 },
  proximo: { texto: 'Próximo', corto: 'Próximo', signo: '○', orden: 4 },
  puertas: { texto: 'Hora de inicio por confirmar', corto: 'Hora ?', signo: '?', orden: 5 },
  terminado: { texto: 'Terminado', corto: 'Terminado', signo: '–', orden: 6 },
  posterior: { texto: 'Fechas posteriores', corto: 'Más fechas', signo: '+', orden: 7 },
  vacio: { texto: 'Sin fechas recogidas', corto: 'Sin fechas', signo: '·', orden: 8 },
  cancelado: { texto: 'Cancelado o aplazado', corto: 'Cancelado', signo: '×', orden: 9 },
};

/** Una hora 23:59 de calendario es un cierre administrativo, no un final musical. */
export function finUtil(c) {
  const f = c.fin;
  if (!f || f.min == null) return null;
  if (f.min % DIA === 1439 && f.tipo !== 'publicado') return null;
  if (c.inicio?.min != null && f.min <= c.inicio.min) return null;
  return f;
}

export function estado(c, noche, min, ahora) {
  if (c.estado === 'cancelado' || c.estado === 'aplazado') return 'cancelado';
  if (c.noche > noche) return 'posterior';
  if (c.noche < noche) return 'terminado';
  const ini = c.inicio?.min, fin = finUtil(c);
  if (ini == null) return fin && fin.tipo === 'publicado' && min >= fin.min ? 'terminado' : 'puertas';
  // Se compara en tiempo real para que los cambios de hora no muevan nada.
  const t = epochDe(noche, min);
  if (t < epochDe(noche, ini)) return 'proximo';
  if (!fin) return 'empezado';
  if (t >= epochDe(noche, fin.min)) return 'terminado';
  if (fin.tipo === 'publicado' && c.inicio.tipo !== 'estimada') return revisar(c, ahora) ? 'empezado' : 'directo';
  return fin.tipo === 'calendario' ? 'calendario' : 'estimado';
}

/** Lo que muestra el marcador de una sala: manda la actuación confirmada en curso. */
export function estadoSala(conciertos, noche, min, ahora) {
  let mejor = { estado: 'vacio', concierto: null };
  for (const c of conciertos) {
    const e = estado(c, noche, min, ahora);
    if (e === 'cancelado' || (e === 'terminado' && c.noche !== noche)) continue;
    const a = ESTADOS[e].orden, b = ESTADOS[mejor.estado].orden;
    if (a < b || (a === b && mejor.concierto && clave(c) < clave(mejor.concierto))) mejor = { estado: e, concierto: c };
  }
  return mejor;
}

export const clave = (c) => `${c.noche} ${String(c.inicio?.min ?? c.puertas?.min ?? 9999).padStart(4, '0')} ${c.titulo}`;
export const ordenar = (l) => [...l].sort((a, b) => (clave(a) < clave(b) ? -1 : 1));

/** Hora que se enseña en lista y cartel, con su significado. */
export function horaPrincipal(c) {
  if (c.inicio?.min != null) return { min: c.inicio.min, rotulo: c.inicio.tipo === 'estimada' ? 'Inicio estimado' : c.inicio.tipo === 'calendario' ? 'Según agenda' : 'Inicio' };
  if (c.puertas?.min != null) return { min: c.puertas.min, rotulo: 'Puertas' };
  return { min: null, rotulo: 'Hora por confirmar' };
}

export const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();

export function indiceSala(s) {
  const t = norm([s.nombre, ...(s.alias || []), s.barrio, s.direccion, ...(s.estaciones || [])].join(' '));
  return `${t} ${t.replace(/ /g, '')}`;
}
export function indiceConcierto(c, s) {
  return `${norm([c.titulo, ...(c.artistas || []), c.genero].join(' '))} ${s ? indiceSala(s) : ''}`;
}
export const coincide = (indice, consulta) => {
  const q = norm(consulta);
  return !q || q.split(' ').every((p) => indice.includes(p)) || (q.length > 4 && indice.includes(q.replace(/ /g, '')));
};

export function distancia(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

/** Filtros combinables. «origen» es un punto local en metros, nunca sale del navegador. */
export function filtrar(conciertos, salas, f, contexto) {
  const [desde, hasta] = contexto.intervalo;
  return ordenar(conciertos.filter((c) => {
    const s = salas.get(c.sala);
    if (!s || c.noche < desde || c.noche > hasta) return false;
    if (f.genero === '-' ? c.genero : f.genero && c.genero !== f.genero) return false;
    if (f.favoritos && !contexto.favoritos.has(c.id) && !contexto.favoritos.has(`sala:${c.sala}`)) return false;
    if (f.radio && contexto.origen && distancia(s.xy, contexto.origen) > f.radio * 1000) return false;
    return coincide(indiceConcierto(c, s), f.q);
  }));
}

/** Primera fecha que cumple el resto de filtros cuando el intervalo está vacío. */
export function siguienteFecha(conciertos, salas, f, contexto) {
  const l = filtrar(conciertos, salas, f, { ...contexto, intervalo: [contexto.intervalo[0], '9999-12-31'] });
  return l[0]?.noche || null;
}
