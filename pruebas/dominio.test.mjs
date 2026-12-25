import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../web/js/dominio/tiempo.js';
import * as S from '../web/js/dominio/sol.js';
import * as A from '../web/js/dominio/agenda.js';
import * as M from '../web/js/dominio/transporte.js';

const madrid = (iso) => Date.parse(iso);

test('antes de las 06:00 pertenece a la víspera', () => {
  assert.deepEqual(T.nocheDe(madrid('2027-01-01T04:59:00Z')), { noche: '2026-12-31', min: 1799 });
  assert.deepEqual(T.nocheDe(madrid('2027-01-01T05:00:00Z')), { noche: '2027-01-01', min: 360 });
  assert.equal(T.horaMas(1510), '01:10 +1');
  assert.deepEqual(T.aCivil('2026-12-31', 1510), { fecha: '2027-01-01', min: 70 });
  assert.deepEqual(T.aNoche('2027-03-01', 30), { noche: '2027-02-28', min: 1470 });
});

test('cambio de hora de marzo y octubre', () => {
  // 28-03-2027: a las 02:00 pasan a ser las 03:00
  assert.equal(new Date(T.epochDe('2027-03-27', 1440 + 90)).toISOString(), '2027-03-28T00:30:00.000Z');
  assert.equal(new Date(T.epochDe('2027-03-27', 1440 + 180)).toISOString(), '2027-03-28T01:00:00.000Z');
  assert.equal(T.civil(T.epochDe('2027-03-27', 1440 + 150)).min, 210);
  // 31-10-2027: las 02:30 se repiten; vale la primera
  assert.equal(new Date(T.epochDe('2027-10-30', 1440 + 150)).toISOString(), '2027-10-31T00:30:00.000Z');
  assert.equal(new Date(T.epochDe('2027-10-30', 1440 + 240)).toISOString(), '2027-10-31T03:00:00.000Z');
  for (const n of ['2026-12-25', '2027-07-10', '2027-03-28', '2027-10-31']) for (const m of [360, 720, 1320, 1440, 1700]) {
    assert.deepEqual(T.nocheDe(T.epochDe(n, m)), { noche: n, min: m });
  }
});

test('la semana acaba el domingo', () => {
  assert.deepEqual(T.intervalo('semana', '2026-12-25'), ['2026-12-25', '2026-12-27']);
  assert.deepEqual(T.intervalo('semana', '2026-12-27'), ['2026-12-27', '2026-12-27']);
  assert.equal(T.intervalo('todo', '2026-12-25')[1], '2027-03-24');
  assert.equal(T.valida('2027-02-29'), false);
});

test('sol de Madrid frente a efemérides conocidas', () => {
  const h = S.hitos('2026-12-25');                       // orto 08:36, ocaso 17:53 aprox.
  assert.ok(Math.abs(h.amanecer - (8 * 60 + 36)) <= 2, T.hora(h.amanecer));
  assert.ok(Math.abs(h.puesta - (17 * 60 + 53)) <= 2, T.hora(h.puesta));
  const v = S.hitos('2027-06-21');                       // orto 06:44, ocaso 21:48 aprox.
  assert.ok(Math.abs(v.amanecer - (6 * 60 + 44)) <= 2, T.hora(v.amanecer));
  assert.ok(Math.abs(v.puesta - (21 * 60 + 48)) <= 2, T.hora(v.puesta));
  const az = S.sol(T.epochDe('2026-12-25', h.puesta)).azimut;
  assert.ok(az > 238 && az < 242, String(az));
  assert.ok(Math.abs(S.sol(T.epochDe('2026-12-25', h.mediodia)).azimut - 180) < 1);
});

test('portada: siete minutos antes de la puesta o la hora real', () => {
  const dia = S.vistaInicial(madrid('2026-12-25T11:00:00Z'));
  assert.equal(dia.simulada, true);
  assert.equal(dia.min, S.hitos('2026-12-25').puesta - 7);
  assert.deepEqual(S.vistaInicial(madrid('2026-12-25T21:00:00Z')), { noche: '2026-12-25', min: 1320, simulada: false });
});

const ahora = madrid('2026-12-25T21:00:00Z');
const base = { id: 'a', sala: 'sol', titulo: 'X', noche: '2026-12-25', comprobado: '2026-12-25T18:00:00Z' };
const ini = { min: 1260, tipo: 'publicada' };

test('estados de concierto', () => {
  const e = (c, m = 1320, t = ahora) => A.estado({ ...base, ...c }, '2026-12-25', m, t);
  assert.equal(e({ inicio: ini, fin: { min: 1380, tipo: 'publicado' } }), 'directo');
  assert.equal(e({ inicio: ini, fin: { min: 1380, tipo: 'publicado' }, comprobado: '2026-12-22T18:00:00Z' }), 'empezado', 'un dato antiguo no enciende un directo');
  assert.equal(e({ inicio: ini, fin: { min: 1380, tipo: 'calendario' } }), 'calendario');
  assert.equal(e({ inicio: ini, fin: { min: 1439, tipo: 'calendario' } }), 'empezado', '23:59 administrativas');
  assert.equal(e({ inicio: ini, fin: { min: 1380, tipo: 'estimado' } }), 'estimado');
  assert.equal(e({ inicio: ini }), 'empezado');
  assert.equal(e({ inicio: ini }, 1200), 'proximo');
  assert.equal(e({ puertas: { min: 1200 } }), 'puertas');
  assert.equal(e({ inicio: ini, fin: { min: 1300, tipo: 'publicado' } }), 'terminado');
  assert.equal(e({ inicio: ini, estado: 'cancelado' }), 'cancelado');
  assert.equal(e({ noche: '2026-12-26', inicio: ini }), 'posterior');
});

test('dos pases: manda la actuación confirmada en curso', () => {
  const uno = { ...base, id: '1', titulo: 'Pase 1', inicio: { min: 1200, tipo: 'publicada' }, fin: { min: 1290, tipo: 'publicado' } };
  const dos = { ...base, id: '2', titulo: 'Pase 2', inicio: { min: 1320, tipo: 'publicada' }, fin: { min: 1410, tipo: 'publicado' } };
  const est = { ...base, id: '3', titulo: 'Otro', inicio: { min: 1190, tipo: 'publicada' }, fin: { min: 1400, tipo: 'estimado' } };
  assert.equal(A.estadoSala([est, dos, uno], '2026-12-25', 1250, ahora).concierto.id, '1');
  assert.equal(A.estadoSala([est, dos, uno], '2026-12-25', 1305, ahora).concierto.id, '3');
  assert.equal(A.estadoSala([uno, dos], '2026-12-25', 1330, ahora).concierto.id, '2');
  assert.equal(A.estadoSala([], '2026-12-25', 1330, ahora).estado, 'vacio');
});

const salas = new Map([['arena', { id: 'arena', nombre: 'Movistar Arena', barrio: 'Goya', xy: [2700, 800], alias: ['WiZink Center', 'Palacio de los Deportes', 'Barclaycard Center'], estaciones: ['Goya', "O'Donnell"] }],
  ['sol', { id: 'sol', nombre: 'Sala El Sol', barrio: 'Centro', xy: [200, 300], alias: [], estaciones: ['Gran Vía'] }]]);

test('búsqueda por alias y sin acentos, y filtros combinados', () => {
  const i = A.indiceSala(salas.get('arena'));
  for (const q of ['WiZink', 'Wi Zink', 'palacio de los deportes', 'BARCLAYCARD', 'goya', 'odonnell']) assert.ok(A.coincide(i, q), q);
  assert.ok(A.coincide(A.indiceSala(salas.get('sol')), 'gran via'));
  const l = [{ ...base, id: '1', genero: 'Rock', titulo: 'Ñu y Tú' }, { ...base, id: '2', sala: 'arena', noche: '2026-12-30', titulo: 'B' }];
  const ctx = { intervalo: ['2026-12-25', '2026-12-25'], favoritos: new Set(), origen: [0, 0] };
  assert.equal(A.filtrar(l, salas, { q: 'ñu' }, ctx).length, 1);
  assert.equal(A.filtrar(l, salas, { q: 'wizink' }, ctx).length, 0);
  assert.equal(A.siguienteFecha(l, salas, { q: 'wizink' }, ctx), '2026-12-30');
  assert.equal(A.filtrar(l, salas, { genero: '-' }, { ...ctx, intervalo: ['2026-12-25', '2027-01-31'] })[0].id, '2');
  assert.equal(A.filtrar(l, salas, { radio: 0.5 }, { ...ctx, intervalo: ['2026-12-25', '2027-01-31'] }).length, 1);
});

const red = {
  consultada: '2026-12-24T00:00:00Z', versiones: [{ capa: 'estaciones', fecha: '2026-12-20' }], avisos: [],
  salas: { riviera: { bocas: [
    { id: 'pa', estacion: 'pa', estacionNombre: 'Puerta del Ángel', metros: 640, cierre: 1530, trenes: [{ linea: '6', destino: 'Circular', paso: null, motivo: 'la línea circular no tiene una estimación fiable' }] },
    { id: 'pp', estacion: 'pp', estacionNombre: 'Príncipe Pío', metros: 1100, cierre: 1530, trenes: [{ linea: 'R', destino: 'Ópera', paso: 1533 }] }] } },
};
const pide = (o = {}) => M.vuelta({ red, sala: 'riviera', noche: '2026-12-25', ahora, ...o });

test('ejemplo de La Riviera: salir a las 01:08', () => {
  const v = pide({ fin: 1440 });
  assert.equal(v.paseo, 17);
  assert.equal(T.hora(v.limite), '01:08');
  assert.match(v.porque, /Puerta del Ángel está más cerca, pero la línea circular/);
  assert.equal(pide({ salida: 1510 }).margen, -2);
  assert.equal(pide({ salida: 1510, paseo: 12 }).margen, 3);
  assert.equal(pide({ salida: 1510 }).titulo, 'Te faltan 2 min');
});

test('vuelta sin fin, red antigua, versión inválida y corte', () => {
  assert.equal(pide().sinFin, true);
  assert.equal(pide().titulo, 'Salir antes de 01:08');
  assert.equal(M.vuelta({ red: { ...red, consultada: '2026-11-20T00:00:00Z' }, sala: 'riviera', noche: '2026-12-25', ahora }).ok, false);
  assert.equal(M.vuelta({ red: { ...red, versiones: [{ capa: 'x', fecha: 'ayer' }] }, sala: 'riviera', noche: '2026-12-25', ahora }).ok, false);
  assert.equal(M.vuelta({ red: { ...red, versiones: [{ capa: 'x', fecha: '2026-10-01' }] }, sala: 'riviera', noche: '2026-12-25', ahora }).ok, false);
  const corte = { ...red, avisos: [{ lineas: ['R'], desde: '2026-12-25', hasta: '2026-12-25', corte: true }] };
  assert.equal(M.vuelta({ red: corte, sala: 'riviera', noche: '2026-12-25', ahora }).titulo, 'Vuelta sin confirmar');
  assert.equal(M.vuelta({ red: corte, sala: 'riviera', noche: '2026-12-26', ahora }).ok, true, 'el corte caduca con su fecha');
  assert.equal(M.vuelta({ red, sala: 'sol', noche: '2026-12-25', ahora }).ok, false);
});

test('cierre de boca anterior al tren y al revés', () => {
  assert.equal(M.limite({ cierre: 1530, pasos: [1550], paseo: 10 }), 1515);
  assert.equal(M.limite({ cierre: 1530, pasos: [1520], paseo: 10 }), 1505);
  assert.equal(M.limite({ cierre: null, pasos: [1520], paseo: 10 }), null);
  assert.equal(M.limite({ cierre: 1530, pasos: [], paseo: 10 }), null);
  assert.equal(M.paseoMin(1), 1);
  assert.equal(M.paseoMin(undefined), null);
});

test('simulador: salidas imposibles y tramos que se apagan', () => {
  assert.match(M.validarSalida({ inicio: ini }, 1200), /antes del inicio/);
  assert.match(M.validarSalida({ puertas: { min: 1260 } }, 1200), /puertas/);
  assert.equal(M.validarSalida({ inicio: ini }, 1510), null);
  assert.equal(M.brilloTramo({ hasta: 1540 }, 1535).nivel, 1);
  assert.ok(M.brilloTramo({ hasta: 1540 }, 1560).nivel < 0.2);
  assert.equal(M.brilloTramo({ hasta: null }, 1500).incierto, true);
  assert.equal(M.brilloTramo({ hasta: 1540 }, 1400, [{ corte: true }]).corte, true);
});

test('horario por tipo de noche, festivos en viernes y horario caducado', () => {
  const pasos = { LJ: 1387, V: 1538, S: 1538, DF: 1387 };
  assert.equal(M.pasoDe(pasos, '2027-01-07', []), 1387);
  assert.equal(M.pasoDe(pasos, '2027-01-08', []), 1538);
  assert.equal(M.pasoDe(pasos, '2027-01-01', ['2027-01-01']), 1387);
  const red = { consultada: '2026-12-25T00:00:00Z', versiones: [{ capa: 'x', fecha: '2026-12-25' }], festivos: [], avisos: [{ lineas: ['6'], estaciones: ['pp'], entre: ['pa', 'pp', 'mo'], corte: true, desde: '2026-12-26', hasta: '2027-01-04' }],
    salas: { r: { bocas: [{ id: 'a', estacion: 'pa', estacionNombre: 'Cerca', metros: 600, cierre: 1530, trenes: [{ linea: '6', destino: 'x', pasos }] }, { id: 'b', estacion: 'pp', estacionNombre: 'Lejos', metros: 1100, cierre: 1530, trenes: [{ linea: '6', destino: 'x', pasos }, { linea: 'R', destino: 'Ópera', pasos: { LJ: 1533, V: 1533, S: 1533, DF: 1533 }, hasta: '2027-01-10' }] }] } } };
  const v = (noche) => M.vuelta({ red, sala: 'r', noche, ahora: Date.parse('2026-12-25T12:00:00Z') });
  assert.equal(v('2027-01-08').boca.id, 'a');               // viernes: la cercana sirve hasta el cierre
  assert.equal(v('2027-01-07').boca.id, 'b');               // jueves: la 6 acaba a las 23:07
  assert.match(v('2027-01-07').porque, /último tren pasa a las 23:07/);
  assert.equal(v('2027-01-14').boca.id, 'a');               // horario del ramal ya vencido: no se extrapola
  assert.equal(M.opciones(red, 'r', '2026-12-28')[1].trenes[0].motivo, 'hay un corte anunciado');
  for (const n of ['2026-12-24', '2026-12-31', '2027-12-31']) assert.equal(v(n).ok, false, n);   // horario especial: nunca se promete tren
});
