import { h, icono, boton, botonIcono, externo } from '../nucleo/dom.js';
import { ESTADOS, finUtil, horaPrincipal } from '../dominio/agenda.js';
import { fechaLarga, hora, horaMas, haceCuanto, relativo, fechaCorta } from '../dominio/tiempo.js';
import { alternar, favoritos } from '../nucleo/guardado.js';
import { grabado } from './grabados.js';
import { bloqueVuelta } from './vuelta.js';

export function corazon(id, nombre) {
  const b = botonIcono('corazon', '', () => { const v = alternar(id); b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', `${v ? 'Quitar de guardados' : 'Guardar'}: ${nombre}`); document.dispatchEvent(new CustomEvent('guardados')); });
  const v = favoritos.has(id);
  b.classList.add('cz'); b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', `${v ? 'Quitar de guardados' : 'Guardar'}: ${nombre}`); b.title = 'Guardar';
  return b;
}
export function foto(c, grande = false) {
  const f = c.foto;
  if (!f?.archivo) return grabado(c.titulo);
  return h('img', { src: f.archivo, alt: grande ? `${c.titulo}, foto de archivo de ${f.anio}` : '', loading: 'lazy', decoding: 'async', estilo: { 'object-position': f.foco || '50% 50%' } });
}
const casilla = (rotulo, v, detalle, falta) => h('div', {}, h('dt', {}, rotulo), v == null ? h('dd', { clase: 'no' }, falta) : h('dd', {}, horaMas(v), detalle && h('small', {}, detalle)));
const FINES = { publicado: 'Publicado', calendario: 'Según agenda', estimado: 'Estimado' };

export function fichaConcierto(app, c) {
  const s = app.datos.salas.get(c.sala), { noche } = app.hoy();
  const e = c.noche === noche ? app.estado(c) : null, viejo = app.revisar(c), fin = finUtil(c);
  const conf = (c.conflictos || []).map((x) => `Las fuentes no coinciden en ${x.campo === 'estado' ? 'si se celebra' : `la hora de ${x.campo}`}: ${x.valores.map(([v]) => (typeof v === 'number' ? hora(v) : v)).join(' o ')}.`);
  const cuerpo = h('div', { clase: 'f-c' },
    h('div', {}, h('p', { clase: 'f-fecha' }, [relativo(c.noche, noche), fechaLarga(c.fecha, c.fecha.slice(0, 4) !== noche.slice(0, 4))].filter(Boolean).join(' · ')), h('h1', { tabIndex: -1 }, c.titulo),
      c.artistas?.length > 1 && h('p', { clase: 'nota' }, c.artistas.join(', '))),
    h('div', { clase: 'f-est' }, e && e !== 'proximo' && h('span', { clase: `chip ${e === 'cancelado' ? 'al' : 'ac'}` }, ESTADOS[e].texto), c.estado !== 'programado' && !e && h('span', { clase: 'chip al' }, c.estado === 'aplazado' ? 'Aplazado' : 'Cancelado'),
      h('span', { clase: 'chip' }, c.genero || 'Sin género indicado'), c.disponibilidad === 'agotado' && h('span', { clase: 'chip al' }, 'Agotado'), viejo && h('span', { clase: 'chip av' }, 'Revisar')),
    h('button', { type: 'button', clase: 'f-sala', onclick: () => app.visitar(s) }, icono('sitio'), h('span', {}, h('b', {}, s.nombre), h('small', {}, s.direccion || 'Dirección por confirmar')), icono('adelante')),
    h('dl', { clase: 'f-horas' }, casilla('Puertas', c.puertas?.min, null, 'No consta'), casilla('Inicio', c.inicio?.min, c.inicio?.tipo === 'calendario' ? 'Según agenda' : c.inicio?.tipo === 'estimada' ? 'Estimado' : null, 'Hora por confirmar'),
      casilla('Fin', fin?.min, FINES[fin?.tipo], 'No consta')),
    h('div', {}, h('p', { clase: 'f-pre' }, h('span', {}, c.precio || 'Precio desconocido'), h('span', {}, c.disponibilidad === 'agotado' ? 'Entradas agotadas' : c.disponibilidad === 'disponible' ? 'Entradas a la venta' : 'Disponibilidad desconocida'))),
    h('div', { clase: 'f-acc' }, c.enlaces?.venta ? externo(c.enlaces.venta, 'Entradas', 'bt pri') : c.enlaces?.ficha ? externo(c.enlaces.ficha, 'Ver en la sala', 'bt pri') : externo(s.agenda, 'Agenda de la sala', 'bt pri'),
      s.geo && externo(`https://www.openstreetmap.org/directions?route=%3B${s.geo[1]}%2C${s.geo[0]}`, 'Cómo llegar', 'bt')),
    (viejo || conf.length || c.incertidumbre?.length) ? h('div', { clase: 'nota av' }, viejo && h('p', {}, `La última lectura correcta es de ${haceCuanto(c.comprobado, app.ahora())}. Confírmalo en la web de la sala.`), conf.map((t) => h('p', {}, t)), (c.incertidumbre || []).map((t) => h('p', {}, t))) : null,
    bloqueVuelta(app, c),
    h('div', {}, h('p', { clase: 'nota' }, `Comprobado ${haceCuanto(c.comprobado, app.ahora())}. Fuentes: `, c.fuentes.flatMap((f, i) => [i ? ', ' : '', externo(f.url, f.nombre)])), c.foto?.origen && h('p', { clase: 'nota' }, c.foto.archivo ? `Foto de archivo (${c.foto.anio}), ${c.foto.autor}, ${c.foto.licencia}. Reencuadrada. No es de este concierto. ` : `Hay una foto de archivo libre, de ${c.foto.autor} (${c.foto.anio}, ${c.foto.licencia}); no es de este concierto. `, externo(c.foto.origen, c.foto.archivo ? 'Original' : 'Ver en Wikimedia Commons'))));
  return {
    titulo: c.titulo,
    acciones: [corazon(c.id, c.titulo), boton('bt pl', 'compartir', 'Compartir', () => app.compartir(c.titulo))],
    cuerpo: [h('figure', { clase: 'f-foto' }, foto(c, true), h('figcaption', {}, c.foto?.archivo ? `${c.foto.autor}, ${c.foto.anio} · ${c.foto.licencia}` : 'Ilustración')), cuerpo],
  };
}

export function fichaSala(app, s) {
  const { noche } = app.hoy(), l = app.datos.porSala.get(s.id).filter((c) => c.noche >= noche), arch = app.datos.fuentes.find((f) => f.salas?.includes(s.id));
  return {
    titulo: s.nombre,
    acciones: [corazon(`sala:${s.id}`, s.nombre), boton('bt pl', 'compartir', 'Compartir', () => app.compartir(s.nombre))],
    cuerpo: [h('div', { clase: 'f-c' }, h('div', {}, h('p', { clase: 'f-fecha' }, s.barrio || 'Madrid'), h('h1', { tabIndex: -1 }, s.nombre), h('p', { clase: 'nota' }, s.direccion || 'Dirección pendiente de confirmar con la fuente municipal')),
      s.alias.length ? h('p', { clase: 'nota' }, `También se busca como ${s.alias.slice(0, 3).join(', ')}.`) : null,
      s.xy && h('div', { clase: 'f-acc' }, boton('bt pri', s.interior ? 'puerta' : 'cartel', s.interior ? 'Entrar' : 'Ver el cartel', () => app.ir({ lista: false, sala: s.id, dentro: s.interior, zona: null, mirada: null, concierto: null, ficha: false })), s.geo && externo(`https://www.openstreetmap.org/directions?route=%3B${s.geo[1]}%2C${s.geo[0]}`, 'Cómo llegar', 'bt')),
      h('div', {}, h('h2', { estilo: { 'font-size': '17px', 'margin-bottom': '8px' } }, 'Próximas fechas'), l.length ? l.slice(0, 40).map((c) => { const p = horaPrincipal(c); return h('button', { type: 'button', clase: 'mini', 'data-foco': `c:${c.id}`, onclick: () => app.ir({ concierto: c.id }) }, h('time', {}, relativo(c.noche, noche) || fechaCorta(c.noche)), h('b', {}, c.titulo), h('span', { clase: 'sec' }, p.min == null ? 'Hora ?' : hora(p.min))); })
        : h('p', { clase: 'nota' }, 'No hay fechas recogidas. ', externo(s.agenda, 'Ver la agenda original'))),
      h('p', { clase: 'nota' }, s.estaciones.length ? `Metro cercano: ${s.estaciones.join(', ')}. ` : '', externo(s.agenda, 'Agenda oficial'), s.enlaces.flatMap(([t, u]) => [' · ', externo(u, t)])),
      arch && h('p', { clase: `nota ${arch.ok ? '' : 'av'}` }, arch.ok ? `Agenda leída ${haceCuanto(arch.leido, app.ahora())}.` : `La agenda no se pudo leer: ${arch.motivo}.${arch.leido ? ` Última lectura correcta: ${haceCuanto(arch.leido, app.ahora())}.` : ''}`))],
  };
}

export function directorio(app, ids = null) {
  const salas = [...app.datos.salas.values()].filter((s) => !ids || ids.includes(s.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return {
    titulo: ids ? `${ids.length} salas en este punto` : 'Salas', acciones: [],
    cuerpo: [h('div', {}, salas.map((s) => { const e = app.estadoSala(s.id), c = e.concierto; return h('button', { type: 'button', clase: 'sala-f', 'data-foco': `s:${s.id}`, onclick: () => app.visitar(s) },
      h('span', { clase: 'sg' }, iconoSala(s)), h('span', {}, h('b', {}, s.nombre), h('small', {}, c ? `${c.noche === app.tiempo.noche ? ESTADOS[e.estado].corto : fechaCorta(c.noche)} · ${c.titulo}` : `${s.barrio || 'Madrid'} · sin fechas recogidas`)), icono('adelante')); }))],
  };
}
export const iconoSala = (s) => icono({ arena: 'salas', gran: 'salas', jazz: 'nota', cafe: 'nota', municipal: 'cartel', rock: 'nota', club: 'nota' }[s.tipo] || 'nota');
