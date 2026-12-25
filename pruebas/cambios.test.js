// Los cambios al tiro (js/cambios.js): nada parpadea, nada se envía dos veces y lo que falla vuelve atrás.
const test = require('node:test'), a = require('node:assert'), C = require('../js/cambios.js');
const AHORA = Date.now(), T = (n) => AHORA + n * 1000;
const base = () => ({ ok: true,
  movimientos: { ok: true, total: 2, pendientes: [{ huella: 'h1', fecha: AHORA, tipo: 'gasto', monto: 5000, categoria: 'Comida', comercio: 'Café' }, { huella: 'h2', fecha: AHORA, tipo: 'gasto', monto: 100, categoria: 'Ocio' }] },
  cobros: { ok: true, total: 300, pendientes: [{ id: 'c1', quien: 'Ana', monto: 300 }] },
  finanzas: { ok: true, ingresos: 0, gastos: 1000, saldo: -1000, categorias: [{ nombre: 'Comida', monto: 1000, grupo: 'basico' }], grupos: [{ id: 'basico', usado: 1000, tope: 5000 }], ultimos: [], porDia: [], cuentas: [{ nombre: 'Ocio', saldo: 10, fecha: null }] },
  proyectos: { ok: true, enCurso: [{ nombre: 'P', estado: 'Producción', paso: { texto: 'uno', origen: 'tuyo' } }], pausa: [], fondosTodos: [{ organismo: 'F', linea: 'L', fecha: T(9e5) }], fondosFuera: [] } });
const empezar = (accion, datos) => { const K = C.crearLista(), crudo = base(), x = K.crear(accion, datos, C.antesDe(crudo, accion, datos), T(0)); return { K, crudo, x }; };

test('confirmar: guardando se marca, guardado se va y suma una sola vez', () => {
  const { K, crudo, x } = empezar('mov_confirmar', { huella: 'h1' });
  a.equal(K.aplicar(crudo).movimientos.pendientes[0]._guardando, 'Guardando…'); a.equal(K.crear('mov_confirmar', { huella: 'h1' }), null); a.equal(K.crear('mov_descartar', { huella: 'h1' }), null);
  K.ok(x, { cambio: 'b1' }, T(3)); let d = K.aplicar(crudo);
  a.deepEqual(d.movimientos.pendientes.map((m) => m.huella), ['h2']); a.equal(d.finanzas.gastos, 6000); a.equal(d.finanzas.categorias[0].monto, 6000); a.equal(d.finanzas.grupos[0].usado, 6000); a.equal(d.finanzas.ultimos[0].desc, 'Café');
  a.equal(crudo.finanzas.gastos, 1000);
  // datos pedidos antes de guardar: no se usan. Datos nuevos: ya lo traen y no se suma de nuevo
  a.ok(K.solapa(T(1))); a.ok(!K.solapa(T(4)));
  const nuevo = base(); nuevo.movimientos.pendientes.shift(); nuevo.movimientos.total = 1; nuevo.finanzas.gastos = 6000; K.llego(nuevo, T(4), T(5));
  a.equal(K.aplicar(nuevo).finanzas.gastos, 6000);
});
test('datos viejos guardados en el cerebro: el cambio sigue puesto hasta que lleguen los buenos', () => {
  const { K, crudo, x } = empezar('mov_confirmar', { huella: 'h1' }); K.ok(x, {}, T(3)); K.llego(crudo, T(4), T(5));
  a.equal(K.aplicar(crudo).movimientos.pendientes.length, 1); K.llego(crudo, T(700), T(701)); a.equal(K.aplicar(crudo).movimientos.pendientes.length, 2);
});
test('deshacer lo que los datos ya traían: vuelve a la lista y se resta', () => {
  const { K, x } = empezar('mov_confirmar', { huella: 'h1' }); K.ok(x, { cambio: 'b1' }, T(3));
  const nuevo = base(); nuevo.movimientos.pendientes.shift(); nuevo.finanzas.gastos = 6000; nuevo.finanzas.categorias[0].monto = 6000; K.llego(nuevo, T(4), T(5));
  K.deshacer(K.buscarCambio('b1')); let d = K.aplicar(nuevo); a.equal(d.movimientos.pendientes[0]._guardando, 'Deshaciendo…'); a.equal(d.finanzas.gastos, 1000);
  K.noDeshecho(x); a.equal(K.aplicar(nuevo).finanzas.gastos, 6000); K.deshacer(x); K.deshecho(x, {}, T(6)); K.llego(base(), T(7), T(8)); a.equal(K.aplicar(base()).finanzas.gastos, 1000);
});
test('si falla, vuelve atrás, lo dice en la fila y se puede intentar de nuevo', () => {
  const { K, crudo, x } = empezar('cobro_pagado', { id: 'c1' }); K.falla(x, 'Sin señal', T(2)); const c = K.aplicar(crudo).cobros.pendientes[0];
  a.equal(c._error, 'Sin señal'); a.equal(c._guardando, undefined); a.equal(K.aplicar(crudo).cobros.total, 300); a.ok(K.crear('cobro_pagado', { id: 'c1' }, c));
});
test('cobro nuevo: aparece al tiro, no se repite cuando llega el de verdad y sin guardar no suma', () => {
  const { K, crudo, x } = empezar('cobro_nuevo', { quien: 'Beto', monto: '200' }); a.equal(K.aplicar(crudo).cobros.total, 500);
  K.ok(x, { id: 'cob_9' }, T(2)); const n = base(); n.cobros.pendientes.push({ id: 'cob_9', quien: 'Beto', monto: 200 }); a.equal(K.aplicar(n).cobros.pendientes.length, 2); a.equal(K.aplicar(crudo).cobros.total, 500);
  const e = empezar('cobro_nuevo', { quien: 'Beto', monto: '200' }); e.K.falla(e.x, 'no'); a.equal(e.K.aplicar(e.crudo).cobros.total, 300);
});
test('proyecto, paso, fondo y saldos se ven al tiro y vuelven si fallan', () => {
  const casos = [['proyecto_estado', { nombre: 'P', estado: 'pausa' }, (d) => d.proyectos.enCurso[0].estado, 'Pausa', 'Producción'], ['proyecto_paso', { nombre: 'P', paso: 'dos', fecha: '2027-01-05' }, (d) => d.proyectos.enCurso[0].paso.texto, 'dos', 'uno'],
    ['fondo_estado', { organismo: 'F', linea: 'L', estado: 'no' }, (d) => d.proyectos.fondosFuera.length, 1, 0], ['cuentas_saldo', { saldos: { Ocio: 99 } }, (d) => d.finanzas.cuentas[0].saldo, 99, 10]];
  casos.forEach(([accion, datos, ver, si, no]) => { let e = empezar(accion, datos); a.equal(ver(e.K.aplicar(e.crudo)), si, accion); e.K.falla(e.x, 'no'); a.equal(ver(e.K.aplicar(e.crudo)), no, accion);
    e = empezar(accion, datos); e.K.ok(e.x, { cambio: 'z' }, T(1)); const nuevo = e.K.aplicar(e.crudo); e.K.llego(nuevo, T(2), T(3)); e.K.deshacer(e.K.buscarCambio('z')); a.equal(ver(e.K.aplicar(nuevo)), no, 'deshacer ' + accion); });
});
test('lo que resolviste en la notificación después de pedir los datos no se muestra', () => {
  const d = base(); a.equal(C.sinRevisados(d, [{ huella: 'h1', t: T(5) }], T(0)).movimientos.total, 1); a.equal(C.sinRevisados(d, [{ huella: 'h1', t: T(5) }], T(9)).movimientos.total, 2);
});

// ---------- saldos que se mueven solos ----------
test('saldos: manda la respuesta más nueva del cerebro, también al deshacer; sin respuesta no se inventan', () => {
  const K = C.crearLista(), d = { finanzas: { ok: true, gastos: 0, ingresos: 0, ultimos: [], categorias: [], grupos: [], cuentas: [{ nombre: 'Ocio', saldo: 100 }] }, movimientos: { pendientes: [] } };
  const ver = () => K.aplicar(d).finanzas, x = K.crear('mov_manual', { tipo: 'gasto', monto: 10, categoria: 'Ocio' }, null, 1); a.equal(ver().cuentas[0].saldo, 100);
  K.ok(x, { cambio: 'c1', saldo: { cuentas: { Ocio: 90 }, ultimo: { cambio: 'c1' } } }, 2); a.equal(ver().cuentas[0].saldo, 90); a.equal(ver().ultimoSaldo.cambio, 'c1');
  const y = K.crear('mov_manual', { tipo: 'gasto', monto: 20, categoria: 'Ocio' }, null, 3); K.ok(y, { cambio: 'c2', saldo: { cuentas: { Ocio: 70 }, ultimo: { cambio: 'c2' } } }, 4); a.equal(ver().cuentas[0].saldo, 70);
  K.deshacer(x); a.equal(ver().cuentas[0].saldo, 70); K.deshecho(x, { saldo: { cuentas: { Ocio: 80 }, ultimo: null } }, 5); a.equal(ver().cuentas[0].saldo, 80); a.equal(ver().ultimoSaldo, null);
  const z = K.crear('cuentas_saldo', { saldos: { Ocio: 500 } }, [], 6); a.equal(ver().cuentas[0].saldo, 500); K.ok(z, {}, 7); a.equal(ver().cuentas[0].saldo, 500);
});

// ---------- 4.0: elegir en qué trabajo, agregar un proyecto y fondos enviados ----------
const D = require('../js/datos.js');
test('activar una idea la pasa a los activos al tiro, y vuelve si falla', () => {
  const d = { proyectos: { ok: true, enCurso: [], pausa: [], terminados: [], ideas: [{ nombre: 'I', estado: 'Idea', paso: null }] } }, y = { nombre: 'I', estado: 'activo' }, K = C.crearLista(), x = K.crear('proyecto_estado', y, C.antesDe(d, 'proyecto_estado', y));
  const g = () => D.separarProyectos(K.aplicar(d).proyectos); a.deepEqual([g().activos.length, g().ideas.length], [1, 0]); K.falla(x, 'no'); a.deepEqual([g().activos.length, g().ideas.length], [0, 1]);
});
test('agregar un proyecto: se ve al tiro donde toca, no se repite cuando llega y se puede deshacer', () => {
  const vacio = () => ({ proyectos: { ok: true, enCurso: [], pausa: [], terminados: [], ideas: [] } }), K = C.crearLista(), x = K.crear('proyecto_nuevo', { nombre: 'N', estado: 'activo', paso: 'uno', fecha: '2027-01-05' }, null, 1);
  let g = D.separarProyectos(K.aplicar(vacio()).proyectos); a.equal(g.activos[0].paso.texto, 'uno'); a.ok(g.activos[0]._guardando);
  K.ok(x, { cambio: 'z' }, 2); const llego = vacio(); llego.proyectos.enCurso.push({ nombre: 'N', estado: 'Producción', paso: null }); a.equal(K.aplicar(llego).proyectos.enCurso.length, 1);
  K.llego(llego, 3, 4); K.deshacer(K.buscarCambio('z')); a.equal(K.aplicar(llego).proyectos.enCurso.length, 0);
  const e = C.crearLista(); e.crear('proyecto_nuevo', { nombre: 'N', estado: 'idea', paso: 'no va' }, null, 1); g = D.separarProyectos(e.aplicar(vacio()).proyectos); a.equal(g.ideas[0].paso, null);
});
test('ya lo envié: pasa a Enviados y vuelve a Voy al deshacer', () => {
  const f = { organismo: 'F', linea: 'L', elegido: true, fecha: 9e12 }, d = { proyectos: { ok: true, fondosTodos: [f], fondosFuera: [], fondosEnviados: [] } }, y = { organismo: 'F', linea: 'L', estado: 'enviado' }, K = C.crearLista(), x = K.crear('fondo_estado', y, C.antesDe(d, 'fondo_estado', y), 1);
  const p = () => K.aplicar(d).proyectos; a.deepEqual([p().fondosTodos.length, p().fondosEnviados.length], [0, 1]); K.ok(x, { cambio: 'z' }, 2); const nuevo = K.aplicar(d); K.llego(nuevo, 3, 4); K.deshacer(K.buscarCambio('z')); const v = K.aplicar(nuevo).proyectos; a.equal(v.fondosEnviados.length, 0); a.ok(v.fondosTodos[0].elegido);
});
