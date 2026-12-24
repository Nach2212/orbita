// Un Google de mentira, en memoria, para correr el cerebro completo sin tocar nada real.
// Imita lo que importa: conversión automática de fechas, formato texto, fórmulas, tamaño de la hoja y candado.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
process.env.TZ = 'America/Santiago';

function hoja(nombre, datos, alto = 60) {
  const v = (datos || []).map((f) => f.slice()), formato = {}, h = { nombre, v, escrituras: 0, alto };
  const poner = (r, c, x) => {
    if (r > h.alto) throw new Error('fila fuera de la hoja');
    if (typeof x === 'string' && /^=/.test(x)) throw new Error('se escribió una fórmula: ' + x);
    while (v.length < r) v.push([]);
    while (v[r - 1].length < c) v[r - 1].push('');
    if (typeof x === 'string' && formato[c] !== '@') {
      const m = x.match(/^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d))?$/);
      if (m) x = new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); else if (/^\d+$/.test(x)) x = Number(x);
    }
    v[r - 1][c - 1] = x; h.escrituras++;
  };
  return Object.assign(h, {
    getName: () => nombre, getMaxRows: () => h.alto, insertRowsAfter: (n, k) => { h.alto += k; }, setFrozenRows() {}, getLastRow: () => v.length,
    getDataRange: () => ({ getValues: () => { const n = Math.max(1, ...v.map((f) => f.length)); return (v.length ? v : [[]]).map((f) => Array.from({ length: n }, (_, i) => (f[i] === undefined ? '' : f[i]))); } }),
    getRange: (r, c, nr = 1, nc = 1) => { const rg = {
      setValue: (x) => { poner(r, c, x); return rg; }, setValues: (m) => { m.forEach((f, i) => f.forEach((x, j) => poner(r + i, c + j, x))); return rg; },
      clearContent: () => { v[r - 1][c - 1] = ''; return rg; }, setNumberFormat: (f) => { for (let i = 0; i < nc; i++) formato[c + i] = f; return rg; }, setFontWeight: () => rg }; return rg; },
  });
}
function libro(nombre, hojas) {
  const l = { hojas, getName: () => nombre, getUrl: () => 'falso', getSheets: () => l.hojas, getSheetByName: (n) => l.hojas.find((h) => h.nombre === n) || null,
    insertSheet: (n) => { const h = hoja(n, []); l.hojas.push(h); return h; }, copias: 0, copy: (n) => { l.copias++; return libro(n, []); } };
  return l;
}

const MES = [[], [], ['', 'Total Ingresos', 'Total Gastos'], [], [], [], [], [], ['', 'Fecha', 'Tipo', 'Categoría', 'Descripción', 'Monto', '', 'Categoría', 'Total'],
  ['', new Date(2026, 11, 3), 'Gasto', 'Supermercado', 'Fruta', 2000, '', 'Salud', 0], ['', new Date(2026, 11, 9), 'Ingreso', 'Otros', 'Pago', 100000, '', 'Comida', 0], ['', '', '', '', '', '', '', 'Ocio', 0], ['', '', '', '', '', '', '', 'Otros', 0]];
const PROY = [[], [], [], ['', 'Bloque / Rol', 'Estado', 'Nombre del Proyecto', 'Disciplina / Contexto', '🎯 Hito de Enero', '⚡ Siguiente Paso (1 Acción)', '📅 Fecha Paso'],
  ['', '', 'Producción', 'Alfa', 'VR', 'Demo', 'Grabar', '2026-12-28'], ['', '', 'Terminado', 'Beta', 'VR', '', 'x', ''], ['', '', '⏸️ Pausa', 'Gama', 'VR', '', '', ''],
  ['', '', 'Idea', 'Delta', 'VR', '', '', ''], ['', '', 'Postproducción', 'Épsilon', 'VR', '', '', ''], ['', '', 'Producción', 'Doble', 'VR', '', '', ''], ['', '', 'Producción', 'doble', 'VR', '', '', '']];
const FONDOS = [[], [], [], ['', 'Estado', 'Organismo', 'Línea/Modalidad', 'Enlace', 'Fecha Límite', 'Proyecto Asignado', 'Estado de Documentación'], ['', 'Abierto', 'Fondo X', 'L1', 'https://example.com', '2026-12-26', 'Épsilon', 'Pendiente']];
const REGISTRO = [['Fecha', 'Guardia', 'Tipo Entrenamiento', 'Distancia (km)', 'RPE (1-10)', 'Dolor (0-10)', 'Zona Dolor', 'Prep Handstand (Min)', 'Notas', 'Alerta Recuperación'],
  [new Date(2026, 7, 27), false, 'Running', new Date(1900, 0, 11, 0, 57, 36), 5, 3, 'Espalda', 0, '', 'OK'], [new Date(2026, 10, 11), false, 'Running', new Date(2026, 8, 6), 4, 0, 'Ninguno', 0, '', 'OK'],
  [new Date(2026, 11, 18), false, 'Running', 13.65, 5, 0, 'Ninguno', 0, '', 'OK'], ['', '', '', '', '', '', '', '', '', 'OK'], ['', '', '', '', '', '', '', '', '', 'OK']];

function crear(opciones = {}) {
  const props = { PLANILLA_ID: 'orbita' }, cache = {}, envios = [], reloj = { t: Date.parse(opciones.ahora || '2026-12-22T10:00:00-03:00') };
  const copia = (m) => m.map((f) => f.slice());
  const libros = { orbita: libro('Órbita · datos', []), fin: libro('Flujo', [hoja('Dashboard', [[]]), hoja('Diciembre 2026', copia(MES)), hoja('Presupuesto', [['Categoría', 'Grupo'], ['Supermercado', 'Básico'], ['Comida', 'Básico'], ['Ocio', 'Ocio'], ['Otros', 'Ocio']])]),
    pro: libro('Manejo', [hoja('Proyectos', copia(PROY)), hoja('Fondos', copia(FONDOS))]), reg: libro('Registro fisico', [hoja('Registro', copia(REGISTRO))]) };
  class Fecha extends Date { constructor(...a) { if (a.length) super(...a); else super(reloj.t); } static now() { return reloj.t; } static [Symbol.hasInstance](x) { return Object.prototype.toString.call(x) === '[object Date]'; } }
  const candado = { tomado: false };
  const g = { console: { log: (...a) => g.registro.push(a.join(' ')), error() {} }, registro: [], Date: Fecha,
    CONFIG: { DUENO: 'yo', CLIENT_ID: 'c', FINANZAS_ID: 'fin', PROYECTOS_ID: 'pro', REGISTRO_ID: 'reg', NTFY_TEMA: 'tema', APP_URL: 'x',
      FORM_ENTRENO: { url: 'https://formulario.falso', campos: { comoSalio: 'e.1', tipo: 'e.2', guardia: 'e.3', km: 'e.4', handstand: 'e.5', rpe: 'e.6', dolor: 'e.7', zona: 'e.8', notas: 'e.9' } } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; }, removeAll: (ks) => ks.forEach((k) => delete cache[k]) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => { if (candado.tomado) return false; candado.tomado = true; return true; }, releaseLock: () => { candado.tomado = false; } }) },
    SpreadsheetApp: { openById: (id) => { if (!libros[id]) throw new Error('no existe ' + id); return libros[id]; }, flush() {} },
    CalendarApp: { getAllCalendars: () => [{ isSelected: () => true, isHidden: () => false, getName: () => 'c', getEvents: () => (opciones.eventos || []).map((e) => ({ getTitle: () => e[0], getStartTime: () => new Date(e[1]), getEndTime: () => new Date(e[2]), isAllDayEvent: () => false })) }] },
    UrlFetchApp: { fetch: (url, o) => { envios.push({ url, o }); if (g.formulario === 'corte' && /formulario/.test(url)) throw new Error('timeout'); return { getResponseCode: () => (/formulario/.test(url) && g.formulario ? g.formulario : /tokeninfo/.test(url) ? 400 : 200), getContentText: () => '{}' }; } },
    ContentService: { MimeType: {}, createTextOutput: (s) => ({ setMimeType: () => s }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, computeDigest: (a, s) => crypto.createHash('sha256').update(s).digest(), base64EncodeWebSafe: (b) => Buffer.from(b).toString('base64url'),
      formatDate: (d, tz, f) => { const p = (n) => String(n).padStart(2, '0'); return f.replace(/yyyy|MM|dd|HH|mm|[MdH]/g, (x) => ({ yyyy: d.getFullYear(), MM: p(d.getMonth() + 1), dd: p(d.getDate()), HH: p(d.getHours()), mm: p(d.getMinutes()), M: d.getMonth() + 1, d: d.getDate(), H: d.getHours() }[x])); } } };
  const ctx = vm.createContext(g), dir = path.join(__dirname, '../cerebro');
  // en orden alfabético, como los carga Apps Script; Config y Code al final para que ningún archivo dependa del orden
  ['Acciones.gs', 'Base.gs', 'Dia.gs', 'Preparar.gs', 'Proyectos.gs', 'Code.gs'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
  const correr = (js) => vm.runInContext(js, ctx);
  let n = 0;
  const pedir = (llave, accion, datos, pedido) => { g.__e = { postData: { contents: JSON.stringify({ llave, accion, datos, pedido: pedido || 'p' + ++n }) } }; return JSON.parse(correr('doPost(__e)')); };
  const api = { g, correr, pedir, libros, props, cache, envios, reloj, candado, avisos: () => envios.filter((e) => /ntfy/.test(e.url)).map((e) => JSON.parse(e.o.payload)),
    tabla: (l, h) => libros[l].getSheetByName(h), filas: (h) => { const [c, ...f] = libros.orbita.getSheetByName(h).getDataRange().getValues(); return f.map((x) => Object.fromEntries(c.map((k, i) => [k, x[i]]))); } };
  if (opciones.preparar !== false) {
    correr('respaldarPlanillas(); prepararPlanilla(); crearLlavePC(); crearLlaveCelular()');
    const ll = g.registro.filter((x) => /^Llave de/.test(x)).map((x) => x.split(': ').pop()); [api.pc, api.cel] = ll;
    // Órbita entra con la cuenta de Google: aquí se da por verificada
    correr('aparatos_ = () => []; clima_ = () => null');
    correr("verificar_ = t => t === 'google' ? 'yo' : null");
    api.yo = (accion, datos, pedido) => { g.__e = { postData: { contents: JSON.stringify({ token: 'google', accion, datos, pedido: pedido || 'y' + ++n }) } }; return JSON.parse(correr('doPost(__e)')); };
  }
  return api;
}
module.exports = { crear, hoja, libro };
