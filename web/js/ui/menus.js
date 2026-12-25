import { $, h, icono, boton, botonIcono, externo, atrapar, anunciar } from '../nucleo/dom.js';
import { escribir } from '../nucleo/guardado.js';
import { ESTADOS } from '../dominio/agenda.js';
import { haceCuanto, valida } from '../dominio/tiempo.js';
import { a_local } from '../dominio/proyeccion.js';
import { iconoSala } from './ficha.js';

const TEMAS = [['cobre', 'Cobre', '#0b101a', '#ffad78'], ['cartel', 'Rojo cartel', '#121110', '#ff8172'], ['glaciar', 'Azul glaciar', '#070d1c', '#91ddfa']];
export class Menus {
  constructor(app) { this.app = app; this.raiz = $('#emergentes'); }
  abrir(titulo, clase, ...contenido) {
    this.cerrar(false);
    this.foco = document.activeElement;
    const caja = h('section', { clase: `hoja ${clase}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo }, h('header', {}, h('h2', { tabIndex: -1 }, titulo), botonIcono('cerrar', 'Cerrar', () => this.cerrar())), contenido);
    caja.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.cerrar(); } atrapar(e, caja); });
    this.raiz.replaceChildren(h('div', { clase: 'fondo-em', onclick: () => this.cerrar() }), caja);
    this.caja = caja; caja.querySelector('h2').focus({ preventScroll: true });
    return caja;
  }
  cerrar(devolver = true) { if (!this.caja) return false; this.raiz.replaceChildren(); this.caja = null; if (devolver) this.foco?.focus?.({ preventScroll: true }); return true; }

  paleta() {
    const { app } = this, tema = document.documentElement.dataset.tema;
    const ir = (ic, t, f) => h('button', { type: 'button', onclick: f }, icono(ic), h('span', {}, t));
    this.abrir('Aspecto y más', '', h('div', { clase: 'temas', role: 'group', 'aria-label': 'Tema de color' }, TEMAS.map(([k, n, a, b]) => h('button', { type: 'button', 'aria-pressed': k === tema, estilo: { '--a': a, '--b': b }, onclick: (e) => { document.documentElement.dataset.tema = k; escribir('tema', k); e.currentTarget.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === e.currentTarget)); $('meta[name=theme-color]').content = a; app.reloj?.onda(); document.dispatchEvent(new CustomEvent('tema')); } }, h('i'), n))),
      h('div', { clase: 'menu' }, ir('guardados', 'Guardados', () => { this.cerrar(false); app.verLista({ favoritos: true, fecha: 'todo' }); }), ir('ayuda', 'Leyenda', () => this.leyenda()), ir('nota', 'Fuentes y estado de los datos', () => this.fuentes()), ir('cartel', 'Licencias y créditos', () => this.licencias())));
  }

  leyenda() {
    const fila = (k) => h('li', {}, h('span', { clase: 'pin', 'data-e': k }, h('span', { clase: 'sg' }, ESTADOS[k].signo)), h('span', {}, ESTADOS[k].texto));
    const tz = (c, t, s) => h('li', {}, h('span', { clase: `tz ${c}` }, s), h('span', {}, t));
    this.abrir('Leyenda', 'izq', h('div', {}, h('h3', {}, 'Salas'), h('ul', { clase: 'ley' }, ['directo', 'estimado', 'calendario', 'empezado', 'proximo', 'puertas', 'terminado', 'posterior', 'vacio'].map(fila))),
      h('div', {}, h('h3', {}, 'Metro nocturno'), h('ul', { clase: 'ley' }, tz('', 'El último tren aún no ha pasado'), tz('at', 'Ya ha pasado el último tren del tramo'), tz('di', 'Sin hora fiable'), tz('co', 'Tramo cortado', '×'))),
      h('p', { clase: 'nota' }, 'Las luces de calles y ventanas y las copas de los árboles son recreaciones. La luz del sol se calcula para Madrid y la fecha elegida; no representa el tiempo que hace.'));
  }

  fuentes() {
    const { app } = this, { fuentes, red, generado } = app.datos;
    const li = (f) => h('li', {}, h('span', {}, externo(f.url, f.nombre), ' ', h('span', { clase: `chip ${f.ok ? '' : 'av'}` }, f.ok ? `${f.eventos ?? ''} fechas`.trim() : 'Revisar')), h('span', { clase: 'sec' }, f.ok ? `Leída ${haceCuanto(f.leido, app.ahora())}` : `${f.motivo}${f.leido ? `. Última lectura correcta ${haceCuanto(f.leido, app.ahora())}` : ''}`));
    this.abrir('Fuentes y estado de los datos', 'cen', h('p', { clase: 'nota' }, generado ? `Agenda preparada ${haceCuanto(generado, app.ahora())}. Los datos de más de 48 horas se marcan para revisar.` : 'Todavía no se ha cargado ninguna agenda.'),
      h('div', {}, h('h3', {}, 'Conciertos'), h('ul', { clase: 'fuentes-l' }, fuentes.length ? fuentes.map(li) : h('li', { clase: 'sec' }, 'Sin lecturas registradas.'))),
      h('div', {}, h('h3', {}, 'Metro'), h('p', { clase: 'nota' }, red ? `${red.fuente}. Consultada ${haceCuanto(red.consultada, app.ahora())}. ${red.nota || ''}` : 'No hay datos de la red. No se calculan vueltas.')));
  }

  licencias() {
    const { info, red } = this.app.datos ? { info: this.app.info, red: this.app.datos.red } : this.app, o = info?.orto, p = (t, ...r) => h('p', { clase: 'nota' }, h('b', { estilo: { color: 'var(--texto)' } }, t), h('br'), r);
    const fotos = [...new Map(this.app.datos.conciertos.filter((c) => c.foto?.archivo).map((c) => [c.foto.origen, { ...c.foto, titulo: c.titulo }])).values()];
    this.abrir('Licencias y créditos', 'cen', p('Edificios, calles y arbolado', 'Overture Maps Foundation y colaboradores de OpenStreetMap, licencia ODbL. ', externo('https://www.openstreetmap.org/copyright', 'Condiciones')),
      o && !o.centro ? p('Imagen del suelo y relieve', `${o.fuente}. ${info.relieve?.fuente || ''}.`) : p('Imagen del suelo y relieve', 'Ortofoto PNOA de máxima actualidad y modelo del terreno MDT25. © Instituto Geográfico Nacional y SCNE, licencia CC BY 4.0. ', externo('https://www.scne.es/', 'Sistema Cartográfico Nacional')),
      red?.oficial ? p('Metro', 'Powered by CRTM. ', externo('https://www.crtm.es/licencia-de-uso/', 'Licencia de uso')) : p('Metro', 'Estaciones y trazado de OpenStreetMap, licencia ODbL.'),
      p('Agenda municipal', 'Origen de los datos: Ayuntamiento de Madrid. ', externo('https://datos.madrid.es/', 'datos.madrid.es')), p('Tipografías', 'Barlow Condensed, Space Grotesk, DM Sans, Kalam y Caveat, con licencia SIL Open Font.'),
      ...fotos.map((f) => p(`Foto de archivo de ${f.titulo}`, `${f.autor}, ${f.anio}, ${f.licencia}. Reencuadrada; no es de este concierto. `, externo(f.origen, 'Original'))),
      p('Fachadas e interiores', 'Recreaciones propias y orientativas. No son planos de las salas ni garantizan lo que se verá en un concierto. Los nombres comerciales pertenecen a sus titulares.'));
  }

  filtros() {
    const { app } = this, f = app.filtros;
    const op = (k, v, t) => h('button', { type: 'button', clase: 'bt', 'aria-pressed': (f[k] || '') === v, onclick: (e) => { app.filtrar({ [k]: v }, true); e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === e.currentTarget)); cuenta(); } }, t);
    const pie = boton('bt pri', 'lista', '', () => { this.cerrar(false); app.verLista(); });
    const cuenta = () => { const n = app.cuantos(); pie.lastChild.textContent = n === 1 ? 'Ver 1 concierto' : `Ver ${n} conciertos`; };
    this.abrir('Filtros', '', h('div', {}, h('h3', {}, 'Cuándo'), h('div', { clase: 'fila-b' }, op('fecha', 'hoy', 'Hoy'), op('fecha', 'manana', 'Mañana'), op('fecha', 'semana', 'Esta semana'), op('fecha', 'todo', '90 días')), h('label', { clase: 'nota', estilo: { display: 'flex', gap: '10px', 'align-items': 'center', 'margin-top': '9px' } }, 'Día concreto', h('input', { type: 'date', clase: 'bt', value: valida(f.fecha) ? f.fecha : '', onchange: (e) => { app.filtrar({ fecha: e.target.value || 'todo' }, true); cuenta(); } }))),
      h('div', {}, h('h3', {}, 'Género'), h('div', { clase: 'fila-b' }, op('genero', '', 'Todos'), app.datos.generos.map((g) => op('genero', g, g)), op('genero', '-', 'Sin indicar'))),
      h('div', { clase: 'fila-b' }, boton('bt', 'corazon', 'Solo guardados', (e) => { app.filtrar({ favoritos: !app.filtros.favoritos }, true); e.currentTarget.setAttribute('aria-pressed', !!app.filtros.favoritos); cuenta(); }, { 'aria-pressed': !!f.favoritos }), boton('bt', 'sitio', f.radio ? `A ${String(f.radio).replace('.', ',')} km` : 'Cerca de…', () => this.cercania())), pie);
    cuenta();
  }

  cercania() {
    const { app } = this, aviso = h('p', { clase: 'nota', role: 'status' }, app.origen ? `Ahora: ${app.origen.nombre}.` : 'Elige una estación o usa tu ubicación. Se mide en línea recta, no es el paseo al metro.');
    const est = new Map(); for (const [id, e] of Object.entries(app.datos.red?.estaciones || {})) est.set(e.nombre, { id, xy: [e.x, e.y] });
    let radio = app.filtros.radio || 1;
    const lista = h('datalist', { id: 'estaciones' }, [...est.keys()].sort((a, b) => a.localeCompare(b, 'es')).map((n) => h('option', { value: n })));
    const poner = (o) => { app.origen = o; app.filtrar({ radio }); aviso.textContent = `${o.nombre}, a ${String(radio).replace('.', ',')} km o menos.`; };
    const campo = h('input', { clase: 'bt', estilo: { width: '100%', 'font-weight': 400, 'justify-content': 'flex-start' }, list: 'estaciones', placeholder: est.size ? 'Nombre de estación' : 'Sin estaciones cargadas', disabled: !est.size, 'aria-label': 'Estación de referencia', onchange: () => { const e = est.get(campo.value.trim()) || [...est].find(([n]) => n.toLowerCase() === campo.value.trim().toLowerCase())?.[1]; if (e) poner({ nombre: campo.value.trim(), xy: e.xy }); else aviso.textContent = 'No encuentro esa estación.'; } });
    this.abrir('Cerca de…', '', h('div', { clase: 'fila-b', role: 'group', 'aria-label': 'Radio' }, [.5, 1, 2, 5, 10].map((r) => h('button', { type: 'button', clase: 'bt', 'aria-pressed': r === radio, onclick: (e) => { radio = r; e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === e.currentTarget)); if (app.origen) poner(app.origen); } }, `${String(r).replace('.', ',')} km`))),
      campo, lista, boton('bt', 'sitio', 'Usar mi ubicación', () => {
        aviso.textContent = 'Buscando tu ubicación…';
        if (!navigator.geolocation) { aviso.textContent = 'Este navegador no permite obtener la ubicación.'; return; }
        navigator.geolocation.getCurrentPosition((p) => { poner({ nombre: 'tu ubicación', xy: a_local(p.coords.longitude, p.coords.latitude) }); anunciar('Ubicación obtenida'); }, () => { aviso.textContent = 'No se pudo obtener la ubicación. Elige una estación.'; }, { timeout: 12000, maximumAge: 120000 });
      }), aviso, app.filtros.radio ? h('button', { type: 'button', clase: 'bt', onclick: () => { app.origen = null; app.filtrar({ radio: 0 }); this.cerrar(); } }, 'Quitar distancia') : null, h('button', { type: 'button', clase: 'bt pri', onclick: () => { this.cerrar(false); app.verLista(); } }, 'Ver la lista'));
  }
}
export { iconoSala };
