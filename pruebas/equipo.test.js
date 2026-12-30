// Mantención de equipo: la tarjeta de Ejercicio, el submenú y los cambios al tiro. Todo inventado.
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const C = require('../js/cambios.js');
const leer = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), AHORA = Date.now(), DIA = 864e5;
const cuidado = (id, nombre, lleva, cada, unidad = 'km') => ({ id, cuidado: nombre, lleva, cada, unidad, hecho: lleva == null ? null : AHORA - 9 * DIA, toca: lleva != null && lleva >= cada, como: 'Cómo <se> hace.' });
const equipo = (aceite = 32.48) => [{ equipo: 'Bici', deporte: 'bici', km: 232.9, cuidados: [cuidado('bici_aceite', 'Aceitar la cadena', aceite, 200), cuidado('bici_ruedas', 'Aire de las ruedas', 8, 7, 'días')] }, { equipo: 'Zapatillas', deporte: 'trote', km: 154.6, cuidados: [cuidado('zapatillas_cambio', 'Cambiarlas', null, 500)] }];

function app() {
  const pedidos = [], forms = [], dialogo = { innerHTML: '', showModal() { this.abierto = true; }, close() { this.abierto = false; } };
  const w = { console, Intl, Date, Math, JSON, location: { hash: '' }, addEventListener() {}, document: { addEventListener() {}, getElementById: () => dialogo }, OrbitaAcciones: { tocar: (...x) => pedidos.push(x) } };
  w.window = w; const ctx = vm.createContext(w); ['ui.js', 'datos.js', 'vistas/equipo.js'].forEach((f) => vm.runInContext(leer(f), ctx, { filename: f })); w.OrbitaUI.formulario = (f) => forms.push(f);
  // un botón de mentira con los data- que tenga
  const boton = (dataset) => ({ dataset, closest: (s) => (s === 'button' || Object.keys(dataset).some((k) => s === `[data-${k}]`) ? { dataset } : null) });
  return { M: w.OrbitaEquipo, dialogo, pedidos, forms, toca: (ds, xs) => w.OrbitaEquipo.tocar({ target: boton(ds) }, xs), elige: (ds) => dialogo.onclick({ target: boton(ds) }) };
}
const sano = (h) => a.ok(!/NaN|undefined|Infinity|null/.test(h), h);

test('la tarjeta muestra los km del aceite y, si algo toca, su botón', () => {
  const { M } = app(), h = M.tarjeta(equipo()); sano(h); a.match(h, /Mantención de equipo/); a.match(h, /32 de 200 km/); a.match(h, /width:16\.24%/); a.match(h, /Ya toca: aire de las ruedas/); a.ok(!/Ya toca: aceitar/.test(h));
  const t = M.tarjeta(equipo(203.4)); a.match(t, /203 de 200 km/); a.match(t, /medidor alta"><i style="width:100%/); a.match(t, /Ya toca: aceitar la cadena/); a.match(t, /Partir la cuenta/);
  a.equal(M.tarjeta(undefined), ''); a.equal(M.tarjeta(null), ''); a.equal(M.tarjeta([]), '');
});
test('el submenú abre lo que toca; Listo manda el cambio', () => {
  const x = app(), xs = equipo(203.4); a.ok(x.toca({ equipo: 'Bici' }, xs)); a.ok(x.dialogo.abierto); const h = x.dialogo.innerHTML; sano(h); a.equal((h.match(/<details open/g) || []).length, 2); a.match(h, /232 km en total/); a.match(h, /Cómo &lt;se&gt; hace/);
  x.elige({ listo: 'bici_aceite' }); a.equal(x.dialogo.abierto, false); a.deepEqual(JSON.parse(JSON.stringify(x.pedidos[0].slice(0, 2))), ['equipo_hecho', { id: 'bici_aceite' }]); a.equal(x.toca({}, xs), false);
});
test('las zapatillas parten con lo que él diga; ajustar sin tocar lo que lleva no pierde decimales', () => {
  const x = app(), xs = equipo(); x.toca({ ajustar: 'zapatillas_cambio' }, xs); const f = x.forms[0]; a.match(f.nota, /154 km de trote/); a.equal(f.campos[0].valor, '154'); a.ok(f.validar({ lleva: '', cada: '500' })); a.ok(f.validar({ lleva: '0', cada: '0' })); a.equal(f.validar({ lleva: '0', cada: '500' }), '');
  f.enviar({ lleva: '320', cada: '500' }); a.deepEqual({ ...x.pedidos[0][1] }, { id: 'zapatillas_cambio', cada: '500', lleva: '320' });
  x.toca({ ajustar: 'bici_aceite' }, xs); x.forms[1].enviar({ lleva: '32', cada: '150' }); a.deepEqual({ ...x.pedidos[1][1] }, { id: 'bici_aceite', cada: '150' });
});
const datos = (aceite) => ({ ok: true, deporte: { ok: true, equipo: equipo(aceite) } }), ver = (d, i = 0, j = 0) => d.deporte.equipo[i].cuidados[j];
const T = (n) => AHORA + n * 1000, empezar = (accion, y, d) => { const K = C.crearLista(), x = K.crear(accion, y, C.antesDe(d, accion, y), T(0)); return { K, x }; };
test('Listo se ve al tiro, no parpadea con datos viejos, si falla vuelve y se puede deshacer', () => {
  const d = datos(203.4), y = { id: 'bici_aceite' }, { K, x } = empezar('equipo_hecho', y, d); let c = ver(K.aplicar(d)); a.deepEqual([c.lleva, c.toca, c._guardando], [0, false, 'Guardando…']); a.equal(K.crear('equipo_hecho', y), null); a.equal(ver(d).lleva, 203.4);
  K.ok(x, { cambio: 'b1' }, T(3)); K.llego(d, T(4), T(5)); a.equal(ver(K.aplicar(d)).lleva, 0, 'datos viejos: sigue en cero');
  const n = datos(0); ver(n).hecho = T(2); K.llego(n, T(6), T(7)); ver(n).lleva = 12; a.equal(ver(K.aplicar(n)).lleva, 12, 'ya absorbido: manda el cerebro');
  K.deshacer(K.buscarCambio('b1')); c = ver(K.aplicar(n)); a.deepEqual([c.lleva, c.toca], [203.4, true]);
  const f = empezar('equipo_hecho', y, d); f.K.falla(f.x, 'Sin señal'); c = ver(f.K.aplicar(d)); a.deepEqual([c.lleva, c._error], [203.4, 'Sin señal']);
});
test('Ajustar parte la cuenta de las zapatillas y puede dejar un cuidado al día', () => {
  const d = datos(203.4), z = empezar('equipo_ajustar', { id: 'zapatillas_cambio', lleva: '320', cada: '600' }, d), c = ver(z.K.aplicar(d), 1); a.deepEqual([c.lleva, c.cada, c.toca], [320, 600, false]);
  const b = empezar('equipo_ajustar', { id: 'bici_aceite', cada: '300' }, d), e = ver(b.K.aplicar(d)); a.deepEqual([e.lleva, e.cada, e.toca], [203.4, 300, false]); b.K.ok(b.x, {}, T(1)); const n = datos(210); ver(n).cada = 300; ver(n).toca = false; b.K.llego(n, T(2), T(3)); a.equal(ver(b.K.aplicar(n)).lleva, 210);
});
test('un cerebro que aún no manda equipo no rompe nada', () => { const d = { ok: true, deporte: { ok: true } }, { K } = empezar('equipo_hecho', { id: 'x' }, d); a.ok(K.aplicar(d)); });
test('"Aún no puedo": saca el botón, dice cuándo lo recuerda y no toca los km', () => {
  const x = app(), xs = equipo(203.4), z = xs[1].cuidados[0]; Object.assign(z, { lleva: 512, toca: true, dias: 30, boton: 'Ya las cambié' }); a.match(x.M.tarjeta(xs), /Ya toca: cambiarlas/);
  x.toca({ equipo: 'Zapatillas' }, xs); a.match(x.dialogo.innerHTML, /Ya las cambié/); a.match(x.dialogo.innerHTML, /Aún no puedo/); x.elige({ aplazar: 'zapatillas_cambio' }); a.equal(x.pedidos[0][0], 'equipo_aplazar'); a.match(x.pedidos[0][2], /30 días/);
  const d = { ok: true, deporte: { ok: true, equipo: xs } }, { K } = empezar('equipo_aplazar', { id: 'zapatillas_cambio' }, d), c = ver(K.aplicar(d), 1); a.equal(c.lleva, 512); a.ok(c.toca && c.aplazado > AHORA + 29 * DIA); delete c._guardando; xs[1].cuidados[0] = c;
  const h = x.M.tarjeta(xs); sano(h); a.ok(!/Ya toca: cambiarlas/.test(h)); a.match(h, /Ya toca cambiarlas\. Te lo recuerdo el \d+\/\d+\./); x.toca({ equipo: 'Zapatillas' }, xs); a.ok(!/data-aplazar/.test(x.dialogo.innerHTML));
  c.aplazado = AHORA - 1; a.match(x.M.tarjeta(xs), /Ya toca: cambiarlas/);
});
