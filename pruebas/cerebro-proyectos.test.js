// Corre la propuesta junto al Code.gs del repo con una planilla falsa (nunca toca Google).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function cerebro(filas) {
  const guardado = {};
  const hoja = (v) => ({ getDataRange: () => ({ getValues: () => v }) });
  const ctx = vm.createContext({ console, Date, CONFIG: { PROYECTOS_ID: 'x' },
    CacheService: { getScriptCache: () => ({ get: (k) => guardado[k] || null, put: (k, v) => { guardado[k] = v; } }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: (n) => (n === 'Proyectos' ? hoja(filas) : null) }) } });
  for (const f of ['Code.gs', 'propuestas/proyectos.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../cerebro', f), 'utf8'), ctx);
  return JSON.parse(vm.runInContext('JSON.stringify(proyectos_())', ctx));
}
const CAB = ['', 'Bloque / Rol', 'Estado', 'Nombre del Proyecto', 'Disciplina / Contexto', '🎯 Hito de Enero', '⚡ Siguiente Paso (1 Acción)', '📅 Fecha Paso'];
const fila = (estado, nombre, paso = '', fecha = '') => ['', '', estado, nombre, 'VR', 'Demo', paso, fecha];

test('separa por Estado y lee los encabezados reales de la planilla', () => {
  const p = cerebro([[], [], [], CAB, fila('Producción', 'A', 'Grabar', '2099-01-05'), fila('Terminado', 'B', 'x'), fila('⏸️ Pausa', 'C'), fila('Idea', 'D'), fila('Postproducción', 'E')]);
  assert.deepEqual(p.enCurso.map((x) => x.nombre), ['A', 'E']);
  assert.deepEqual([p.terminados[0].nombre, p.pausa[0].nombre, p.ideas[0].nombre], ['B', 'C', 'D']);
  assert.equal(p.enCurso[0].paso.texto, 'Grabar');
  assert.ok(p.enCurso[0].paso.fecha > 0);
  assert.equal(p.enCurso[0].disciplina, 'VR');
  assert.equal(p.enCurso[0].hito, 'Demo');
});
test('si dos columnas calzan, no adivina', () => {
  const p = cerebro([CAB.concat('Siguiente Paso viejo'), fila('Producción', 'A', 'Grabar').concat('otro')]);
  assert.equal(p.enCurso[0].paso, null);
});
