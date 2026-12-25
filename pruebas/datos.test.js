const test = require('node:test');
const assert = require('node:assert');
const D = require('../js/datos.js');

const AHORA = Date.parse('2026-12-22T10:00:00-03:00');
const en = (iso) => Date.parse(iso + '-03:00');
const evento = (titulo, ini, fin, todoElDia = false) => ({ titulo, inicio: en(ini), fin: en(fin), todoElDia });

test('los días se cuentan por calendario, no por bloques de 24 h', () => {
  assert.equal(D.diasHasta(en('2026-12-22T23:59:00'), AHORA), 0);
  assert.equal(D.diasHasta(en('2026-12-23T00:00:00'), AHORA), 1);
  assert.equal(D.diasHasta(en('2026-12-21T23:59:00'), AHORA), -1);
});
test('la fecha manda sobre el "dias" guardado', () => {
  assert.equal(D.diasDe({ fecha: en('2026-12-24T23:59:00'), dias: 9 }, AHORA), 2);
  assert.equal(D.diasDe({ dias: 9 }, AHORA), 9);
  assert.equal(D.textoDias(-3), 'hace 3 días');
});
test('Terminado y Pausa no son proyectos activos', () => {
  const g = D.separarProyectos({ enCurso: [
    { nombre: 'A', estado: 'Producción' }, { nombre: 'B', estado: 'Terminado' }, { nombre: 'C', estado: 'Pausa' },
    { nombre: 'D', estado: 'Postproducción' }, { nombre: 'E', estado: ' en pausa ' }, { nombre: 'F', estado: 'En Desarrollo' }],
  ideas: [{ nombre: 'I', estado: 'Idea' }] }, AHORA);
  assert.deepEqual(g.activos.map((x) => x.nombre), ['A', 'D', 'F']);
  assert.deepEqual(g.pausa.map((x) => x.nombre), ['C', 'E']);
  assert.deepEqual(g.terminados.map((x) => x.nombre), ['B']);
  assert.deepEqual(g.ideas.map((x) => x.nombre), ['I']);
});
test('un emoji delante del Estado no lo vuelve activo', () => {
  assert.equal(D.grupoProyecto('⏸️ Pausa'), 'pausa');
  assert.equal(D.grupoProyecto('✅ Terminado'), 'terminados');
  assert.equal(D.grupoProyecto('🚀 Producción'), 'activos');
  assert.equal(D.grupoProyecto(''), 'activos');
});
test('activos: primero lo urgente, después sin fecha, al final sin paso', () => {
  const g = D.separarProyectos({ enCurso: [{ nombre: 'sin' }, { nombre: 'nofecha', paso: { texto: 'x' } }, { nombre: 'ya', paso: { texto: 'y', dias: 2 } }] }, AHORA);
  assert.deepEqual(g.activos.map((x) => x.nombre), ['ya', 'nofecha', 'sin']);
});
test('plazos: une fondos y pasos propios, sin repetir el fondo ni usar proyectos cerrados', () => {
  const p = { ok: true, enCurso: [
    { nombre: 'A', estado: 'Producción', paso: { texto: 'Postular', dias: 2, origen: 'fondo' } },
    { nombre: 'B', estado: 'Producción', paso: { texto: 'Grabar', dias: 1, origen: 'tuyo' } },
    { nombre: 'C', estado: 'Terminado', paso: { texto: 'Viejo', dias: 0, origen: 'tuyo' } }],
  fondos: [{ organismo: 'Fondo', proyecto: 'A', dias: 2 }, { organismo: 'Lejano', dias: 40 }] };
  assert.deepEqual(D.plazos(p, AHORA).map((x) => x.texto), ['Grabar', 'Fondo', 'Lejano']);
  assert.deepEqual(D.plazosCercanos(p, AHORA).map((x) => x.texto), ['Grabar', 'Fondo']);
  assert.deepEqual(D.plazosCercanos({ ok: true, fondos: [{ organismo: 'Lejano', dias: 40 }] }, AHORA).map((x) => x.texto), ['Lejano']);
  assert.deepEqual(D.plazos({ ok: false }, AHORA), []);
});
test('agenda separa hoy y mañana y saca lo terminado', () => {
  const a = D.agenda([evento('Pasó', '2026-12-22T08:00:00', '2026-12-22T09:00:00'), evento('Hoy', '2026-12-22T14:00:00', '2026-12-22T15:00:00'),
    evento('Viaje', '2026-12-21T00:00:00', '2026-12-24T00:00:00', true), evento('Mañana', '2026-12-23T09:00:00', '2026-12-23T10:00:00')], AHORA);
  assert.deepEqual(a.hoy.map((e) => e.titulo), ['Viaje', 'Hoy']);
  assert.deepEqual(a.manana.map((e) => e.titulo), ['Mañana']);
});
test('reconoce entrenos sin confundir otras palabras', () => {
  ['Running 5 km Z2', 'Calistenia · Hombros', 'Entrenamiento', 'Trote suave'].forEach((t) => assert.ok(D.esEntreno({ titulo: t }), t));
  ['Entrega de informe', 'Recorrer la sala', 'Reunión'].forEach((t) => assert.ok(!D.esEntreno({ titulo: t }), t));
});
test('prioridades: usa las del cerebro solo si son de hoy', () => {
  const lista = [1, 2, 3, 4].map((n) => ({ texto: 'P' + n }));
  assert.equal(D.prioridades({ prioridades: { fecha: '2026-12-22', estado: 'generado', lista } }, AHORA).lista.length, 3);
  const vieja = D.prioridades({ prioridades: { fecha: '2026-12-21', estado: 'generado', lista } }, AHORA);
  assert.ok(vieja.planB); assert.equal(vieja.lista.length, 0);
});
test('plan B: entreno, plazo y evento; con dolor alto propone descanso', () => {
  const d = { eventos: [evento('Reunión', '2026-12-22T12:00:00', '2026-12-22T13:00:00'), evento('Running', '2026-12-22T21:00:00', '2026-12-22T22:00:00')],
    proyectos: { ok: true, enCurso: [], fondos: [{ organismo: 'CNTV', dias: 3 }] } };
  assert.deepEqual(D.prioridades(d, AHORA).lista.map((x) => x.texto), ['Running', 'Postular a CNTV', 'Reunión']);
  assert.equal(D.prioridades({ ...d, deporte: { ultimo: { dolor: 7 } } }, AHORA).lista[0].texto, 'Descanso o movilidad');
});
test('un movimiento interno no lleva signo', () => {
  assert.equal(D.signoMovimiento('movimiento_interno'), '');
  assert.equal(D.signoMovimiento('gasto'), '−');
});
test('un proyecto activo nunca dice que venció: dice para cuándo era el paso', () => {
  assert.equal(D.textoPaso({ fecha: en('2026-11-12T00:00:00') }, AHORA), 'Lo tenías para el 12 nov');
  assert.equal(D.textoPaso({ fecha: en('2026-12-28T00:00:00') }, AHORA), 'Para el 28 dic, en 6 días');
  assert.equal(D.textoPaso({ fecha: en('2026-12-22T00:00:00') }, AHORA), 'Para hoy'); assert.equal(D.textoPaso({ texto: 'x' }, AHORA), '');
  const p = { ok: true, enCurso: [{ nombre: 'Codex', estado: 'Producción', paso: { texto: 'Borrador', fecha: en('2026-11-12T00:00:00'), origen: 'tuyo' } }], fondos: [] };
  assert.equal(D.prioridades({ eventos: [], proyectos: p }, AHORA).lista[0].motivo, 'Codex, lo tenías para el 12 nov');
  assert.equal(D.pasosPasados(p, AHORA).length, 1); assert.equal(D.proximos(p, AHORA).length, 0);
});
test('fondos: elegidos aparte; con el cerebro anterior sirven los 8 de siempre', () => {
  const n = D.fondos({ fondos: [{ organismo: 'viejo', dias: 1 }], fondosTodos: [{ organismo: 'A', dias: 3, elegido: true }, { organismo: 'B', dias: 4 }, { organismo: 'C', dias: -1 }], fondosFuera: [{ organismo: 'D' }] }, AHORA);
  assert.deepEqual([n.elegidos, n.porDecidir, n.fuera].map((x) => x.map((f) => f.organismo)), [['A'], ['B'], ['D']]);
  assert.deepEqual(D.fondos({ fondos: [{ organismo: 'viejo', dias: 1 }] }, AHORA).porDecidir.map((f) => f.organismo), ['viejo']);
});
test('cuentas: total, banco de cada una y fecha solo si se sabe la de todas', () => {
  const c = D.cuentas({ cuentas: [{ nombre: 'Básico', saldo: 1000, fecha: 5 }, { nombre: 'Ocio', saldo: 4000, fecha: 9 }] });
  assert.equal(c.total, 5000); assert.equal(c.fecha, 5); assert.deepEqual(c.lista.map((x) => x.banco), ['Mercado Pago', 'BICE']);
  assert.equal(D.cuentas({ cuentas: [{ nombre: 'Básico', saldo: 1 }] }).fecha, null); assert.equal(D.cuentas(null).total, 0);
});
