// Arranque, navegación y estado común.
import { $, h, icono, anunciar } from './nucleo/dom.js';
import { favoritos } from './nucleo/guardado.js';
import { cargarDatos } from './nucleo/datos.js';
import { leerRuta, escribirRuta, vistaDe } from './nucleo/ruta.js';
import { nocheDe, intervalo, hora, FIN, INICIO, fechaLarga } from './dominio/tiempo.js';
import { vistaInicial, acotar } from './dominio/sol.js';
import { estado, estadoSala, revisar, filtrar, coincide } from './dominio/agenda.js';
import { Panel, esMovil } from './ui/panel.js';
import { Lista } from './ui/lista.js';
import { Buscador } from './ui/buscador.js';
import { Menus } from './ui/menus.js';
import { Reloj } from './ui/reloj.js';
import { fichaConcierto, fichaSala, directorio } from './ui/ficha.js';

const app = {
  filtros: { q: '', fecha: 'todo', genero: '', favoritos: false, radio: 0 }, origen: null, simulaciones: new Map(), ruta: {},
  ahora: () => Date.now(),
  hoy: () => nocheDe(app.ahora()),
  contexto: () => ({ intervalo: intervalo(app.filtros.fecha, app.hoy().noche), favoritos, origen: app.origen?.xy || null }),
  revisar: (c) => revisar(c, app.ahora()),
  estado: (c) => { const { noche, min } = app.hoy(); return estado(c, noche, min, app.ahora()); },
  /** Estado de una sala en la hora del mapa; el directo confirmado exige que el dato sea fresco. */
  estadoSala: (id) => estadoSala(app.datos.porSala.get(id), app.tiempo.noche, app.tiempo.min, app.ahora()),
  cuantos: () => filtrar(app.datos.conciertos, app.datos.salas, app.filtros, app.contexto()).length,
  /** El mapa solo aparta salas al buscar o filtrar expresamente. */
  salaVisible(id) {
    const f = app.filtros, s = app.datos.salas.get(id);
    if (!f.q && !f.genero && !f.favoritos && !f.radio && f.fecha === 'todo') return true;
    if (f.q && !f.genero && !f.favoritos && !f.radio && coincide(app.datos.indices.get(id), f.q)) return true;
    app.visibles ??= new Set(filtrar(app.datos.conciertos, app.datos.salas, f, app.contexto()).map((c) => c.sala));
    return app.visibles.has(id) || (f.favoritos && favoritos.has(`sala:${s.id}`));
  },

  // ------------------------------------------------ hora
  ponerHora(min, vivo = false) { app.tiempo = { ...app.tiempo, min: Math.max(INICIO, Math.min(FIN, min)), vivo }; app.pintarHora(); },
  ponerNoche(noche) { app.tiempo = { ...app.tiempo, noche, vivo: false }; app.pintarHora(); },
  irAhora() { app.tiempo = { ...app.hoy(), vivo: true }; app.pintarHora(); anunciar(`Hora real: ${hora(app.tiempo.min)}`); },
  irMomento(min, nombre) { app.ponerHora(acotar(min)); if (/Amanecer|Atardecer/.test(nombre)) app.mapa?.mirarSol(); anunciar(`${nombre}: ${hora(min)}`); },
  pintarHora() { app.reloj?.pintar(); app.mapa?.motor && app.mapa.hora(); },

  // ------------------------------------------------ navegación
  ir(cambios, { reemplazar = false } = {}) {
    const antes = app.ruta, r = { ...antes, ...cambios };
    if (cambios.concierto && antes.dentro && app.escena) Object.assign(r, app.escena.direccion());
    const url = escribirRuta(r, app.filtros);
    const st = { propio: true };
    if (!reemplazar && antes.dentro && app.escena) history.replaceState({ ...history.state }, '', escribirRuta({ ...antes, ...app.escena.direccion() }, app.filtros));
    history[reemplazar ? 'replaceState' : 'pushState'](reemplazar ? { ...history.state } : st, '', url);
    app.ruta = r; app.mostrar(antes);
  },
  /** Cierra la capa superior: panel, luego sala, luego mapa. */
  cerrarCapa() {
    if (app.menus.cerrar()) return;
    const r = app.ruta;
    if (app.temporal) { app.temporal = null; app.panel.cerrar(); return; }
    if (r.concierto || r.ficha) { if (history.state?.propio) history.back(); else app.ir({ concierto: null, ficha: false, ...(r.ficha && !app.datos.salas.get(r.sala)?.xy ? { sala: null } : {}) }, { reemplazar: true }); return; }
    if (r.dentro) app.ir({ dentro: false, zona: null, mirada: null }); else if (r.sala) app.volverAlMapa(); else if (r.lista) app.ir({ lista: false });
  },
  /** Ir a la puerta de una sala: volando si el mapa está a la vista, directo desde la lista u otra sala. */
  visitar(s) {
    if (!s.xy) { app.ir({ sala: s.id, ficha: true, lista: false, concierto: null }); return; }
    if (document.body.dataset.vista !== 'mapa' || !app.mapa?.camara) { app.ir({ lista: false, sala: s.id, dentro: false, zona: null, mirada: null, concierto: null, ficha: false }); return; }
    if (app.temporal) { app.temporal = null; app.panel.cerrar({ devolver: false }); }
    app.mapa.viajar(s);
  },
  volverAlMapa() { app.ir({ lista: false, sala: null, dentro: false, zona: null, mirada: null, concierto: null, ficha: false }); },
  async mostrar(antes = {}) {
    const r = app.ruta, vista = vistaDe(r), previa = document.body.dataset.vista;
    document.body.dataset.vista = vista;
    for (const [id, v] of [['v-lista', 'lista']]) $(`#${id}`)?.setAttribute('aria-pressed', vista === v);
    if (vista === 'lista') app.lista.mostrar(); else app.lista.ocultar();
    if (vista === 'mapa') { app.escena?.cerrar(); await app.verMapa(); if (previa !== 'mapa') { if (antes.sala && previa !== 'lista') app.mapa.focoEn = antes.sala; app.mapa.recuperar(); } } else app.mapa?.ocultar();
    if (app.ruta !== r) return;
    if (vista === 'calle' || vista === 'dentro') await app.verEscena(r);
    if (app.ruta !== r) return;
    const c = r.concierto && app.datos.porId.get(r.concierto), s = r.sala && app.datos.salas.get(r.sala);
    const foco = vista === 'mapa' && (c ? app.datos.salas.get(c.sala) : r.ficha && s); if (foco?.xy) app.mapa.enfocar(foco, c?.noche); else app.mapa?.soltar();
    if (c) { app.temporal = null; app.panel.abrir(fichaConcierto(app, c), { clave: `c:${c.id}`, volver: 'Salir', hoja: 'completa' }); } else if (r.ficha && s) { app.temporal = null; app.panel.abrir(fichaSala(app, s), { clave: `s:${s.id}`, volver: 'Salir', hoja: 'completa' }); } else if (!app.temporal || antes.sala !== r.sala) { app.temporal = null; app.panel.cerrar(); }
    document.title = `${c ? `${c.titulo} · ${app.datos.salas.get(c.sala).corto}` : s ? s.nombre : vista === 'lista' ? 'Conciertos' : 'Conciertos y último metro'} · Desvelo Madrid`;
  },
  async verMapa() { if (!app.mapa) { const { Mapa } = await import('./ui/mapa.js'); app.mapa ??= new Mapa(app); } app.mapa.mostrar(); },
  async precargarEscena() { app.moduloEscena ??= import('./escena/visor.js'); return app.moduloEscena; },
  async verEscena(r) {
    const velo = $('.velo'); velo.classList.add('on');
    try {
      const { Visor } = await app.precargarEscena();
      app.escena ??= new Visor(app);
      if (app.ruta.sala === r.sala) await app.escena.abrir(app.datos.salas.get(r.sala), r);
    } catch (e) { console.error(e); app.moduloEscena = null; app.avisar('No se pudo abrir la sala. Vuelve al mapa e inténtalo de nuevo.'); app.panel.abrir(fichaSala(app, app.datos.salas.get(r.sala)), { clave: `s:${r.sala}` }); }
    requestAnimationFrame(() => velo.classList.remove('on'));
  },
  verLista(f) { if (f) Object.assign(app.filtros, f); app.alFiltrar(); if (app.ruta.lista) { app.ir({ concierto: null }, { reemplazar: true }); return; } app.ir({ lista: true, sala: null, dentro: false, zona: null, mirada: null, concierto: null, ficha: false }); },
  verSalas() { if (app.temporal === 'dir') { app.cerrarCapa(); return; } app.abrirTemporal('dir', directorio(app)); },
  verGrupo(ids) { app.abrirTemporal('dir-grupo', directorio(app, ids)); },
  abrirTemporal(clave, ficha) { app.temporal = clave; app.panel.abrir(ficha, { clave, hoja: 'parcial', alCerrar: () => $('#v-salas')?.setAttribute('aria-pressed', 'false') }); $('#v-salas')?.setAttribute('aria-pressed', clave === 'dir'); },
  alMargen() { app.mapa?.camara && app.mapa.margenes(); app.escena?.margenes?.(); },

  // ------------------------------------------------ filtros
  filtrar(f, enSitio = false) { Object.assign(app.filtros, f); if ('q' in f) app.buscador.poner(f.q); app.alFiltrar(); if (app.ruta.lista && !enSitio) history.replaceState(history.state, '', escribirRuta(app.ruta, app.filtros)); },
  alFiltrar() { app.visibles = null; app.lista.pintar(); app.mapa?.pines?.size && app.mapa.refrescar(); },
  alBuscar() { app.alFiltrar(); if (app.ruta.lista) { history.replaceState(history.state, '', escribirRuta(app.ruta, app.filtros)); anunciar(`${app.cuantos()} conciertos`); } },

  avisar(t) { const a = h('p', { id: 'cargando', clase: 'vidrio', role: 'alert' }, t); $('#cargando')?.remove(); document.body.append(a); setTimeout(() => a.remove(), 6000); },
  vistaLimpia() { const v = document.body.classList.toggle('limpia'); anunciar(v ? 'Vista limpia. Pulsa Escape para volver.' : 'Controles visibles'); },
  async compartir(titulo) {
    const r = app.ruta.dentro && app.escena ? { ...app.ruta, ...app.escena.direccion() } : app.ruta;
    const url = new URL(escribirRuta(r, app.filtros), document.baseURI).href;
    if (navigator.share && esMovil()) { try { await navigator.share({ title: titulo, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); app.avisar('Enlace copiado.'); } catch { app.menus.abrir('Copia este enlace', 'cen', h('input', { clase: 'bt', readOnly: true, value: url, estilo: { width: '100%' }, 'aria-label': 'Enlace' })).querySelector('input').select(); }
  },
};

function cabecera() {
  const b = (id, ic, t, f, extra) => h('button', { type: 'button', id, onclick: f, 'aria-label': t, ...extra }, icono(ic), h('span', {}, t));
  $('#capsula').classList.add('vidrio');
  $('#capsula').append(b('v-salas', 'salas', 'Salas', () => app.verSalas(), { 'aria-pressed': 'false' }), b('v-lista', 'lista', 'Lista', () => (app.ruta.lista ? app.volverAlMapa() : app.verLista()), { 'aria-pressed': 'false' }), h('button', { type: 'button', 'aria-label': 'Aspecto, guardados y fuentes', title: 'Aspecto, guardados y fuentes', onclick: () => app.menus.paleta() }, icono('paleta')));
  $('.marca').addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.button) return; e.preventDefault(); app.volverAlMapa(); });
}

addEventListener('popstate', (e) => {
  const antes = app.ruta, nueva = leerRuta(location.search, app.datos);
  if (nueva.lista) Object.assign(app.filtros, nueva.filtros);
  app.ruta = nueva; app.temporal = null; app.menus.cerrar(false); app.mostrar(antes);
  void e;
});
addEventListener('keydown', (e) => {
  const escribe = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range';
  if (e.key === '/' && !escribe && !e.ctrlKey && !e.metaKey && !['calle', 'dentro'].includes(document.body.dataset.vista)) { e.preventDefault(); app.buscador.enfocar(); }
  if (e.key === 'Escape') { if (document.body.classList.contains('limpia')) app.vistaLimpia(); else if (app.escena?.escapar?.()) return; else if (app.mapa?.gira) app.mapa.modo360(false); else app.cerrarCapa(); }
});
document.addEventListener('guardados', () => { app.visibles = null; if (app.filtros.favoritos) app.lista.filas(); });

async function arrancar() {
  document.body.append(h('div', { clase: 'velo' }));
  try { app.datos = await cargarDatos(); } catch (e) { console.error(e); $('#mapa').append(h('p', { id: 'cargando', clase: 'vidrio' }, 'No se pudieron cargar los datos. Abre la web con tools/serve.py.')); return; }
  const v = vistaInicial(app.ahora());
  app.tiempo = { noche: v.noche, min: v.min, vivo: !v.simulada };
  app.menus = new Menus(app); app.panel = new Panel(app); app.lista = new Lista(app); app.buscador = new Buscador(app); app.reloj = new Reloj(app);
  cabecera();
  app.ruta = leerRuta(location.search, app.datos);
  Object.assign(app.filtros, app.ruta.filtros); if (app.filtros.q) app.buscador.poner(app.filtros.q);
  if (app.ruta.sala || app.ruta.perdido) history.replaceState(history.state, '', escribirRuta(app.ruta, app.filtros));
  app.reloj.pintar();
  await app.mostrar();
  if (app.ruta.perdido) app.avisar('Ese enlace ya no apunta a una sala o concierto disponible.');
  // La hora real avanza sola; al cambiar de noche se renuevan los «hoy».
  let noche = app.hoy().noche;
  setInterval(() => { if (app.tiempo.vivo) app.irAhoraCallado(); if (app.hoy().noche !== noche) { noche = app.hoy().noche; app.alFiltrar(); } }, 20000);
}
app.irAhoraCallado = () => { const a = app.hoy(); if (a.min !== app.tiempo.min) { app.tiempo = { ...a, vivo: true }; app.pintarHora(); } };
window.desvelo = app;
arrancar();
export { fechaLarga };
