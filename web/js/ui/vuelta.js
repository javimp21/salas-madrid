// Último metro: consejo, explicación y simulador.
import { h, icono, botonIcono, externo } from '../nucleo/dom.js';
import { vuelta, validarSalida, vigencia, avisosEstacion } from '../dominio/transporte.js';
import { hora, horaMas, leerHora, fechaCorta } from '../dominio/tiempo.js';
import { finUtil } from '../dominio/agenda.js';

export const linea = (red, id) => { const l = red?.lineas?.[id]; return h('span', { clase: 'lin', estilo: { '--c': l?.color || '#6b7480', '--ct': l?.texto || '#fff' }, 'aria-label': id === 'R' ? 'Ramal' : `Línea ${id}` }, id); };
export const rutaAPie = (sala, b) => `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${sala.geo[1]}%2C${sala.geo[0]}%3B${b.geo[1]}%2C${b.geo[0]}`;

export function consejo(app, c) {
  const { red } = app.datos, fin = finUtil(c);
  return vuelta({ red, sala: c.sala, noche: c.noche, ahora: app.ahora(), fin: app.revisar(c) ? null : fin?.min ?? null });
}
export function resumenVuelta(app, c) {
  const v = consejo(app, c);
  if (!v.ok) return { titulo: 'Vuelta sin confirmar', detalle: v.cercana ? v.cercana.estacionNombre : '' };
  // A mediodía el último tren no condiciona: basta con saber hasta cuándo abre la boca.
  const ini = c.inicio?.min ?? c.puertas?.min;
  if (ini != null && ini < 18 * 60 && v.margen == null) return { titulo: `Metro hasta las ${hora(v.boca.cierre)}`, detalle: `${v.boca.estacionNombre}, ${v.paseo} min a pie` };
  return { titulo: `Sal antes de ${hora(v.limite)}`, detalle: `${v.boca.estacionNombre}, ${v.paseo} min a pie` };
}

export function bloqueVuelta(app, c) {
  const { red, salas } = app.datos, sala = salas.get(c.sala), fin = finUtil(c);
  const previo = app.simulaciones.get(c.id) || {};
  const caja = h('section', { clase: 'vuelta', 'aria-label': 'Último metro' });
  const sal = h('input', { inputMode: 'numeric', autocomplete: 'off', placeholder: fin ? hora(fin.min) : '01:00', value: previo.salida ? hora(previo.salida) : '', id: 'probar-salida', maxLength: 5 });
  const pas = h('input', { type: 'number', min: 0, max: 90, step: 1, inputMode: 'numeric', value: previo.paseo ?? '', id: 'probar-paseo' });
  const titulo = h('p', { clase: 'v-tit', role: 'status' }), cuerpo = h('div', { clase: 'grupo', estilo: { display: 'grid', gap: '10px' } }), aviso = h('p', { clase: 'nota av', role: 'alert' });
  const pinta = () => {
    const salida = sal.value.trim() ? leerHora(sal.value) : null;
    const paseo = pas.value.trim() === '' ? null : Math.round(Number(pas.value));
    const malPaseo = paseo != null && !(paseo >= 0 && paseo <= 90);
    const error = sal.value.trim() ? validarSalida(c, salida) : null;
    aviso.textContent = malPaseo ? 'El paseo debe estar entre 0 y 90 minutos.' : error || '';
    const ini = c.inicio?.min ?? c.puertas?.min;
    const usa = salida != null && !(ini != null && salida < ini) ? salida : null;
    app.simulaciones.set(c.id, { salida: usa, paseo: malPaseo ? null : paseo });
    const finFirme = app.revisar(c) ? null : fin?.min ?? null;
    const v = vuelta({ red, sala: c.sala, noche: c.noche, ahora: app.ahora(), fin: finFirme, salida: usa, paseo: malPaseo ? null : paseo });
    titulo.className = 'v-tit';
    if (!v.ok) {
      titulo.textContent = 'Vuelta sin confirmar';
      const q = v.cercana;
      cuerpo.replaceChildren(h('p', { clase: 'nota' }, `${v.motivo} Consulta el horario oficial antes de salir.`), q && h('div', { clase: 'v-tren' }, ...q.trenes.map((t) => t.linea).filter((l, i, a) => a.indexOf(l) === i).map((l) => linea(red, l)), h('span', {}, h('b', {}, q.estacionNombre), h('br'), h('span', { clase: 'nota' }, `A unos ${paseo ?? q.paseo} min a pie. `, externo(rutaAPie(sala, q), 'Ver la ruta')))), ...avisos(q), ...alternativas(v, q));
      return;
    }
    const base = usa != null ? `Saliendo a las ${hora(usa)}` : finFirme != null ? `Si acaba a las ${hora(finFirme)}${fin.tipo === 'publicado' ? '' : fin.tipo === 'calendario' ? ', según el calendario' : ', hora estimada'}` : null;
    titulo.textContent = v.margen == null ? `Sal antes de las ${hora(v.limite)}` : v.titulo;
    if (v.margen != null) titulo.classList.add(v.margen < 0 ? 'mal' : v.margen < 10 ? 'just' : 'bien');
    const b = v.boca, t = v.tren;
    cuerpo.replaceChildren(
      h('p', { clase: 'nota' }, base ? `${base}. Hora límite recomendada: ${horaMas(v.limite)}.` : 'No hay una hora de fin fiable. Esta es la última salida recomendada.'),
      h('div', { clase: 'v-tren' }, linea(red, t.linea), h('span', {}, h('b', {}, `${b.estacionNombre} → ${t.destino}`), h('br'), h('span', { clase: 'nota' }, `Acceso ${b.nombre}${b.calle ? ` (${b.calle})` : ''}. `, externo(rutaAPie(sala, b), 'Ver la ruta a pie')))),
      h('div', { clase: 'v-datos' },
        h('div', {}, h('b', {}, `${v.paseo} min`), 'a pie'), h('div', {}, h('b', {}, hora(b.cierre)), 'cierra la boca'),
        h('div', {}, h('b', {}, hora(t.paso)), t.tipo === 'oficial' ? 'último paso' : 'último paso estimado')),
      v.porque && h('p', { clase: 'nota' }, v.porque),
      ...avisos(b, v.cercana),
      ...alternativas(v, b));
  };
  const avisos = (...bocas) => [...new Set(bocas.filter(Boolean).flatMap((b) => avisosEstacion(red, c.noche, b.estacion)))]
    .map((a) => h('p', { clase: 'nota av' }, a.texto, ' ', a.url && externo(a.url, 'Ver aviso')));
  const alternativas = (v, usada) => [h('details', { clase: 'mas' }, h('summary', {}, icono('adelante'), 'Cómo se calcula y otras bocas'),
    h('p', { clase: 'nota' }, 'Se resta el paseo a 4 km/h y 5 minutos hasta el andén a lo que ocurra antes: el cierre de la boca o el último tren. Es el horario publicado, no tiempo real, y no cubre los transbordos hasta tu casa: la última correspondencia solo se garantiza hasta la 1:30.'),
    ...v.opciones.filter((o) => o !== usada).slice(0, 5).map((o) => h('div', { clase: 'opcion' }, h('b', {}, o.aprox ? o.estacionNombre : `${o.estacionNombre} · ${o.nombre}`),
      h('span', { clase: 'nota' }, [o.paseo != null && `${o.paseo} min a pie`, o.cierre != null && `cierra a las ${hora(o.cierre)}`, o.motivo && o.motivo].filter(Boolean).join(' · ')),
      h('span', { clase: 'nota' }, o.trenes.map((t) => `${t.linea === 'R' ? 'Ramal' : `L${t.linea}`}${t.destino ? ` → ${t.destino}` : ''}: ${t.valido ? hora(t.paso) : t.motivo}`.replace('Lnull: ', '')).filter((x, i, a) => a.indexOf(x) === i).join(' · ')))),
    red && h('p', { clase: 'nota', estilo: { 'margin-top': '8px' } }, vigencia(red, app.ahora()).ok ? `Red consultada el ${fechaCorta(red.consultada.slice(0, 10))}. ` : '', red.horario && externo(red.horario, 'Horario oficial'), ' · ', externo('https://www.metromadrid.es/es', 'Metro de Madrid')), ...(red?.sinRevisar || []).map((a) => h('p', { clase: 'nota av' }, 'Aviso nuevo del CRTM, sin interpretar: ', externo(a.url, a.texto))))];
  sal.addEventListener('input', pinta); pas.addEventListener('input', pinta);
  caja.append(h('h2', {}, icono('metro'), 'Último metro', h('span', { clase: 'chip' }, red?.oficial ? 'Horario oficial' : 'Estimación')), titulo, cuerpo,
    h('div', { clase: 'v-sim' }, h('label', {}, 'Probar salida', sal), h('label', {}, 'Paseo (min)', pas), botonIcono('girar', 'Restablecer', () => { sal.value = ''; pas.value = ''; pinta(); sal.focus(); })), aviso);
  pinta();
  return caja;
}
