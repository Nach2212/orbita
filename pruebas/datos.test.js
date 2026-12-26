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

// ---------- 3.6: división en %, saldos solos y fondos cortos ----------
const TOPES = { cuentas: [{ nombre: 'Básico', regla: 0.5, saldo: 1 }, { nombre: 'Ocio', regla: 0.3, saldo: 1 }, { nombre: 'Ahorro', regla: 0.2, saldo: 1 }],
  grupos: [{ id: 'basico', nombre: 'Básico', tope: 50000, usado: 10 }, { id: 'ocio', nombre: 'Ocio', tope: 20000, usado: 0 }, { id: 'lab', nombre: 'Lab', tope: 10000, usado: 0 }] };
test('división: con el cerebro actual sale de los topes; con el nuevo, del Excel; ahorro va al final', () => {
  const d = D.division(TOPES); assert.equal(d.base, 100000); assert.deepEqual(d.partes.map((p) => [p.id, p.parte, p.monto]), [['basico', 50, 50000], ['ocio', 20, 20000], ['lab', 10, 10000], ['ahorro', 20, 20000]]); assert.equal(d.suma, 100);
  const e = D.division({ ...TOPES, division: { base: 1000, partes: [{ id: 'ahorro', nombre: 'Ahorro', parte: 0.125, monto: 125 }, { id: 'basico', nombre: 'Básico', parte: 0.5, monto: 500 }] } });
  assert.deepEqual(e.partes.map((p) => [p.id, p.parte, p.usado]), [['basico', 50, 10], ['ahorro', 12.5, null]]); assert.equal(e.suma, 63); assert.equal(D.division({ grupos: [] }), null);
});
test('último saldo movido: en palabras y con lo que se puede corregir', () => {
  const t = (u) => D.ultimoSaldo({ ultimoSaldo: { cambio: 'x', detalle: 'Café', tipo: 'gasto', deltas: {}, opciones: [], ...u } });
  assert.equal(t({ deltas: { Ocio: -500 } }).texto, 'salieron $500 de Ocio.'); const dos = t({ deltas: { 'Básico': -1000, Ahorro: -4000 }, opciones: ['Ahorro'] }); assert.equal(dos.texto, 'salieron $1.000 de Básico y $4.000 de Ahorro.'); assert.equal(dos.opciones[0].texto, 'Que salga todo de Ahorro');
  const i = t({ tipo: 'ingreso', deltas: { 'Básico': 900 }, opciones: ['Ahorro'] }); assert.equal(i.texto, 'entraron $900 a Básico.'); assert.equal(i.opciones[0].texto, 'Dejarlo en Ahorro');
  assert.match(t({ porque: 'anterior', opciones: ['auto'] }).texto, /antes de que los anotaras/); assert.match(t({ deltas: { Ocio: -500 }, falta: 300 }).texto, /No alcanzaba por \$300/); assert.equal(D.ultimoSaldo({}), null);
});
test('fondos: a la vista los elegidos y los 3 que cierran antes, el resto en Ver más', () => {
  const h = Date.now(), f = (n, elegido) => ({ organismo: 'F' + n, fecha: h + n * 864e5, elegido });
  const r = D.fondos({ fondosTodos: [f(50, true), f(9), f(3), f(30), f(20), f(5)] }, h); assert.deepEqual([r.elegidos, r.cerca, r.resto].map((xs) => xs.map((x) => x.organismo)), [['F50'], ['F3', 'F5', 'F9'], ['F20', 'F30']]);
});

// ---------- 3.7: la semana sale de Google Calendar ----------
const L4 = Date.parse('2027-01-04T00:00:00-03:00'), agendado = (dia, h, estado, min = 30) => ({ inicio: L4 + dia * 864e5 + h * 3600e3, titulo: 'E' + dia, deporte: 'trote', min, estado });
test('semana de entreno: tres estados con la hora de ahora, lo siguiente y la próxima', () => {
  const p = { semana: { desde: L4, total: 3, hechos: 1, extra: 0, entrenos: [agendado(0, 9, 'hecho'), agendado(1, 21, 'viene'), agendado(3, 21, 'viene')] }, proxima_semana: { desde: L4 + 7 * 864e5, total: 6, hechos: 0, entrenos: [agendado(7, 9, 'viene')] } };
  let s = D.semanaEntreno(p, L4 + 2 * 864e5 + 10 * 3600e3); assert.deepEqual(s.entrenos.map((x) => x.estado), ['hecho', 'falta', 'viene']); assert.equal(s.siguiente.titulo, 'E3'); assert.equal(s.proxima, 6);
  s = D.semanaEntreno(p, L4 + 6 * 864e5 + 23 * 3600e3); assert.equal(s.siguiente.titulo, 'E7');       // domingo en la noche: ya viene el lunes
  s = D.semanaEntreno(p, L4 + 8 * 864e5); assert.equal(s.total, 6); assert.equal(s.proxima, null);     // datos guardados de la semana pasada
  assert.equal(D.semanaEntreno(p, L4 + 20 * 864e5), null); assert.equal(D.semanaEntreno({}, L4), null);
  assert.equal(D.puedeAnotarse(agendado(1, 21, 'falta'), L4 + 864e5 + 23 * 3600e3), false); assert.equal(D.puedeAnotarse(agendado(1, 21, 'falta'), L4 + 2 * 864e5 + 3600e3), true); assert.equal(D.diaCorto(L4 + 9 * 3600e3), 'lun 4');
});
test('entrenos: movilidad, yoga y duatlón cuentan; el nado y la bici tienen su nombre', () => {
  ['Movilidad y hombros en casa', 'Yoga', 'Duatlón', 'HIIT 20 min', 'Elongación'].forEach((t) => assert.ok(D.esEntreno({ titulo: t }), t)); ['Movilidad sustentable: clase', 'Movilidad académica'].forEach((t) => assert.ok(!D.esEntreno({ titulo: t }), t));
  assert.deepEqual(['Ciclismo', 'Natación (piscina)', 'Natación / Ciclismo', 'Elíptica'].map((tipo) => D.nombreEntreno({ grupo: 'cardio', tipo })), ['Bici', 'Natación', 'Natación o bici', 'Elíptica']);
});

// ---------- por revisar ----------
const FEB = en('2027-02-01T12:00:00');
const planillas = (o = {}) => ({
  proyectos: { ok: true, enCurso: [{ nombre: 'Obra Uno', estado: 'Producción', paso: { texto: 'Crear borrador', fecha: en('2026-11-12T00:00:00'), origen: 'tuyo' } }, { nombre: 'Dos_Tazas (VR)', estado: 'Producción', paso: { texto: 'Grabar', fecha: en('2026-12-15T00:00:00'), origen: 'tuyo' } }],
    terminados: [{ nombre: 'Juego Tres', estado: 'Terminado' }], pausa: [], ideas: [],
    fondosTodos: [{ organismo: 'Fondo A', proyecto: 'Mapa / Obra uno', fecha: FEB }, { organismo: 'Fondo B', proyecto: 'dos tazas', fecha: FEB }, { organismo: 'Fondo C', proyecto: 'Mapa', fecha: FEB }], fondosFuera: [{ organismo: 'Festival Caro' }] },
  prioridades: { fecha: '2026-12-22', lista: [{ texto: 'Revisar tráiler de Juego Tres', motivo: '' }, { texto: 'Trotar', motivo: '' }] }, ...o });
test('por revisar: las tres cosas, con el cerebro de hoy (sin revision)', () => {
  const r = D.porRevisar(planillas(), AHORA);
  assert.deepEqual(r.cosas.map((x) => x.que), ['Pasos vencidos', 'Fondos sin proyecto', 'Prioridades de hoy']); assert.equal(r.completa, false);
  assert.deepEqual(r.cosas[0].partes.map((x) => x.texto), ['Obra Uno']);                       // 7 días de atraso todavía no cuenta
  assert.deepEqual(r.cosas[1].partes, [{ texto: 'Mapa', detalle: 'Lo nombran Fondo A y Fondo C' }]);   // sin importar mayúsculas, guiones ni paréntesis
  assert.equal(r.cosas[2].partes.length, 1); assert.equal(r.cosas[2].partes[0].proyecto.nombre, 'Juego Tres');
});
test('por revisar: al arreglarlo sale de la lista, y las prioridades de ayer no cuentan', () => {
  const d = planillas(); d.proyectos.enCurso[0].paso.fecha = en('2027-01-05T00:00:00'); d.proyectos.ideas.push({ nombre: 'Mapa' }); d.prioridades.fecha = '2026-12-21';
  assert.deepEqual(D.porRevisar(d, AHORA).cosas, []);
  d.prioridades = { fecha: '2026-12-22', lista: [{ texto: 'Postular al Festival Caro' }] }; assert.match(D.porRevisar(d, AHORA).cosas[0].partes[0].detalle, /no vas a postular a Festival Caro/);
});
test('por revisar: lo que solo ve el cerebro se suma sin repetir lo que ya se mira aquí', () => {
  const cosas = [{ que: 'Pasos vencidos', estado: 'no calza', detalle: 'viejo' }, { que: 'Categorías', estado: 'no calza', detalle: 'lab no tiene grupo; Otra no está en Presupuesto' }, { que: 'Algo nuevo', estado: 'no calza', detalle: 'x', arreglo: 'Haz esto' }, { que: 'Carrera', estado: 'sin leer', detalle: 'e' }];
  const r = D.porRevisar({ proyectos: { ok: true, enCurso: [], ideas: [] }, revision: { cosas, revisado: 5, enlaces: { finanzas: 'https://docs.google.com/x' } } }, AHORA);
  assert.deepEqual(r.cosas.map((x) => x.que), ['Categorías', 'Algo nuevo']); assert.deepEqual(r.cosas[0].partes.map((x) => x.texto), ['Lab no tiene grupo', 'Otra no está en Presupuesto']); assert.equal(r.cosas[1].hacer, 'Haz esto'); assert.deepEqual(r.sinLeer, ['Carrera']); assert.ok(r.completa);
});
test('por revisar: sin datos o con la planilla caída no revienta', () => { [null, {}, { proyectos: { ok: false } }, { revision: null }].forEach((d) => assert.deepEqual(D.porRevisar(d, AHORA).cosas, [])); });

test('completar: bici y natación por separado, con lo del reloj elegido', () => {
  const t = (tipo, grupo = 'cardio') => D.tiposDe({ tipo, grupo });
  assert.equal(t('Ciclismo').elegido, 'bici'); assert.equal(t('Bicicleta estática').elegido, 'bici'); assert.equal(t('Natación (aguas abiertas)').elegido, 'nado'); assert.equal(t('Running', 'trote').elegido, 'trote');
  assert.deepEqual(t('Ciclismo').opciones.map((x) => x[1]), ['Trote', 'Bici', 'Natación', 'Calistenia o fuerza', 'Movilidad', 'Cerro']);
  assert.deepEqual(t('Otro (0)', 'otro').opciones[0], ['', 'Elige uno']); assert.equal(t('Otro (0)', 'otro').elegido, ''); assert.deepEqual(t('Elíptica').opciones.pop(), ['cardio', 'Elíptica']);
  assert.deepEqual(D.tipoElegido({ tipo: 'Ciclismo' }, 'bici', 'x'), { grupo: 'cardio', deporte: 'bici', notas: 'x' });
  assert.deepEqual(D.tipoElegido({ tipo: 'Otro (0)' }, 'nado', ''), { grupo: 'cardio', deporte: 'nado', notas: 'Nado.' });
  assert.deepEqual(D.tipoElegido({ tipo: 'Otro (0)' }, 'fuerza', 'x'), { grupo: 'fuerza', notas: 'x' }); assert.equal(D.deporteDe('Natación / Ciclismo'), '');
});

// ---------- 4.0: tres deportes por separado y el entreno cambiado ----------
{
  const T = (s) => Date.parse(s + ':00-03:00'), ahora = T('2026-12-25T18:00'), e = (dia, deporte, estado) => ({ inicio: T(dia + 'T21:00'), titulo: deporte, deporte, min: 35, estado }), h = (dia, tipo, grupo, km, min = 20) => ({ fecha: T(dia + 'T16:00'), tipo, grupo, km, min });
  const semana = (dias, entrenos) => D.semanaEntreno({ ok: true, dias, semana: { desde: T('2026-12-21T00:00'), total: entrenos.length, hechos: entrenos.filter((x) => x.estado === 'hecho').length, extra: 0, entrenos } }, ahora);
  test('bici, trote y natación van aparte, y fuerza se cuenta sin km', () => {
    const p = { dias: [h('2026-12-25', 'Ciclismo', 'cardio', 5.3), h('2026-12-25', 'Ciclismo', 'cardio', 4.7), h('2026-12-23', 'Natación (piscina)', 'cardio', 0.5), h('2026-12-22', 'Calistenia', 'fuerza', 0), h('2026-12-18', 'Running', 'trote', 13)] }, s = D.porDeporte(p, ahora);
    assert.deepEqual(s.deportes.map((x) => [x.nombre, x.km, x.veces]), [['Bici', 10, 2], ['Trote', 0, 0], ['Natación', 0.5, 1]]); assert.deepEqual(s.otros.map((x) => [x.nombre, x.veces]), [['Calistenia', 1]]); assert.equal(D.porDeporte(p, ahora, 1).deportes[1].km, 13);
    assert.deepEqual([D.distancia('nado', 0.5), D.distancia('nado', 1.5), D.distancia('bici', 10)], [['500', 'm'], ['1,5', 'km'], ['10', 'km']]);
  });
  test('"Bici en vez de calistenia": junta las dos salidas, cuenta en la semana y no queda como extra', () => {
    const s = semana([h('2026-12-25', 'Ciclismo', 'cardio', 5.3), h('2026-12-25', 'Ciclismo', 'cardio', 4.7)], [e('2026-12-23', 'fuerza', 'falta'), e('2026-12-25', 'fuerza', 'hecho')]), c = s.entrenos[1].cambio;
    assert.deepEqual([c.nombre, c.por, c.km, c.veces], ['Bici', 'calistenia', 10, 2]); assert.equal(s.extra, 0); assert.equal(s.entrenos[0].cambio, undefined);
  });
  test('lo que tocaba no es un cambio, y lo de más sí es extra', () => {
    const s = semana([h('2026-12-25', 'Calistenia', 'fuerza', 0), h('2026-12-25', 'Ciclismo', 'cardio', 5)], [e('2026-12-25', 'fuerza', 'hecho')]); assert.equal(s.entrenos[0].cambio, undefined); assert.equal(s.extra, 1);
    assert.equal(semana([], [e('2026-12-25', 'fuerza', 'hecho')]).entrenos[0].cambio, undefined);
  });
  test('título corto: sin paréntesis, sin ✅ y sin el emoji roto', () => { assert.equal(D.tituloCorto('✅ \uFFFD Calistenia en Casa (Esquema 5 Bloques: Lunes / Miércoles / Viernes) (4.7 km)'), 'Calistenia en Casa'); assert.equal(D.tituloCorto('(solo esto)'), '(solo esto)'); });
}

// ---------- 4.0.1: el entreno sin esfuerzo ni dolor queda arriba en Hoy ----------
test('faltan de anotar: del más nuevo al más viejo, los de la última semana en Hoy y todos en Ejercicio', () => {
  const x = (huella, dia, extra) => ({ huella, fecha: en(dia + 'T11:00:00'), falta: true, ...extra });
  const p = { ultimos: [x('viejo', '2026-12-10'), x('ayer', '2026-12-21'), x('hoy', '2026-12-22'), x('listo', '2026-12-20', { falta: false }), x('fallo', '2026-12-19', { falta: false, _error: 'sin señal' })] };
  assert.deepEqual(D.sinSentir(p, AHORA).map((e) => e.huella), ['hoy', 'ayer', 'fallo']);
  assert.deepEqual(D.sinSentir(p, AHORA, Infinity).map((e) => e.huella), ['hoy', 'ayer', 'fallo', 'viejo']);
  assert.deepEqual(p.ultimos.map((e) => e.huella), ['viejo', 'ayer', 'hoy', 'listo', 'fallo']);
  assert.deepEqual(D.sinSentir(null, AHORA), []);
});
test('el entreno agendado para la noche que hiciste en la mañana ya no queda por hacer', () => {
  const s = { entrenos: [{ inicio: 5, estado: 'hecho' }, { inicio: 6, estado: 'hoy' }] };
  assert.equal(D.yaHecho(s, { inicio: 5 }), true); assert.equal(D.yaHecho(s, { inicio: 6 }), false);
  assert.equal(D.yaHecho(null, { inicio: 5 }), false); assert.equal(D.yaHecho(s, undefined), false);
});
