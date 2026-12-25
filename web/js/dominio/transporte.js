// Último metro. Nunca es tiempo real: compara el cierre de cada boca con el último tren publicado.
import { hora } from './tiempo.js';
export const VELOCIDAD = 4000, ANDEN = 5;                 // m/h a pie y minutos de boca a andén
export const CADUCA_RED = 30, CADUCA_VERSION = 60;        // días

export const paseoMin = (metros) => (Number.isFinite(metros) && metros >= 0 ? Math.ceil((metros * 60) / VELOCIDAD) : null);

/** Estado de la red: válida, o por qué no se puede calcular. */
export function vigencia(red, ahora) {
  const dias = (iso) => (ahora - Date.parse(iso)) / 864e5;
  if (!red) return { ok: false, motivo: 'No hay datos de la red de Metro.' };
  const c = dias(red.consultada);
  if (!Number.isFinite(c) || c < -1) return { ok: false, motivo: 'La red de Metro no tiene una fecha de consulta válida.' };
  if (c > CADUCA_RED) return { ok: false, motivo: `La red de Metro se consultó hace ${Math.floor(c)} días y ha caducado.` };
  const v = red.versiones || [];
  if (!v.length) return { ok: false, motivo: 'La red de Metro no indica su versión.' };
  for (const x of v) {
    const d = dias(x.fecha);
    if (!Number.isFinite(d) || d < -1 || d > CADUCA_VERSION) return { ok: false, motivo: `La capa «${x.capa}» de la red es antigua o no tiene fecha válida.` };
  }
  return { ok: true, dias: Math.max(0, Math.floor(c)) };
}

/** Tipo de día del horario oficial. En un festivo de viernes o sábado se toma el peor de los dos. */
export function tiposNoche(noche, festivos = []) {
  const d = new Date(`${noche}T12:00:00Z`).getUTCDay(), t = d === 5 ? 'V' : d === 6 ? 'S' : d === 0 ? 'DF' : 'LJ';
  return festivos.includes(noche) && t !== 'DF' ? [t, 'DF'] : [t];
}
/** Último paso de un tren esa noche: un número fijo o el del horario por tipo de día. */
export function pasoDe(tabla, noche, festivos) {
  if (tabla == null || Number.isFinite(tabla)) return tabla ?? null;
  const v = tiposNoche(noche, festivos).map((t) => tabla[t]);
  return v.every(Number.isFinite) ? Math.min(...v) : null;
}

const activo = (a, noche) => (!a.desde || a.desde <= noche) && (!a.hasta || a.hasta >= noche);
/** Avisos fechados que afectan a una estación o línea esa noche. */
export const avisosDe = (red, noche, estacion, linea) =>
  (red?.avisos || []).filter((a) => activo(a, noche) && (!a.lineas?.length || !linea || a.lineas.includes(linea))
    && (!a.estaciones?.length || !estacion || a.estaciones.includes(estacion)) && (a.lineas?.length || a.estaciones?.length));

/** Los que debe leer quien va a usar esa estación. */
export const avisosEstacion = (red, noche, estacion) => {
  const ls = red?.estaciones?.[estacion]?.lineas || [];
  return (red?.avisos || []).filter((a) => activo(a, noche) && (a.estaciones?.length || a.entre?.length ? a.estaciones?.includes(estacion) || a.entre?.includes(estacion) : a.lineas?.some((l) => ls.includes(l))));
};

/** Nochebuena y Nochevieja nunca siguen el horario normal: sin una hora publicada no se calcula. */
export const nocheEspecial = (noche) => /-12-(24|31)$/.test(noche || '');

/** Opciones de vuelta de una sala, ya clasificadas en calculables o no. */
export function opciones(red, sala, noche) {
  return (red?.salas?.[sala]?.bocas || []).map((b) => {
    const paseo = paseoMin(b.metros);
    const trenes = (b.trenes || []).map((t) => {
      const avisos = avisosDe(red, noche, b.estacion, t.linea);
      const corte = avisos.some((a) => a.corte), alterado = avisos.some((a) => a.incierto);
      const paso = t.pasos ? pasoDe(t.pasos, noche, red.festivos) : t.paso ?? null;
      const motivo = corte ? 'hay un corte anunciado' : nocheEspecial(noche) ? 'Metro cambia su horario esa noche' : alterado ? 'el servicio está alterado esos días' : t.hasta && noche > t.hasta ? 'el horario publicado acaba antes de esa noche'
        : paso == null ? t.motivo || 'no hay horario fiable' : null;
      return { ...t, paso, avisos, valido: !motivo && Number.isFinite(paso), motivo };
    });
    if (!trenes.length && avisosDe(red, noche, b.estacion, null).some((a) => a.corte)) trenes.push({ linea: null, valido: false, motivo: 'la estación está cerrada por obras' });
    const validos = trenes.filter((t) => t.valido);
    const cierre = Number.isFinite(b.cierre) ? b.cierre : null;
    let motivo = null;
    if (paseo == null) motivo = 'no se puede calcular el paseo';
    else if (cierre == null) motivo = 'no consta a qué hora cierra la boca';
    else if (!validos.length) motivo = trenes[0]?.motivo || 'no consta un último paso fiable';
    return { ...b, paseo, trenes, validos, cierre, motivo, calculable: !motivo };
  });
}

export function limite({ cierre, pasos, paseo }) {
  if (![cierre, paseo, ...pasos].every(Number.isFinite) || !pasos.length) return null;
  return Math.min(cierre, ...pasos) - paseo - ANDEN;
}

/**
 * Consejo de vuelta. «salida» y «paseo» permiten probar otras cifras sin tocar el concierto.
 * El tren considerado es el último sentido que sigue pasando: sin saber la casa, basta con llegar a uno.
 */
export function vuelta({ red, sala, noche, ahora, fin = null, salida = null, paseo = null, boca = null, tren = null }) {
  const v = vigencia(red, ahora);
  const lista = opciones(red, sala, noche).map((o) => (v.ok ? o : { ...o, calculable: false, motivo: v.motivo }));
  const buenas = lista.filter((o) => o.calculable);
  const valor = (o) => limite({ cierre: o.cierre, pasos: [Math.max(...o.validos.map((t) => t.paso))], paseo: o.paseo });
  // La que deja salir más tarde; si otra más cercana pierde 5 min o menos, compensa andar menos.
  const tope = Math.max(...buenas.map(valor));
  const elegida = (boca && lista.find((o) => o.id === boca && o.calculable))
    || buenas.filter((o) => valor(o) >= tope - ANDEN).reduce((m, o) => (!m || o.metros < m.metros ? o : m), null);
  const cercana = lista.reduce((m, o) => (o.paseo != null && (!m || o.metros < m.metros) ? o : m), null);
  if (!elegida) {
    return { ok: false, titulo: 'Vuelta sin confirmar', motivo: v.motivo || (red.oficial === false ? 'Falta el horario oficial de Metro.' : cercana ? `${cercana.estacionNombre}: ${cercana.motivo}.` : 'Sin accesos de Metro calculables.'), opciones: lista, cercana };
  }
  const t = (tren && elegida.validos.find((x) => x.linea === tren.linea && x.destino === tren.destino))
    || elegida.validos.reduce((m, x) => (!m || x.paso > m.paso ? x : m), null);
  const andar = paseo ?? elegida.paseo;
  const lim = limite({ cierre: elegida.cierre, pasos: [t.paso], paseo: andar });
  const referencia = salida ?? fin;
  const margen = referencia == null ? null : lim - referencia;
  const porque = cercana && cercana.id !== elegida.id && cercana.metros < elegida.metros
    ? `${cercana.estacionNombre} está más cerca, pero ${cercana.calculable ? `su último tren pasa a las ${hora(Math.max(...cercana.validos.map((x) => x.paso)))}` : cercana.motivo}.` : null;
  let titulo;
  if (margen == null) titulo = `Salir antes de ${hora(lim)}`;
  else if (margen >= 0) titulo = margen === 0 ? 'Llegas justo' : `Te sobran ${margen} min`;
  else titulo = `Te faltan ${-margen} min`;
  return { ok: true, titulo, limite: lim, margen, paseo: andar, boca: elegida, tren: t, cercana, porque, opciones: lista, sinFin: referencia == null };
}

/** Avisos sobre la hora que prueba la persona. */
export function validarSalida(c, min) {
  if (min == null) return 'Escribe una hora válida, por ejemplo 01:10.';
  if (c.inicio?.min != null && min < c.inicio.min) return `Es antes del inicio (${hora(c.inicio.min)}).`;
  if (c.inicio?.min == null && c.puertas?.min != null && min < c.puertas.min) return `Es antes de la apertura de puertas (${hora(c.puertas.min)}).`;
  return null;
}

/** Atenuación por tramos: cada uno se apaga tras su último paso, no al cerrar las bocas. */
export function brilloTramo(t, min, avisos = [], noche = null, festivos = []) {
  const tramo = { hasta: pasoDe(t.hasta, noche, festivos) };
  if (avisos.some((a) => a.corte)) return { nivel: 0.35, corte: true };
  if (tramo.hasta == null) return { nivel: min >= 1470 ? 0.4 : 1, incierto: min >= 1470 };
  const d = tramo.hasta - min;
  return { nivel: d >= 0 ? 1 : Math.max(0.12, 1 + d / 12), incierto: false };
}
