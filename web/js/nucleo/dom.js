// Creación de elementos sin plantillas de texto: los datos externos nunca se interpretan como HTML.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tipo, props = {}, ...hijos) {
  const e = document.createElement(tipo);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'clase') e.className = v;
    else if (k === 'estilo') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b);
    else if (k in e && !k.includes('-') && !['list', 'form', 'role'].includes(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tipo, props = {}, ...hijos) {
  const e = document.createElementNS(NS, tipo);
  for (const [k, v] of Object.entries(props)) if (v != null) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); }
  e.append(...hijos.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const T = {
  buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2 20.5 20.5', filtros: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  salas: 'M4 20V9l8-5 8 5v11M4 20h16M9.5 20v-6h5v6', lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', paleta: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-.9 2-1.800 0-1.5-1.200-1.700-1.200-2.900 0-1 .8-1.600 1.900-1.600h2.200c2 0 3.600-1.400 3.600-3.5 0-4-3.700-7.200-8.5-7.200zM7.5 12h.01M9.5 8h.01M14.5 8h.01',
  brujula: 'M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M12 7.200l2.300 4.800L12 16.800 9.700 12z', mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', encuadrar: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', ojo: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400',
  cerrar: 'M6 6l12 12M18 6 6 18', atras: 'M14.5 5.5 8 12l6.5 6.5', adelante: 'M9.5 5.5 16 12l-6.5 6.5', corazon: 'M12 20S4 15.200 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15.200 12 20 12 20z', compartir: 'M12 15V4M8 7.5 12 4l4 3.5M5 12v7h14v-7',
  pausa: 'M9 5.5v13M15 5.5v13', tocar: 'M8 5.5v13l10.5-6.5z', sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', luna: 'M19.5 14.200A8 8 0 0 1 9.800 4.5a8 8 0 1 0 9.700 9.700z',
  metro: 'M12 3.5 20.5 12 12 20.5 3.5 12zM8.5 12h7', ayuda: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5M12 8h.01', ir: 'M4 12h15M13 6l6 6-6 6', andar: 'M13 4.5h.01M10.5 20l1.5-5-2.200-2.5 1-4.5 3 1.5 2.700 1M9 11.5 10.800 8M12 15l2.800 5', entrada: 'M4 8.5V6h16v2.5a2.5 2.5 0 0 0 0 5V18H4v-4.5a2.5 2.5 0 0 0 0-5zM14 6v12', cartel: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3.5', puerta: 'M6 20.5V3.5h12v17M4 20.5h16M14.5 12h.01', girar: 'M5 12a7 7 0 1 1 2 5M5 12l-2-2.5M5 12l2.800-1.800', plano: 'M4 5l5-1.5 6 2 5-1.5v15L15 20.5l-6-2L4 20zM9 3.5v15M15 5.5v15', reloj: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2', sitio: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 7.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600', nota: 'M9 18a2.5 2.5 0 1 1-1.5-2.300V6l10-2v10M17.5 16a2.5 2.5 0 1 1-1.5-2.300', guardados: 'M6.5 3.5h11v17L12 16.5l-5.5 4z',
};
export function icono(n) {
  const s = svg('svg', { viewBox: '0 0 24 24', class: 'i', 'aria-hidden': 'true' });
  s.append(svg('path', { d: T[n] || T.ayuda }));
  return s;
}
export const boton = (clase, ic, texto, alPulsar, extra = {}) => h('button', { type: 'button', clase, onclick: alPulsar, ...extra }, ic && icono(ic), texto && h('span', {}, texto));
export const botonIcono = (ic, nombre, alPulsar, extra = {}) => h('button', { type: 'button', clase: 'ic', 'aria-label': nombre, title: nombre, onclick: alPulsar, ...extra }, icono(ic));
export const externo = (href, texto, clase = 'enlace') => (/^https:\/\//.test(href || '') ? h('a', { href, target: '_blank', rel: 'noopener noreferrer', clase }, texto) : h('span', {}, texto));
let turno;
export function anunciar(texto) { const a = $('#anuncio'); a.textContent = ''; clearTimeout(turno); turno = setTimeout(() => { a.textContent = texto; }, 60); }
/** Mantiene el foco dentro de un diálogo. */
export function atrapar(e, caja) {
  if (e.key !== 'Tab') return;
  const l = $$('a[href],button:not(:disabled),input,select,[tabindex="0"]', caja).filter((x) => x.offsetParent !== null);
  if (!l.length) return;
  const a = document.activeElement, i = l.indexOf(a);
  if (e.shiftKey && i <= 0) { e.preventDefault(); l.at(-1).focus(); } else if (!e.shiftKey && i === l.length - 1) { e.preventDefault(); l[0].focus(); }
}
