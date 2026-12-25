// Noche de servicio: de 06:00 a 05:59 en Europe/Madrid. «min» son minutos de reloj
// desde las 00:00 del día en que empieza la noche: 360 = 06:00, 1510 = 01:10 (+1).
const ZONA = 'Europe/Madrid';
export const INICIO = 360, FIN = 1799, DIA = 1440;

const partes = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export function civil(epoch) {
  const p = {};
  for (const { type, value } of partes.formatToParts(new Date(epoch))) p[type] = value;
  return { fecha: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, seg: +p.second };
}

const utc = (fecha) => { const [a, m, d] = fecha.split('-').map(Number); return Date.UTC(a, m - 1, d); };
export const valida = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && new Date(utc(f)).toISOString().slice(0, 10) === f;
export const sumarDias = (fecha, n) => new Date(utc(fecha) + n * 864e5).toISOString().slice(0, 10);
export const diasEntre = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const diaSemana = (fecha) => (new Date(utc(fecha)).getUTCDay() + 6) % 7; // lunes = 0

/** Desfase de Madrid respecto a UTC, en minutos, en un instante. */
export function desfase(epoch) {
  const c = civil(epoch);
  return Math.round((utc(c.fecha) + (c.min * 60 + c.seg) * 1000 - Math.floor(epoch / 1000) * 1000) / 60000);
}

/** Instante real de un minuto de la noche. En el salto de marzo, 02:30 pasa a 03:30;
 *  en la hora repetida de octubre se toma la primera. */
export function epochDe(noche, min) {
  const ingenuo = utc(noche) + min * 60000;
  const antes = desfase(ingenuo - 3 * 36e5), despues = desfase(ingenuo + 3 * 36e5);
  const a = ingenuo - antes * 60000;
  if (antes === despues || desfase(a) === antes) return a;
  const b = ingenuo - despues * 60000;
  return desfase(b) === despues ? b : a;
}

export function nocheDe(epoch) {
  const c = civil(epoch);
  return c.min < INICIO ? { noche: sumarDias(c.fecha, -1), min: c.min + DIA } : { noche: c.fecha, min: c.min };
}

/** Fecha y minuto civiles a noche de servicio. */
export const aNoche = (fecha, min) => (min < INICIO ? { noche: sumarDias(fecha, -1), min: min + DIA } : { noche: fecha, min });
export const aCivil = (noche, min) => (min >= DIA ? { fecha: sumarDias(noche, 1), min: min - DIA } : { fecha: noche, min });

export function hora(min) {
  if (min == null) return null;
  const m = ((Math.round(min) % DIA) + DIA) % DIA;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export const horaMas = (min) => (min == null ? null : hora(min) + (min >= DIA ? ' +1' : ''));

/** «21:30» o «1:05» a minutos de la noche. */
export function leerHora(texto) {
  const m = /^\s*(\d{1,2})[:.h](\d{2})\s*$/.exec(texto || '');
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const v = +m[1] * 60 + +m[2];
  return v < INICIO ? v + DIA : v;
}

const fmt = (o) => new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...o });
const largo = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const largoAnio = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const corto = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const mes = fmt({ month: 'short' });
export const fechaLarga = (f, anio = false) => (anio ? largoAnio : largo).format(utc(f)).replace(',', '');
export const fechaCorta = (f) => corto.format(utc(f)).replace(/[.,]/g, '');
export const mesCorto = (f) => mes.format(utc(f)).replace('.', '').slice(0, 3);
export const dia = (f) => +f.slice(8);

export function relativo(f, hoy) {
  const d = diasEntre(hoy, f);
  return d === 0 ? 'Esta noche' : d === 1 ? 'Mañana' : d === -1 ? 'Anoche' : null;
}

/** Intervalos de los filtros de fecha. La semana termina el domingo. */
export function intervalo(tipo, hoy) {
  if (tipo === 'hoy') return [hoy, hoy];
  if (tipo === 'manana') return [sumarDias(hoy, 1), sumarDias(hoy, 1)];
  if (tipo === 'semana') return [hoy, sumarDias(hoy, 6 - diaSemana(hoy))];
  if (valida(tipo)) return [tipo, tipo];
  return [hoy, sumarDias(hoy, 89)];
}

export function haceCuanto(iso, ahora) {
  const h = (ahora - Date.parse(iso)) / 36e5;
  if (!Number.isFinite(h)) return 'sin fecha';
  if (h < 1) return 'hace menos de una hora';
  if (h < 24) return `hace ${Math.floor(h)} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'hace un día' : `hace ${d} días`;
}
