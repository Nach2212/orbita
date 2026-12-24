/**
 * ÓRBITA · Base del cerebro: pestañas propias, lectura y escritura por NOMBRE de columna,
 * candado, bitácora con deshacer, salud de las fuentes y llaves de equipo.
 * Reglas: nunca se borra una fila, nunca se escribe por posición y, si falta una columna, no se escribe.
 */
const PESTANAS = {
  'Prioridades': ['fecha', 'estado', 'prioridad_1', 'motivo_1', 'prioridad_2', 'motivo_2', 'prioridad_3', 'motivo_3',
    'generado_por', 'generado_a', 'revisado_por', 'revisado_a', 'correcciones', 'en_proceso_por', 'en_proceso_desde'],
  'Reglas': ['sistema', 'clave', 'valor', 'nota'],
  'Movimientos': ['huella', 'fecha', 'cuenta', 'tipo', 'monto', 'comercio', 'texto', 'categoria', 'descripcion', 'estado',
    'cuenta_origen', 'cuenta_destino', 'pareja', 'fuente', 'creado'],
  'Cobros': ['id', 'fecha', 'quien', 'descripcion', 'monto', 'fecha_esperada', 'proyecto', 'estado', 'fecha_pago'],
  'Entrenos': ['huella', 'inicio', 'tipo', 'grupo', 'km', 'min', 'estado', 'rpe', 'dolor', 'zona', 'notas', 'creado'],
  'Mapa': ['dato', 'planilla', 'pestana', 'columna', 'quien_escribe'],
  'Salud': ['fuente', 'ultima', 'estado', 'detalle'],
  'Bitácora': ['fecha_hora', 'quien', 'sistema', 'accion', 'detalle', 'valor_anterior', 'valor_nuevo', 'id', 'cambios', 'deshecho'],
};
const NUMERICAS = ['monto', 'km', 'min', 'rpe', 'dolor'];

// Un error que la app puede mostrar tal cual. "codigo" es estable; el mensaje es para Nacho.
function falla_(codigo, mensaje) { const e = new Error(mensaje); e.codigo = codigo; return e; }

// ---------- fechas y textos ----------
function ahoraTexto_(ms) { return Utilities.formatDate(new Date(ms || Date.now()), TZ, 'yyyy-MM-dd HH:mm'); }
// Fecha de una celda o texto en milisegundos. Sin hora vale el inicio del día.
function ms_(v) {
  if (v instanceof Date) return isNaN(v) ? null : v.getTime();
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(String(v))) { const t = Date.parse(v); return isNaN(t) ? null : t; }   // trae su zona horaria
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime() : null;
}
// Texto que llega de afuera: una línea, con largo máximo y sin nada que Sheets ejecute como fórmula.
function texto_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/^[\s=+\-@]+/, '').trim().slice(0, max || 120);
}
function enteroPositivo_(v) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0 || n > 1e9) throw falla_('monto', 'El monto tiene que ser un número mayor que cero.');
  return Math.round(n);
}
function comparable_(v) { return v instanceof Date ? ahoraTexto_(v.getTime()) : v === true || v === false ? String(v) : String(v == null ? '' : v).trim(); }

// ---------- tablas ----------
function libro_(cual) {
  if (cual === 'orbita') return planilla_();
  const id = { finanzas: CONFIG.FINANZAS_ID, proyectos: CONFIG.PROYECTOS_ID, registro: CONFIG.REGISTRO_ID }[cual];
  if (!id) throw falla_('falta_config', 'Falta el ID de la planilla "' + cual + '" en Config.gs.');
  return SpreadsheetApp.openById(id);
}
// Abre una pestaña y ubica sus columnas por nombre. Si falta algo, falla antes de tocar nada.
function tabla_(cual, pestana, requeridas) {
  const hoja = libro_(cual).getSheetByName(pestana);
  if (!hoja) throw falla_('falta_pestana', 'Falta la pestaña "' + pestana + '".');
  const v = hoja.getDataRange().getValues();
  const pide = requeridas || PESTANAS[pestana] || [], e = encabezados_(v, pide);
  if (!e) {
    const vistos = {};
    v.slice(0, 20).forEach(f => f.forEach(c => { vistos[normalizar_(c)] = true; }));
    const faltan = pide.filter(c => !vistos[normalizar_(c)]);
    throw falla_('falta_columna', 'En "' + pestana + '" falta la columna ' + (faltan.join(', ') || 'esperada') + '.');
  }
  const filas = [];
  for (let r = e.fila + 1; r < v.length; r++) {
    const o = { _fila: r + 1 };
    Object.keys(e.col).forEach(c => { o[c] = v[r][e.col[c]]; });
    if (pide.some(c => comparable_(o[normalizar_(c)]) !== '')) filas.push(o);
  }
  return { cual, pestana, hoja, col: e.col, encabezado: e.fila + 1, filas };
}
function columna_(t, nombre) {
  const c = t.col[normalizar_(nombre)];
  if (c === undefined) throw falla_('falta_columna', 'En "' + t.pestana + '" falta la columna ' + nombre + '.');
  return c + 1;
}
function escribir_(t, fila, nombre, valor) { t.hoja.getRange(fila, columna_(t, nombre)).setValue(valor); }

// Agrega al final de los datos (nunca appendRow: las pestañas de mes tienen otra tabla al lado).
function agregar_(t, obj) {
  const claves = Object.keys(obj), cols = claves.map(k => columna_(t, k));
  const fila = (t.filas.length ? t.filas[t.filas.length - 1]._fila : t.encabezado) + 1;
  if (fila > t.hoja.getMaxRows()) t.hoja.insertRowsAfter(t.hoja.getMaxRows(), 20);
  const orden = cols.map((c, i) => [c, obj[claves[i]]]).sort((a, b) => a[0] - b[0]);
  // tramos contiguos de una vez: la fila se escribe entera o no se escribe
  for (let i = 0; i < orden.length;) {
    let j = i; while (j + 1 < orden.length && orden[j + 1][0] === orden[j][0] + 1) j++;
    t.hoja.getRange(fila, orden[i][0], 1, j - i + 1).setValues([orden.slice(i, j + 1).map(x => x[1])]);
    i = j + 1;
  }
  const nueva = { _fila: fila }; claves.forEach(k => { nueva[normalizar_(k)] = obj[k]; });
  t.filas.push(nueva);
  return fila;
}
// La fila buscada tiene que ser una sola: si no está o hay dos iguales, no se escribe.
function unica_(t, col, valor, que) {
  const q = normalizar_(valor), xs = t.filas.filter(f => normalizar_(comparable_(f[normalizar_(col)])) === q);
  if (!xs.length) throw falla_('no_encontrado', 'No encuentro ' + que + '.');
  if (xs.length > 1) throw falla_('repetido', 'Hay ' + xs.length + ' filas iguales: ' + que + '. No cambié nada.');
  return xs[0];
}

// ---------- candado: una escritura a la vez ----------
function conCandado_(fn) {
  const c = LockService.getScriptLock();
  if (!c.tryLock(20000)) throw falla_('ocupado', 'Otra pantalla está guardando. Intenta de nuevo.');
  try { return fn(); } finally { try { SpreadsheetApp.flush(); } finally { c.releaseLock(); } }
}

// ---------- bitácora ----------
// "cambios" describe cómo deshacer: [{cual, pestana, buscar:{col, valor}, col, antes, despues}] o {tipo:'flujo', ...}
function bitacora_(quien, sistema, accion, detalle, antes, despues, cambios) {
  const id = Utilities.getUuid().slice(0, 8);
  agregar_(tabla_('orbita', 'Bitácora'), {
    fecha_hora: ahoraTexto_(), quien, sistema, accion, detalle: texto_(detalle, 200), valor_anterior: texto_(antes, 200), valor_nuevo: texto_(despues, 200),
    id, cambios: cambios ? JSON.stringify(cambios) : '', deshecho: '',
  });
  return id;
}

// Cambia celdas y deja anotado cómo volver atrás.
function cambiar_(quien, sistema, accion, detalle, t, fila, clave, nuevos) {
  const cambios = Object.keys(nuevos).map(col => ({ cual: t.cual, pestana: t.pestana, requeridas: PESTANAS[t.pestana] ? undefined : [clave, col], buscar: { col: clave, valor: comparable_(fila[normalizar_(clave)]) },
    col, antes: comparable_(fila[normalizar_(col)]), despues: comparable_(nuevos[col]) }));
  cambios.forEach(c => columna_(t, c.col));                       // primero se comprueba que estén todas
  cambios.forEach(c => { escribir_(t, fila._fila, c.col, nuevos[c.col]); fila[normalizar_(c.col)] = nuevos[c.col]; });
  return bitacora_(quien, sistema, accion, detalle, cambios.map(c => c.antes).join(' | '), cambios.map(c => c.despues).join(' | '), cambios);
}

function deshacer_(quien, id) {
  const b = tabla_('orbita', 'Bitácora'), f = unica_(b, 'id', id, 'ese cambio');
  if (comparable_(f.deshecho)) throw falla_('ya_deshecho', 'Ese cambio ya se deshizo.');
  if (!f.cambios) throw falla_('sin_deshacer', 'Ese cambio no se puede deshacer.');
  if (Date.now() - ms_(f.fecha_hora) > 24 * 3600e3) throw falla_('vencido', 'Pasaron más de 24 horas: cámbialo a mano en la planilla.');
  const abiertas = {}, abrir = (c) => { const k = c.cual + '|' + c.pestana; return abiertas[k] = abiertas[k] || tabla_(c.cual, c.pestana, c.requeridas); };
  // se comprueba TODO antes de escribir: si alguien cambió algo después, no se pisa
  const listos = JSON.parse(f.cambios).map(c => {
    if (c.tipo === 'flujo') {
      const t = abrir(c), fila = t.filas.find(x => x._fila === c.fila);
      if (!fila || c.columnas.some((col, i) => comparable_(fila[normalizar_(col)]) !== c.valores[i])) throw falla_('cambio_despues', 'Esa fila de Flujo de ingresos cambió después. No toqué nada.');
      return () => c.columnas.forEach(col => t.hoja.getRange(c.fila, columna_(t, col)).clearContent());
    }
    const t = abrir(c), fila = unica_(t, c.buscar.col, c.buscar.valor, '"' + c.buscar.valor + '"');
    if (comparable_(fila[normalizar_(c.col)]) !== c.despues) throw falla_('cambio_despues', '"' + c.buscar.valor + '" cambió después. No toqué nada.');
    return () => escribir_(t, fila._fila, c.col, c.antes);
  });
  listos.forEach(fn => fn());
  escribir_(b, f._fila, 'deshecho', ahoraTexto_());
  bitacora_(quien, f.sistema, 'deshacer', f.accion + ': ' + f.detalle, f.valor_nuevo, f.valor_anterior, null);
  return { ok: true };
}

function ultimosCambios_() {
  return tabla_('orbita', 'Bitácora').filas.slice(-12).reverse().map(f => ({
    id: comparable_(f.id), fecha: ms_(f.fecha_hora), quien: comparable_(f.quien), accion: comparable_(f.accion), detalle: comparable_(f.detalle),
    deshecho: !!comparable_(f.deshecho), sePuede: !!f.cambios && !comparable_(f.deshecho) && Date.now() - ms_(f.fecha_hora) < 24 * 3600e3,
  }));
}

// ---------- salud de las fuentes ----------
function salud_(fuente, ok, detalle) {
  const t = tabla_('orbita', 'Salud'), f = t.filas.find(x => normalizar_(x.fuente) === normalizar_(fuente));
  const datos = { estado: ok ? 'ok' : 'error', detalle: texto_(detalle, 200) };
  if (ok) datos.ultima = ahoraTexto_();                           // "ultima" = última vez que entregó datos
  if (!f) agregar_(t, Object.assign({ fuente, ultima: '' }, datos));
  else Object.keys(datos).forEach(k => { if (comparable_(f[k]) !== datos[k]) escribir_(t, f._fila, k, datos[k]); });
}
function saludTodas_() {
  return tabla_('orbita', 'Salud').filas.map(f => {
    const ultima = ms_(f.ultima), h = ultima ? (Date.now() - ultima) / 3600e3 : Infinity;
    return { fuente: comparable_(f.fuente), ultima, detalle: comparable_(f.detalle), color: h > 24 ? 'rojo' : f.estado !== 'ok' || h > 3 ? 'amarillo' : 'verde' };
  });
}

// ---------- reglas (pestaña Reglas) ----------
function reglas_(sistema) {
  const o = {};
  tabla_('orbita', 'Reglas').filas.filter(f => normalizar_(f.sistema) === sistema).forEach(f => { o[normalizar_(f.clave)] = comparable_(f.valor); });
  return o;
}

// ---------- llaves de equipo ----------
// Cada equipo tiene la suya y solo puede lo de su lista. Aquí se guarda la huella, no la llave.
const PERMISOS = {
  pc: ['resumen', 'proyecto_estado', 'cobro_nuevo', 'cobro_monto', 'cobro_pagado', 'cobro_anular', 'cobros_importar', 'entreno_completar', 'deshacer'],
  // la app del celular es Órbita completa: ve y cambia lo mismo que tu cuenta
  celular: ['resumen', 'todo', 'orden', 'mov_nuevo', 'mov_confirmar', 'mov_descartar', 'mov_manual', 'entreno_nuevo', 'entreno_completar', 'latido',
    'proyecto_estado', 'cobro_nuevo', 'cobro_monto', 'cobro_pagado', 'cobro_anular', 'deshacer'],
};
function huellaLlave_(llave) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, llave));
}
function quien_(req) {
  if (req.llave) {
    if (typeof req.llave !== 'string' || req.llave.length < 40 || req.llave.length > 200) return null;
    const h = huellaLlave_(req.llave), props = PropertiesService.getScriptProperties();
    const equipo = Object.keys(PERMISOS).find(e => props.getProperty('llave_' + e) === h);
    return equipo ? { nombre: equipo, puede: a => PERMISOS[equipo].indexOf(a) >= 0 } : null;
  }
  const email = verificar_(req.token);
  return email ? { nombre: 'orbita', email, puede: () => true } : null;
}
function crearLlave_(equipo) {
  const llave = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('llave_' + equipo, huellaLlave_(llave));
  console.log('Llave de ' + equipo + ' (se muestra solo esta vez, pégala en ese equipo): ' + llave);
}
