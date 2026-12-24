// Corre el cerebro completo contra un Google de mentira (google-falso.js). Nunca toca datos reales.
const { crear } = require('./google-falso.js');
const test = require('node:test'), a = require('node:assert');

const aviso = (x = {}) => ({ huella: 'mercado_pago|2026-12-22T09:30|4500|cafe', fecha: '2026-12-22T09:30:10-03:00', cuenta: 'mercado_pago', tipo: 'gasto', monto: 4500, comercio: 'Café Central', titulo: 'Pagaste', texto: 'Pagaste $4.500 en Café Central', ...x });
const flujo = (c, mes = 'Diciembre 2026') => c.tabla('fin', mes).v.slice(9).map((f) => f.slice(1, 6)).filter((f) => f[0]);

test('preparar exige respaldo, no toca lo que existe y se puede repetir', () => {
  const c = crear({ preparar: false });
  a.throws(() => c.correr('prepararPlanilla()'), /respaldarPlanillas/);
  c.correr('respaldarPlanillas(); prepararPlanilla()');
  a.equal(Object.values(c.libros).every((l) => l.copias === 1), true);
  const n = c.filas('Reglas').length; c.tabla('orbita', 'Reglas').v[1][2] = '2';
  c.correr('prepararPlanilla()');
  a.equal(c.filas('Reglas').length, n); a.equal(c.filas('Reglas')[0].valor, '2');
});
test('llaves: cada equipo solo hace lo suyo, y se pueden revocar', () => {
  const c = crear();
  a.equal(c.pedir('x'.repeat(64), 'resumen').error, 'sin_acceso'); a.equal(c.pedir('', 'resumen').error, 'sin_acceso');
  a.equal(c.pedir(c.pc, 'todo').error, 'no_permitido'); a.equal(c.pedir(c.pc, 'mov_confirmar', {}).error, 'no_permitido'); a.equal(c.pedir(c.cel, 'cobros_importar', {}).error, 'no_permitido');
  a.equal(c.pedir(c.pc, 'constructor').error, 'no_permitido'); a.equal(c.yo('constructor').error, 'accion_desconocida');
  a.ok(!JSON.stringify(c.props).includes(c.pc));
  c.correr('revocarLlavePC()'); a.equal(c.pedir(c.pc, 'resumen').error, 'sin_acceso'); a.equal(c.pedir(c.cel, 'resumen').ok, true);
});
test('aviso del banco: bandeja, sin duplicar, confirmar agrega una fila al final y aprende el comercio', () => {
  const c = crear();
  a.equal(c.pedir(c.cel, 'mov_nuevo', aviso()).estado, 'por_revisar'); a.equal(c.pedir(c.cel, 'mov_nuevo', aviso()).repetido, true);
  a.equal(flujo(c).length, 2, 'nada entra a Flujo sin confirmar');
  a.equal(c.yo('mov_confirmar', { huella: aviso().huella }).error, 'categoria');
  const r = c.yo('mov_confirmar', { huella: aviso().huella, categoria: 'Comida' }); a.equal(r.ok, true);
  const f = flujo(c); a.equal(f.length, 3); a.deepEqual(f[2].slice(1), ['Gasto', 'Comida', 'Café Central', 4500]); a.equal(f[2][0].getDate(), 22);
  a.equal(c.tabla('fin', 'Diciembre 2026').v[11][7], 'Ocio', 'la tabla de al lado sigue intacta');
  a.equal(c.yo('mov_confirmar', { huella: aviso().huella, categoria: 'Comida' }).error, 'ya_revisado');
  c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 'otra' })); a.equal(c.filas('Movimientos')[1].categoria, 'Comida');
});
test('deshacer un gasto vacía solo esa fila y lo devuelve a la bandeja; si cambió después, no lo toca', () => {
  const c = crear(); c.pedir(c.cel, 'mov_nuevo', aviso()); const id = c.yo('mov_confirmar', { huella: aviso().huella, categoria: 'Comida' }).cambio;
  c.tabla('fin', 'Diciembre 2026').v[11][5] = 9999; a.equal(c.yo('deshacer', { id }).error, 'cambio_despues'); a.equal(flujo(c).length, 3);
  c.tabla('fin', 'Diciembre 2026').v[11][5] = 4500; a.equal(c.yo('deshacer', { id }).ok, true); a.equal(flujo(c).length, 2); a.equal(c.filas('Movimientos')[0].estado, 'por_revisar');
  a.equal(c.yo('deshacer', { id }).error, 'ya_deshecho');
  const id2 = c.yo('mov_confirmar', { huella: aviso().huella, categoria: 'Comida' }).cambio; a.equal(flujo(c).length, 3); c.reloj.t += 25 * 3600e3; a.equal(c.yo('deshacer', { id: id2 }).error, 'vencido');
});
test('claves no entran, números largos se tapan, lo que no se entiende queda sin clasificar y nada es fórmula', () => {
  const c = crear();
  a.equal(c.pedir(c.cel, 'mov_nuevo', aviso({ texto: 'Tu clave dinámica es 482910' })).descartado, true); a.equal(c.pedir(c.cel, 'mov_nuevo', aviso({ texto: 'código 482 910' })).descartado, true); a.equal(c.filas('Movimientos').length, 0);
  c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 'h1', tipo: 'sin_clasificar', monto: null, texto: 'Novedad en tu tarjeta 4111 1111 1111 1111', comercio: '=IMPORTXML("x")' }));
  const f = c.filas('Movimientos')[0]; a.equal(f.estado, 'sin_clasificar'); a.ok(!/1111/.test(f.texto)); a.ok(!/^=/.test(f.comercio));
  a.equal(c.yo('mov_confirmar', { huella: 'h1', tipo: 'gasto', categoria: 'Ocio' }).error, 'monto'); a.equal(c.yo('mov_confirmar', { huella: 'h1', tipo: 'gasto', categoria: 'Ocio', monto: 1200 }).ok, true);
});
test('traspaso entre cuentas propias: se empareja, no suma como gasto y dice cuánto te debes', () => {
  const c = crear();
  c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 's', tipo: 'transferencia_enviada', monto: 30000, comercio: '' })); c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 'e', cuenta: 'bice', tipo: 'transferencia_recibida', monto: 30000, comercio: '', fecha: '2026-12-22T09:34:00-03:00' }));
  let m = c.yo('todo').movimientos; a.equal(m.total, 1); a.equal(m.pendientes[0].tipo, 'movimiento_interno'); a.equal(m.pendientes[0].cuenta_origen, 'mercado_pago');
  const antes = c.yo('todo').finanzas.gastos; const r = c.yo('mov_confirmar', { huella: 'e' }); a.equal(r.ok, true);
  const t = c.yo('todo'); a.equal(t.finanzas.gastos, antes); a.equal(t.movimientos.debes, 30000); a.equal(flujo(c)[2][3], 'Mercado Pago a BICE');
  c.yo('mov_manual', { tipo: 'movimiento_interno', monto: 10000, cuenta_origen: 'bice', cuenta_destino: 'mercado_pago' }); a.equal(c.yo('todo').movimientos.debes, 20000);
  a.equal(c.yo('deshacer', { id: r.cambio }).ok, true); a.equal(c.yo('todo').movimientos.total, 1);
});
test('si no era traspaso, la otra pata vuelve a la bandeja', () => {
  const c = crear(); c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 's' })); c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 'e', cuenta: 'bice', tipo: 'ingreso' }));
  const r = c.yo('mov_confirmar', { huella: 'e', tipo: 'ingreso', categoria: 'Otros' }); a.equal(r.ok, true); a.equal(c.filas('Movimientos')[0].estado, 'por_revisar');
  c.yo('deshacer', { id: r.cambio }); a.deepEqual(c.filas('Movimientos').map((f) => f.estado), ['emparejado', 'por_revisar']);
});
test('BICE va a Ocio por defecto y ntfy nunca lleva montos ni comercios', () => {
  const c = crear(); for (let i = 0; i < 3; i++) c.pedir(c.cel, 'mov_nuevo', aviso({ huella: 'b' + i, cuenta: 'bice' }));
  a.equal(c.filas('Movimientos')[0].categoria, 'Ocio'); a.equal(c.avisos().length, 0, 'los avisos del banco no pasan por ntfy');
});
test('mes sin pestaña: queda en la bandeja y no se crea nada', () => {
  const c = crear({ ahora: '2027-01-02T10:00:00-03:00' }); c.pedir(c.cel, 'mov_nuevo', aviso({ fecha: '2027-01-02T09:00:00-03:00' }));
  const r = c.yo('mov_confirmar', { huella: aviso().huella, categoria: 'Comida' }); a.equal(r.error, 'falta_mes'); a.match(r.detalle, /Enero 2027/);
  a.equal(c.filas('Movimientos')[0].estado, 'por_revisar'); a.equal(c.libros.fin.hojas.length, 3);
});
test('gasto a mano: mismo pedido dos veces entra una vez; si falla no queda en la bandeja', () => {
  const c = crear(), d = { tipo: 'gasto', monto: 3000, categoria: 'comida', descripcion: 'Pan', cuenta: 'mercado_pago' };
  a.deepEqual(c.yo('mov_manual', d, 'igual'), c.yo('mov_manual', d, 'igual')); a.equal(flujo(c).length, 3);
  a.equal(c.yo('mov_manual', { ...d, categoria: 'Nada' }).error, 'categoria'); a.equal(c.yo('todo').movimientos.total, 0); a.equal(c.yo('mov_manual', { ...d, monto: -5 }).error, 'monto');
});
test('proyectos: cambia solo Estado, respeta cómo lo escribes, no adivina entre iguales y se deshace', () => {
  const c = crear(), v = c.tabla('pro', 'Proyectos').v, antes = JSON.stringify(v);
  const r = c.pedir(c.pc, 'proyecto_estado', { nombre: 'epsilon', estado: 'pausa' }); a.equal(r.ok, true); a.equal(v[8][2], '⏸️ Pausa'); a.equal(c.tabla('pro', 'Proyectos').escrituras, 1);
  a.ok(c.yo('todo').proyectos.pausa.some((p) => p.nombre === 'Épsilon'), 'se ve al tiro en Órbita');
  a.equal(c.pedir(c.pc, 'proyecto_estado', { nombre: 'Doble', estado: 'terminado' }).error, 'repetido'); a.equal(c.pedir(c.pc, 'proyecto_estado', { nombre: 'Zeta', estado: 'terminado' }).error, 'no_encontrado');
  c.pedir(c.pc, 'deshacer', { id: r.cambio }); a.equal(JSON.stringify(v), antes);
});
test('columna renombrada: no escribe, lo dice y queda en Salud', () => {
  const c = crear(); c.tabla('pro', 'Proyectos').v[3][2] = 'Situación';
  const r = c.pedir(c.pc, 'proyecto_estado', { nombre: 'Alfa', estado: 'pausa' }); a.equal(r.error, 'falta_columna'); a.match(r.detalle, /Estado/); a.equal(c.tabla('pro', 'Proyectos').escrituras, 0);
  a.equal(c.filas('Salud').find((s) => s.fuente === 'planillas').estado, 'error'); a.equal(c.yo('todo').ok, true, 'Órbita sigue abriendo');
});
test('dos escrituras a la vez no se pisan', () => { const c = crear(); c.candado.tomado = true; a.equal(c.pedir(c.pc, 'cobro_nuevo', { quien: 'Ana', monto: 5 }).error, 'ocupado'); a.equal(c.filas('Cobros').length, 0); });
test('cobros: importar una vez, agregar, pagar, anular y deshacer sin borrar filas', () => {
  const c = crear(), viejos = { cobros: [{ id: 'sal_1', fecha: '2026-11-01', descripcion: 'Taller', monto: 50000, pagada: false }, { id: 'sal_2', fecha: '2026-10-01', descripcion: 'Video', monto: 1000, pagada: true }] };
  a.equal(c.pedir(c.pc, 'cobros_importar', viejos).importados, 2); a.equal(c.pedir(c.pc, 'cobros_importar', viejos).importados, 0);
  const n = c.yo('cobro_nuevo', { quien: 'Ana', descripcion: 'Mapping', monto: 20000, fecha_esperada: '2027-01-10' }); let r = c.pedir(c.pc, 'resumen').cobros; a.equal(r.total, 70000); a.equal(r.pendientes[0].fecha, new Date(2026, 10, 1).getTime());
  const p = c.pedir(c.pc, 'cobro_pagado', { id: 'sal_1' }); a.equal(c.pedir(c.pc, 'cobro_pagado', { id: 'sal_1' }).error, 'no_pendiente'); a.equal(c.yo('todo').cobros.total, 20000);
  c.pedir(c.pc, 'deshacer', { id: p.cambio }); a.equal(c.yo('todo').cobros.total, 70000);
  const m = c.pedir(c.pc, 'cobro_monto', { id: n.id, monto: 25000 }); a.equal(c.yo('todo').cobros.total, 75000); c.yo('deshacer', { id: m.cambio }); a.equal(c.yo('todo').cobros.total, 70000);
  c.yo('deshacer', { id: n.cambio }); a.equal(c.yo('todo').cobros.total, 50000); a.equal(c.filas('Cobros').length, 3);
});
test('entrenos: llegan solos, caminatas aparte, y pasan al formulario solo con esfuerzo y dolor', () => {
  const c = crear(), e = { huella: 'e1', inicio: '2026-12-22T08:00:00-03:00', tipo: 'Running', min: 33, km: 6.53 };
  a.equal(c.pedir(c.cel, 'entreno_nuevo', e).estado, 'por_completar'); a.equal(c.pedir(c.cel, 'entreno_nuevo', e).repetido, true); a.equal(c.pedir(c.cel, 'entreno_nuevo', { ...e, huella: 'e2', inicio: '2026-12-22T07:00:00-03:00', tipo: 'Caminata' }).estado, 'ignorado');
  a.equal(c.pedir(c.cel, 'entreno_nuevo', { ...e, huella: 'e1b', min: 34 }).repetido, true); a.equal(c.filas('Entrenos')[0].min, 34);
  let d = c.yo('todo').deporte; a.equal(d.ultimos[0].falta, true); a.equal(d.semanas[0].km, 6.5); a.equal(d.ultimos.length, 4);
  a.equal(c.pedir(c.cel, 'entreno_completar', { huella: 'e1', dolor: 0 }).error, 'rpe'); a.equal(c.pedir(c.cel, 'entreno_completar', { huella: 'e1', rpe: 11, dolor: 0 }).error, 'rpe');
  a.equal(c.pedir(c.cel, 'entreno_completar', { huella: 'e1', rpe: 4, dolor: 0, notas: 'bien' }).ok, true);
  const f = c.envios.filter((x) => /formulario/.test(x.url)); a.equal(f.length, 1); a.equal(f[0].o.payload['e.2'], 'Running Z2 / Trote Progresivo'); a.equal(f[0].o.payload['e.4'], '6.53'); a.equal(f[0].o.payload['e.5'], '0');
  a.equal(c.pedir(c.pc, 'entreno_completar', { huella: 'e1', rpe: 4, dolor: 0 }).error, 'ya_registrado');
});
test('entreno de otro día va a Registro con su fecha; si ya estaba anotado no se repite', () => {
  const c = crear(), v = c.tabla('reg', 'Registro').v;
  c.pedir(c.cel, 'entreno_nuevo', { huella: 'a', inicio: '2026-12-21T21:00:00-03:00', tipo: 'Fuerza', min: 40, km: 0 }); c.pedir(c.cel, 'entreno_nuevo', { huella: 'b', inicio: '2026-12-18T11:28:00-03:00', tipo: 'Running', min: 74, km: 13.65 });
  a.equal(c.yo('todo').deporte.ultimos.length, 4, 'el trote del 18 no se cuenta dos veces');
  a.equal(c.yo('entreno_completar', { huella: 'a', rpe: 7, dolor: 1 }).ok, true); a.equal(v[4][0].getDate(), 21); a.equal(v[4][9], 'OK', 'la fórmula de alerta no se toca'); a.equal(v[5][0], '');
  a.equal(c.yo('entreno_completar', { huella: 'b', rpe: 5, dolor: 0 }).yaEstaba, true); a.equal(v[5][0], ''); a.equal(c.envios.filter((x) => /formulario/.test(x.url)).length, 0);
});
test('formulario que rechaza o se corta: no se repite a ciegas', () => {
  const c = crear(); c.pedir(c.cel, 'entreno_nuevo', { huella: 'e', inicio: '2026-12-22T08:00:00-03:00', tipo: 'Otro (0)', min: 30, km: 0 });
  a.equal(c.yo('entreno_completar', { huella: 'e', rpe: 4, dolor: 0 }).error, 'tipo'); c.g.formulario = 400; a.equal(c.yo('entreno_completar', { huella: 'e', rpe: 4, dolor: 0, grupo: 'fuerza' }).error, 'formulario');
  c.g.formulario = 'corte'; a.equal(c.yo('entreno_completar', { huella: 'e', rpe: 4, dolor: 0, grupo: 'fuerza' }).error, 'a_medias'); c.g.formulario = 0; a.equal(c.yo('entreno_completar', { huella: 'e', rpe: 4, dolor: 0, grupo: 'fuerza' }).error, 'a_medias');
});
test('distancias que Sheets muestra como fecha se leen bien y se pueden reparar', () => {
  const c = crear(), km = () => c.yo('todo').deporte.ultimos.map((x) => x.km); a.deepEqual(km(), [13.65, 6.09, 12.04]);
  c.correr('repararDistancias()'); a.deepEqual([c.tabla('reg', 'Registro').v[1][3], c.tabla('reg', 'Registro').v[2][3]], [12.04, 6.09]); c.correr('olvidar_()'); a.deepEqual(km(), [13.65, 6.09, 12.04]);
});
test('una hora que llega en UTC se guarda en hora de Chile', () => {
  const c = crear(); c.pedir(c.cel, 'entreno_nuevo', { huella: 'u', inicio: '2026-12-22T01:30:00Z', tipo: 'Running', min: 30, km: 5 }); a.equal(c.filas('Entrenos')[0].inicio, '2026-12-21 22:30');
});
const EV = [['Trote 5K', '2026-12-22T21:00:00-03:00', '2026-12-22T22:00:00-03:00'], ['Reunión', '2026-12-22T15:00:00-03:00', '2026-12-22T16:00:00-03:00']];
test('plan B a las 6:50 y aviso a las 7:05, una sola vez', () => {
  const c = crear({ ahora: '2026-12-22T06:40:00-03:00', eventos: EV }), ronda = (min) => { c.reloj.t += min * 60e3; c.correr('rondas_()'); };
  ronda(0); a.equal(c.filas('Prioridades').length, 0); ronda(12); const p = c.yo('todo').prioridades; a.equal(p.estado, 'plan_b'); a.deepEqual(p.lista.map((x) => x.texto), ['Trote 5K', 'Postular a Fondo X', 'Reunión']);
  ronda(10); a.equal(c.avisos().length, 0); ronda(10); ronda(10); a.equal(c.avisos().filter((x) => /IA/.test(x.title)).length, 1); a.equal(c.filas('Prioridades').length, 1);
});
test('si una IA ya escribió o está escribiendo, el cerebro no la pisa', () => {
  const c = crear({ ahora: '2026-12-22T06:52:00-03:00', eventos: EV }); c.correr("agregar_(tabla_('orbita','Prioridades'), {fecha:'2026-12-22', en_proceso_por:'Claude', en_proceso_desde:'2026-12-22 06:51'}); rondas_()"); a.equal(c.filas('Prioridades')[0].estado, '');
  c.correr("var t = tabla_('orbita','Prioridades'); escribir_(t, 2, 'prioridad_1', 'Enviar X'); escribir_(t, 2, 'estado', 'generado'); escribir_(t, 2, 'en_proceso_por', '')"); c.reloj.t += 15 * 60e3; c.correr('rondas_()'); a.equal(c.filas('Prioridades')[0].prioridad_1, 'Enviar X'); a.equal(c.avisos().length, 0);
});
test('salud: colores, celular sin permiso y una alerta al día sin detalles', () => {
  const c = crear(); c.pedir(c.cel, 'latido', { lee_avisos: false }); c.correr('rondas_()'); const color = (f) => c.yo('todo').salud.find((s) => s.fuente === f).color;
  a.equal(color('calendario'), 'verde'); a.equal(color('avisos del banco'), 'rojo'); a.equal(color('celular'), 'verde'); c.reloj.t += 5 * 3600e3; c.correr('olvidar_()'); a.equal(color('celular'), 'amarillo');
  c.correr('revisarFuentes_(); revisarFuentes_()'); a.equal(c.avisos().filter((x) => /atención/.test(x.title)).length, 1);
});
test('el PC no recibe finanzas ni textos del banco, solo cuántos hay', () => {
  const c = crear(); c.pedir(c.cel, 'mov_nuevo', aviso()); const s = c.pedir(c.pc, 'resumen'); a.equal(s.porRevisar, 1); a.ok(!s.finanzas && !s.movimientos && !/Café|4500/.test(JSON.stringify(s)));
});
test('la app del celular ve y confirma todo; el PC no', () => {
  const c = crear(); c.pedir(c.cel, 'mov_nuevo', aviso());
  const r = c.pedir(c.cel, 'todo'); a.equal(r.ok, true); a.equal(r.finanzas.ok, true); a.equal(c.pedir(c.pc, 'todo').error, 'no_permitido'); a.equal(c.pedir(c.pc, 'orden').error, 'no_permitido');
  const m = r.movimientos.pendientes ? r.movimientos.pendientes[0] : r.movimientos.lista[0];
  a.equal(c.pedir(c.cel, 'mov_confirmar', { huella: m.huella, categoria: 'Comida' }).ok, true);
});
test('resumen: aire de la pieza y plazos ordenados', () => {
  const c = crear(); c.correr("aparatos_ = () => [{ id: 'k', nombre: 'K-PLER', lugar: 'Pieza', canal: '1', lectura: 'x', mide: ['co2'], acciones: [] }]; ultimaLectura_ = () => ({ t: Date.now(), co2: 1300, temp: 25.5, hum: 40 })");
  const s = c.pedir(c.pc, 'resumen'); a.equal(s.aire[0].co2, 1300); a.ok(!/lectura|canal/.test(JSON.stringify(s.aire)));
  a.ok(s.plazos.length); a.deepEqual(s.plazos.map((x) => x.fecha), s.plazos.map((x) => x.fecha).sort((x, y) => x - y));
});
test('aviso antes de dormir: solo de 22 a 24 h, con aire cargado y una vez', () => {
  const c = crear({ ahora: '2026-12-22T21:30:00-03:00' }), k = "{ id: 'k', nombre: 'K-PLER', lugar: 'Pieza' }", ver = (v) => { c.correr("feed24h_ = () => ({ crudo: [1,2,3,4,5,6].map(i => ({ t: Date.now() - i * 60000, co2: " + v + ' })) }); alertaAire_(' + k + ')'); return c.avisos().filter((x) => /dormir/.test(x.title)).length; };
  a.equal(ver(950), 0); c.reloj.t += 3600e3; a.equal(ver(700), 0); a.equal(ver(950), 1); a.equal(ver(980), 1);
});
test('sin preparar la planilla, el cerebro nuevo sigue sirviendo lo de siempre', () => {
  const c = crear({ preparar: false }); c.correr("verificar_ = () => 'yo'; aparatos_ = () => []; clima_ = () => null"); c.g.__e = { postData: { contents: '{"token":"x","accion":"todo"}' } };
  const r = JSON.parse(c.correr('doPost(__e)')); a.equal(r.ok, true); a.equal(r.finanzas.ok, true); a.match(r.cobros.falta, /Cobros/); c.correr('rondas_()');
});
