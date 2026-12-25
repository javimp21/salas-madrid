// Una sola copia de salas, conciertos, red y fuentes para toda la aplicación.
import { ordenar, indiceSala, indiceConcierto } from '../dominio/agenda.js';
import { valida } from '../dominio/tiempo.js';

async function json(url, defecto) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (e) { if (defecto === undefined) throw e; console.info(`Sin ${url}`); return defecto; }
}
export async function cargarDatos() {
  const [s, c, red, fuentes] = await Promise.all([json('datos/salas.json'), json('datos/conciertos.json', { conciertos: [], generado: null }), json('datos/metro.json', null), json('datos/fuentes.json', { fuentes: [] })]);
  const salas = new Map(s.salas.map((x) => [x.id, x]));
  const conciertos = ordenar((c.conciertos || []).filter((x) => x && x.id && x.titulo && salas.has(x.sala) && valida(x.noche)));
  const porSala = new Map([...salas.keys()].map((k) => [k, []]));
  for (const x of conciertos) porSala.get(x.sala).push(x);
  const indices = new Map([...salas.values()].map((x) => [x.id, indiceSala(x)]));
  const textos = new Map(conciertos.map((x) => [x.id, indiceConcierto(x, salas.get(x.sala))]));
  return { salas, conciertos, porSala, red, fuentes: fuentes.fuentes || [], generado: c.generado, porId: new Map(conciertos.map((x) => [x.id, x])), indices, textos, generos: [...new Set(conciertos.map((x) => x.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')) };
}
