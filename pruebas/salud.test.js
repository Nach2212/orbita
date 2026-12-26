// Pestaña Salud: qué se muestra con datos, sin datos y sin permiso, y que la ficha médica nunca salga del celular. Todo inventado.
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const D = require('../js/datos.js');
const leer = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
const T = (s) => Date.parse(s + '-03:00');
const DIAS = ['20', '21', '22', '23', '24', '25', '26'].map((d) => '2026-12-' + d);

function app(N, hash = '#ejercicio/salud') {
  const eventos = {}, dialogo = { innerHTML: '' };
  const w = { console, Intl, Date, Math, JSON, location: { hash }, addEventListener: (t, f) => { eventos[t] = f; }, document: { addEventListener() {}, hidden: false, getElementById: () => dialogo }, OrbitaNativo: N };
  w.window = w; const ctx = vm.createContext(w);
  ['ui.js', 'datos.js', 'graficos.js', 'vistas/salud.js'].forEach((f) => vm.runInContext(leer(f), ctx, { filename: f }));
  const v = { innerHTML: '', querySelector: () => null };
  return { w, v, eventos, dialogo, S: w.OrbitaSalud };
}
const nativo = (datos, extra = {}) => { const N = { lecturas: 0, guardado: null, leerSalud() { N.lecturas++; }, ficha: () => N.guardado || '{}', guardarFicha(t) { N.guardado = t; return true; }, permisosSalud() { N.pidio = true; }, pedir() { throw new Error('la pestaña Salud no debe hablar con el cerebro'); }, ...extra }; N.datos = datos; return N; };
const ver = (datos, extra) => { const N = nativo(datos, extra), x = app(N); x.S.pintar(x.v, ''); a.equal(N.lecturas, 1); x.w.__orbitaSalud(JSON.stringify(datos)); a.ok(!/NaN|undefined|Infinity|null/.test(x.v.innerHTML), x.v.innerHTML); return { ...x, N, html: x.v.innerHTML }; };
const COMPLETO = { hoy: '2026-12-26', falta: [],
  sueno: { fecha: '2026-12-26', min: 450, partes: [{ inicio: T('2026-12-26T00:50:00'), fin: T('2026-12-26T05:20:00'), min: 270 }, { inicio: T('2026-12-26T05:40:00'), fin: T('2026-12-26T08:40:00'), min: 180 }] },
  pulso: { fuente: 'noche', dias: [54, 53, 56, 54, 53, 55, 54].map((lpm, i) => ({ fecha: DIAS[i], lpm })) },
  pasos: [6200, 9000, 4400, 11200, null, 5600, 8240].map((pasos, i) => ({ fecha: DIAS[i], pasos })) };

test('con todo: sueño en dos partes, pulso con su normal, pasos y la ficha, en ese orden', () => {
  const { html } = ver(COMPLETO);
  a.match(html, /7 h 30 min/); a.match(html, /En 2 partes: 4 h 30 min y 3 h/); a.match(html, /54<i>lpm/); a.match(html, /Lo normal en ti: 53 a 56/); a.match(html, /8\.240/); a.match(html, /24\/12: sin dato/);
  a.match(html, /promedio de tu pulso mientras dormías/);
  const orden = ['Sueño', 'Pulso en reposo', 'Pasos', 'Ficha médica'].map((t) => html.indexOf('<h2>' + t)); a.deepEqual(orden, orden.slice().sort((x, y) => x - y)); a.ok(orden[0] > 0);
  a.ok(!/Dolor|Carga de la semana/i.test(html));
});
test('si Samsung algún día comparte el pulso en reposo, no se dice que es calculado', () => a.ok(!/promedio de tu pulso/.test(ver({ ...COMPLETO, pulso: { ...COMPLETO.pulso, fuente: 'reposo' } }).html)));
test('sin datos: lo dice, no inventa un número', () => {
  const { html } = ver({ hoy: '2026-12-26', falta: [] });
  a.equal((html.match(/Sin datos todavía\./g) || []).length, 3); a.ok(!/class="valor"/.test(html)); a.match(html, /Ficha médica/);
});
test('sin permiso: cada parte ofrece darlo y las demás siguen', () => {
  const x = ver({ ...COMPLETO, pulso: undefined, pasos: undefined, falta: ['pulso', 'pasos'] });
  a.equal((x.html.match(/data-permisos/g) || []).length, 2); a.match(x.html, /7 h 30 min/);
  x.v.onclick({ target: { closest: (s) => s === '[data-permisos]' } }); a.ok(x.N.pidio);
  x.eventos['orbita-salud'](); a.equal(x.N.lecturas, 2);   // recién dados, se lee al tiro
});
test('una noche o un pulso que no son de hoy dicen de cuándo son', () => {
  const { html } = ver({ ...COMPLETO, sueno: { ...COMPLETO.sueno, fecha: '2026-12-25' }, pulso: { fuente: 'noche', dias: COMPLETO.pulso.dias.slice(0, 3) } });
  a.match(html, /Noche del 25\/12\. La de hoy todavía no llega/); a.match(html, /Del 22\/12\. El de hoy todavía no llega/); a.match(html, /Con 6 noches te digo/);
});
test('un error o algo que no se entiende no deja la pestaña en blanco', () => {
  a.match(ver({ error: 'Health Connect no está disponible.' }).html, /no está disponible/); a.match(ver({ ...COMPLETO, pasos: undefined, pasos_error: 'No pude leerlo.' }).html, /No pude leerlo/);
  const x = app(nativo()); x.S.pintar(x.v, ''); a.match(x.v.innerHTML, /Leyendo del reloj/); x.w.__orbitaSalud('basura'); a.match(x.v.innerHTML, /No pude leer Health Connect/);
});
test('ficha: vacía dice Sin llenar, muestra lo guardado sin interpretar HTML y avisa si no se pudo leer', () => {
  a.equal((ver(COMPLETO).html.match(/Sin llenar/g) || []).length, 6);
  const h = ver(COMPLETO, { ficha: () => JSON.stringify({ sangre: 'Sin confirmar', alergias: '<b>polen</b>', prevision: 'Particular' }) }).html;
  a.match(h, /Sin confirmar/); a.match(h, /Particular/); a.match(h, /&lt;b&gt;polen/); a.equal((h.match(/Sin llenar/g) || []).length, 3);
  a.match(ver(COMPLETO, { ficha: () => '' }).html, /No pude leer la ficha/);
});
test('la ficha no toca el cerebro, la memoria de la app ni la consola', () => {
  const s = leer('vistas/salud.js'); a.ok(!/OrbitaAPI|OrbitaCambios|OrbitaAcciones|localStorage|sessionStorage|console\.|fetch\(|\.pedir\(/.test(s));
  ['api.js', 'cambios.js', 'acciones.js', 'app.js'].forEach((f) => a.ok(!/guardarFicha|\.ficha\(|leerSalud|__orbitaSalud/.test(leer(f)), f));
});
test('en la web, sin celular, no aparece la pestaña', () => { const x = app(null); a.equal(x.S.hay, false); a.equal(x.S.pestanas(), ''); a.equal(x.S.abierta(), false); });

test('reglas: horas, miles, rango normal y días con huecos', () => {
  a.deepEqual([45, 60, 270, 0].map(D.horasMin), ['45 min', '1 h', '4 h 30 min', '0 min']); a.deepEqual([999, 8240, 1234567].map(D.miles), ['999', '8.240', '1.234.567']); a.equal(D.enLista(['a', 'b', 'c']), 'a, b y c');
  const d = (...xs) => xs.map((lpm) => ({ lpm })); a.equal(D.rangoNormal(d(50, 51, 52, 53, 54)), null); a.deepEqual(D.rangoNormal(d(50, 51, 52, 53, 54, 90)), [50, 54]);
  a.deepEqual(D.rangoNormal(d(30, 50, 51, 52, 53, 54, 55, 56, 57, 99, 60)), [50, 57]);
  a.deepEqual(D.ultimosDias([{ fecha: '2026-12-31', lpm: 50 }], '2027-01-01', 3), [{ fecha: '2026-12-30', lpm: null }, { fecha: '2026-12-31', lpm: 50 }, { fecha: '2027-01-01', lpm: null }]);
});
