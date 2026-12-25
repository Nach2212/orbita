// Los gráficos se arman como texto: aquí se revisa que no inventen ni se rompan con datos raros.
const test = require('node:test'), a = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const leer = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
const w = { document: { addEventListener() {}, getElementById: () => null } }; w.window = w;
const ctx = vm.createContext(Object.assign(w, { Intl, Date, Math, console }));
['ui.js', 'datos.js', 'graficos.js'].forEach((f) => vm.runInContext(leer(f), ctx, { filename: f }));
const G = w.OrbitaGraficos, sano = (s) => a.ok(!/NaN|undefined|Infinity/.test(s), s);

test('gasto acumulado: suma por día, incluye lo que no tiene fecha y falta sin datos', () => {
  const f = { gastos: 100, dia: 10, diasMes: 31, grupos: [{ tope: 80 }], porDia: [{ dia: 2, gasto: 30 }, { dia: 5, gasto: 50 }] };
  const s = G.acumulado(f); sano(s); a.match(s, /Día 1: sin gastos, llevas \$20/); a.match(s, /Día 5: gastaste \$50, llevas \$100/);
  a.equal(G.acumulado({ ...f, porDia: undefined }), '');
});
test('medidor: si te pasas, el exceso va aparte; con tope cero no se rompe', () => {
  a.ok(!/exceso/.test(G.medidor({ nombre: 'x', usado: 5, tope: 10 }, 0.5))); a.match(G.medidor({ nombre: 'x', usado: 20, tope: 10 }, 0.5), /exceso/);
  sano(G.medidor({ nombre: 'x', usado: 0, tope: 0 }, 0.5)); sano(G.medidor({ nombre: 'x', usado: 9, tope: 0 }, 0.5));
});
test('etapas: salen del Estado; si no se reconoce, no se dibuja', () => {
  a.match(G.etapas('Postproducción'), /etapa 4 de 5/); a.match(G.etapas('Producción'), /etapa 3 de 5/); a.match(G.etapas('En Desarrollo'), /etapa 2 de 5/); a.equal(G.etapas('Quién sabe'), '');
});
test('día, plazos, semanas, mes y meses con datos vacíos o extraños', () => {
  const t = Date.now(), e = { titulo: '<b>Trote</b>', inicio: t - 36e5, fin: t + 90e6, todoElDia: false };
  sano(G.dia([], t)); const d = G.dia([e, e], t); sano(d); a.ok(!d.includes('<b>Trote'));
  a.equal(G.tiempo([], t), ''); sano(G.tiempo([{ dias: 0, texto: 'x' }, { dias: 400, texto: 'y' }], t));
  sano(G.semanas([{ desde: t, km: 0 }])); sano(G.mes([], t)); sano(G.meses([{ mes: 'dic', ingresos: 0, gastos: 0 }])); sano(G.ruta(50, 42)); a.equal(G.chispa([1], 0, 1), '');
});
test('plazos por mes: el más cercano abierto, los demás plegados y nada se pierde', () => {
  const t = Date.parse('2026-12-25T12:00:00-03:00'), en = (n) => ({ dias: n, fecha: t + n * 864e5, texto: '<b>x' + n, detalle: 'd' }), s = G.porMes([14, 15, 16, 17, 18, 19, 60, 70, 380].map(en), t);
  sano(s); a.ok(!s.includes('<b>x')); a.match(s, /Enero<span>6<\/span>/); a.match(s, /Más de enero <span>1</); a.equal((s.match(/<details/g) || []).length, 4); a.equal((s.match(/<li>/g) || []).length, 9);   // enero de otro año va aparte
  sano(G.porMes([en(3)], t)); a.ok(!/<details/.test(G.porMes([en(3)], t)));
});
test('por deporte y camino al sprint: sin datos o con mucho, no se rompen', () => {
  const t = Date.now(); [{}, { dias: [] }, { dias: [{ fecha: t, tipo: 'Ciclismo', grupo: 'cardio', km: 90, min: 1 }] }].forEach((p) => { sano(G.porDeporte(p, t)); sano(G.sprint(p)); }); a.match(G.sprint({}), /Todavía sin registro/);
});
