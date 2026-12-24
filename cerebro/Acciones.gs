/**
 * ÓRBITA · Acciones: lo que Órbita, los widgets del PC y el celular pueden pedir que cambie.
 * Todas pasan por ejecutar_(): candado, un mismo pedido no se hace dos veces y quedan en la Bitácora.
 */
// (las flechas son a propósito: Apps Script carga los archivos en orden y algunas funciones están en Dia.gs)
const ACCIONES = {
  proyecto_estado: (q, d) => proyectoEstado_(q, d),
  cobro_nuevo: (q, d) => cobroNuevo_(q, d), cobro_monto: (q, d) => cobroMonto_(q, d), cobro_pagado: (q, d) => cobroPagado_(q, d),
  cobro_anular: (q, d) => cobroAnular_(q, d), cobros_importar: (q, d) => cobrosImportar_(q, d),
  mov_nuevo: (q, d) => movNuevo_(q, d), mov_confirmar: (q, d) => movConfirmar_(q, d), mov_descartar: (q, d) => movDescartar_(q, d), mov_manual: (q, d) => movManual_(q, d),
  entreno_nuevo: (q, d) => entrenoNuevo_(q, d), entreno_completar: (q, d) => entrenoCompletar_(q, d), latido: (q, d) => latido_(q, d),
  deshacer: (q, d) => deshacer_(q, texto_(d.id, 20)),
};

function ejecutar_(quien, accion, req) {
  const cache = CacheService.getScriptCache(), pedido = texto_(req.pedido, 60);
  if (!pedido) return { ok: false, error: 'falta_pedido', detalle: 'Falta el número de pedido.' };
  const k = 'ped_' + quien + '_' + pedido;
  try {
    return conCandado_(() => {
      const antes = cache.get(k);
      if (antes) return JSON.parse(antes);                        // reintento por mala señal: misma respuesta, sin repetir
      const r = Object.assign({ ok: true }, ACCIONES[accion](quien, req.datos || {}));
      cache.put(k, JSON.stringify(r), 21600);
      olvidar_();
      return r;
    });
  } catch (e) {
    if (e.codigo === 'falta_columna' || e.codigo === 'falta_pestana') { try { conCandado_(() => salud_('planillas', false, e.message)); } catch (x) { console.error(x); } }
    if (!e.codigo) console.error(accion, e);
    return { ok: false, error: e.codigo || 'error_interno', detalle: e.codigo ? e.message : 'No se pudo guardar. Revisa la planilla antes de repetir.' };
  }
}
// Lo que las pantallas leen se arma de nuevo después de cada cambio.
function olvidar_() { CacheService.getScriptCache().removeAll(['finanzas', 'proyectos', 'extras']); }

// ============================================================
// Proyectos (Manejo de fondos > Proyectos, solo la columna Estado)
// ============================================================
function proyectoEstado_(quien, d) {
  const pide = { terminado: 'Terminado', pausa: 'Pausa', activo: 'Producción' }[d.estado];
  if (!pide) throw falla_('estado', 'Ese estado no existe.');
  const t = tabla_('proyectos', 'Proyectos', ['Estado', 'Nombre del Proyecto']);
  const f = unica_(t, 'Nombre del Proyecto', texto_(d.nombre, 200), 'el proyecto "' + texto_(d.nombre, 80) + '"');
  const actual = comparable_(f.estado), grupo = grupoProyecto_(pide);
  if (grupoProyecto_(actual) === grupo) return { detalle: 'Ya estaba así.' };
  // se escribe tal como ya aparece en la planilla (por si usas emojis)
  const usado = grupo === 'enCurso' ? null : t.filas.map(x => comparable_(x.estado)).find(e => grupoProyecto_(e) === grupo);
  return { cambio: cambiar_(quien, 'proyectos', 'estado', comparable_(f.nombre_del_proyecto), t, f, 'Nombre del Proyecto', { 'Estado': usado || pide }) };
}

// ============================================================
// Cobros (Órbita · datos > Cobros)
// ============================================================
function cobros_() {
  const t = tabla_('orbita', 'Cobros');
  const pend = t.filas.filter(f => f.estado === 'pendiente').map(f => ({
    id: comparable_(f.id), fecha: ms_(f.fecha), quien: comparable_(f.quien), descripcion: comparable_(f.descripcion), monto: monto_(f.monto),
    esperada: ms_(f.fecha_esperada), proyecto: comparable_(f.proyecto),
  })).sort((a, b) => (a.fecha || 0) - (b.fecha || 0));
  return { ok: true, usado: t.filas.length > 0, total: pend.reduce((a, c) => a + c.monto, 0), pendientes: pend };
}
function filaCobro_(d) {
  const desc = texto_(d.descripcion, 120), quien = texto_(d.quien, 80);
  if (!desc && !quien) throw falla_('falta_dato', 'Falta quién te debe o por qué trabajo.');
  return { id: 'cob_' + Utilities.getUuid().slice(0, 8), fecha: ahoraTexto_().slice(0, 10), quien, descripcion: desc || quien, monto: enteroPositivo_(d.monto),
    fecha_esperada: ms_(d.fecha_esperada) ? texto_(d.fecha_esperada, 10) : '', proyecto: texto_(d.proyecto, 120), estado: 'pendiente', fecha_pago: '' };
}
function cobroNuevo_(quien, d) {
  const fila = filaCobro_(d);
  agregar_(tabla_('orbita', 'Cobros'), fila);
  // deshacer un cobro nuevo no borra la fila: la deja anulada
  return { id: fila.id, cambio: bitacora_(quien, 'cobros', 'nuevo', fila.descripcion, '', fila.monto,
    [{ cual: 'orbita', pestana: 'Cobros', buscar: { col: 'id', valor: fila.id }, col: 'estado', antes: 'anulado', despues: 'pendiente' }]) };
}
function cobroPendiente_(id) {
  const t = tabla_('orbita', 'Cobros'), f = unica_(t, 'id', texto_(id, 60), 'ese cobro');
  if (f.estado !== 'pendiente') throw falla_('no_pendiente', 'Ese cobro ya no está pendiente.');
  return { t, f };
}
function cobroPagado_(quien, d) {
  const { t, f } = cobroPendiente_(d.id);
  return { cambio: cambiar_(quien, 'cobros', 'pagado', f.descripcion, t, f, 'id', { estado: 'pagado', fecha_pago: ahoraTexto_().slice(0, 10) }) };
}
function cobroMonto_(quien, d) {
  const { t, f } = cobroPendiente_(d.id);
  return { cambio: cambiar_(quien, 'cobros', 'monto', f.descripcion, t, f, 'id', { monto: enteroPositivo_(d.monto) }) };
}
function cobroAnular_(quien, d) {
  const { t, f } = cobroPendiente_(d.id);
  return { cambio: cambiar_(quien, 'cobros', 'anulado', f.descripcion, t, f, 'id', { estado: 'anulado' }) };
}
// Pasa los cobros de salidas.json (PC). Se puede repetir: los que ya están no se duplican.
function cobrosImportar_(quien, d) {
  const t = tabla_('orbita', 'Cobros'), ya = {};
  t.filas.forEach(f => { ya[comparable_(f.id)] = true; });
  const nuevos = (Array.isArray(d.cobros) ? d.cobros : []).slice(0, 300).filter(c => c && c.id && !ya[texto_(c.id, 60)]);
  nuevos.forEach(c => agregar_(t, { id: texto_(c.id, 60), fecha: texto_(c.fecha, 10), quien: '', descripcion: texto_(c.descripcion, 120) || 'Sin nombre',
    monto: Math.max(0, Math.round(Number(c.monto) || 0)), fecha_esperada: '', proyecto: '', estado: c.pagada ? 'pagado' : 'pendiente', fecha_pago: '' }));
  if (nuevos.length) bitacora_(quien, 'cobros', 'importar', nuevos.length + ' cobros desde el PC', '', '', null);
  return { importados: nuevos.length };
}

// ============================================================
// Movimientos: aviso del banco -> bandeja -> confirmar -> fila nueva en el mes de Flujo de ingresos
// ============================================================
const CUENTAS = { mercado_pago: 'Mercado Pago', bice: 'BICE' };
const TIPOS_FLUJO = { gasto: 'Gasto', ingreso: 'Ingreso', movimiento_interno: 'Movimiento interno' };
const COL_FLUJO = ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Monto'];
const ABIERTOS = ['por_revisar', 'sin_clasificar'];
const MINUTOS_PAREJA = 60;

// Segundo filtro (el primero está en el teléfono): claves no entran y los números largos se tapan.
function esClave_(s) {
  const t = normalizar_(s).replace(/_/g, ' ');
  return /codigo de (verificacion|seguridad)|clave (dinamica|temporal)|bicepass|\botp\b|contrasena|no compartas/.test(t) ||
    /\b(codigo|clave|token|pin)\b[^0-9$]{0,20}\b(\d{4,8}|\d{3}[ -]\d{3})\b(?!\s*pesos)/.test(t);
}
function sinNumerosLargos_(s) { return String(s || '').replace(/\d(?:[ .-]?\d){9,}/g, '[número]').replace(/(?:\*{2,}|x{3,}|terminad[ao]\s+en)\s*\d{4}/gi, '[tarjeta]'); }

function categorias_() {
  const p = tabla_('finanzas', 'Presupuesto', ['Categoría', 'Grupo']);
  return p.filas.map(f => ({ nombre: comparable_(f.categoria), grupo: normalizar_(f.grupo) })).filter(c => c.nombre);
}
// Regla por comercio (pestaña Reglas, sistema "comercio"); si no hay, BICE va a Ocio. Lo de Mercado Pago queda por elegir.
function sugerir_(m, reglas, cats) {
  const donde = normalizar_(m.comercio + ' ' + m.texto);
  const clave = Object.keys(reglas).filter(k => k && donde.indexOf(k) >= 0).sort((a, b) => b.length - a.length)[0];
  if (clave) return reglas[clave];
  const ocio = cats.find(c => normalizar_(c.nombre) === 'ocio');
  return m.cuenta === 'bice' && m.tipo === 'gasto' && ocio ? ocio.nombre : '';
}

function movNuevo_(quien, d) {
  if (!CUENTAS[d.cuenta]) throw falla_('cuenta', 'Cuenta desconocida.');
  const crudo = String(d.titulo || '') + ' ' + String(d.texto || '') + ' ' + String(d.comercio || '');
  if (esClave_(crudo)) return { descartado: true };
  const fecha = ms_(d.fecha), huella = texto_(sinNumerosLargos_(d.huella), 160);
  if (!fecha || !huella) throw falla_('falta_dato', 'Al aviso le falta fecha o huella.');
  const t = tabla_('orbita', 'Movimientos');
  if (t.filas.some(f => comparable_(f.huella) === huella)) return { repetido: true };

  const monto = Math.round(Number(d.monto)) > 0 ? Math.round(Number(d.monto)) : 0;
  const tipo = { gasto: 'gasto', transferencia_enviada: 'gasto', ingreso: 'ingreso', transferencia_recibida: 'ingreso' }[d.tipo] || '';
  const m = { huella, fecha: ahoraTexto_(fecha), cuenta: d.cuenta, tipo, monto: monto || '', comercio: texto_(sinNumerosLargos_(d.comercio), 60),
    texto: texto_(sinNumerosLargos_((d.titulo || '') + '. ' + (d.texto || '')), 240), categoria: '', descripcion: '', estado: tipo && monto ? 'por_revisar' : 'sin_clasificar',
    cuenta_origen: '', cuenta_destino: '', pareja: '', fuente: quien, creado: ahoraTexto_() };
  m.categoria = sugerir_(m, reglas_('comercio'), intentar_(categorias_, []));

  // dos patas de un traspaso propio: sale de una cuenta y entra a la otra, mismo monto y casi a la misma hora
  const otra = tipo && monto ? t.filas.find(f => f.estado === 'por_revisar' && !comparable_(f.pareja) && f.cuenta !== m.cuenta && monto_(f.monto) === monto &&
    (tipo === 'gasto' ? f.tipo === 'ingreso' : f.tipo === 'gasto') && Math.abs(ms_(f.fecha) - fecha) <= MINUTOS_PAREJA * 60e3) : null;
  if (otra) {
    m.pareja = comparable_(otra.huella); m.tipo = 'movimiento_interno'; m.categoria = '';
    m.cuenta_origen = tipo === 'gasto' ? m.cuenta : otra.cuenta; m.cuenta_destino = tipo === 'gasto' ? otra.cuenta : m.cuenta;
    escribir_(t, otra._fila, 'estado', 'emparejado'); escribir_(t, otra._fila, 'pareja', huella);
  }
  agregar_(t, m);
  return { estado: m.estado, tipo: m.tipo, categoria: m.categoria };   // el celular lo muestra en su propia notificación, no por ntfy
}
function movConfirmar_(quien, d) {
  const t = tabla_('orbita', 'Movimientos'), f = unica_(t, 'huella', texto_(d.huella, 160), 'ese movimiento');
  if (f.estado === 'escribiendo') throw falla_('a_medias', 'Ese movimiento quedó a medias. Revisa en Flujo de ingresos si ya está la fila.');
  if (ABIERTOS.indexOf(f.estado) < 0) throw falla_('ya_revisado', 'Ese movimiento ya estaba revisado.');
  return confirmarFila_(quien, t, f, d);
}

function confirmarFila_(quien, t, f, d) {
  const tipo = d.tipo || f.tipo, monto = enteroPositivo_(d.monto || monto_(f.monto)), fecha = ms_(f.fecha);
  if (!TIPOS_FLUJO[tipo]) throw falla_('tipo', 'Elige si es gasto, ingreso o traspaso.');
  const nuevos = { tipo, monto, cuenta_origen: '', cuenta_destino: '' };
  if (tipo === 'movimiento_interno') {
    const origen = d.cuenta_origen || f.cuenta_origen, destino = d.cuenta_destino || f.cuenta_destino;
    if (!CUENTAS[origen] || !CUENTAS[destino] || origen === destino) throw falla_('cuentas', 'Elige de qué cuenta salió y a cuál entró.');
    Object.assign(nuevos, { cuenta_origen: origen, cuenta_destino: destino, categoria: 'Movimiento interno', descripcion: CUENTAS[origen] + ' a ' + CUENTAS[destino] });
  } else {
    const pide = texto_(d.categoria || f.categoria, 60), cat = categorias_().find(c => normalizar_(c.nombre) === normalizar_(pide));
    if (!cat) throw falla_('categoria', pide ? 'La categoría "' + pide + '" no está en Presupuesto.' : 'Elige una categoría.');
    nuevos.categoria = cat.nombre;
    nuevos.descripcion = texto_(d.descripcion, 120) || comparable_(f.descripcion) || comparable_(f.comercio) || 'Sin detalle';
  }

  const mes = pestanaDelMes_(libro_('finanzas'), new Date(fecha));
  if (!mes) throw falla_('falta_mes', 'Falta la pestaña de ' + tituloMes_(new Date(fecha)) + ' en Flujo de ingresos. Queda en la bandeja hasta que la crees.');
  const flujo = tabla_('finanzas', mes.getName(), COL_FLUJO);
  const dia = new Date(fecha); dia.setHours(0, 0, 0, 0);
  const valores = [dia, TIPOS_FLUJO[tipo], nuevos.categoria, nuevos.descripcion, monto];

  // se marca antes de escribir en Flujo: si algo se corta a la mitad, no se duplica al reintentar
  const antes = { estado: comparable_(f.estado) };
  Object.keys(nuevos).forEach(k => { antes[k] = comparable_(f[k]); });
  escribir_(t, f._fila, 'estado', 'escribiendo'); SpreadsheetApp.flush();
  const obj = {}; COL_FLUJO.forEach((c, i) => { obj[c] = valores[i]; });
  const fila = agregar_(flujo, obj); SpreadsheetApp.flush();
  Object.keys(nuevos).forEach(k => escribir_(t, f._fila, k, nuevos[k]));
  escribir_(t, f._fila, 'estado', 'confirmado');

  const h = comparable_(f.huella), enBandeja = (hu, col, a, b) => ({ cual: 'orbita', pestana: 'Movimientos', buscar: { col: 'huella', valor: hu }, col, antes: a, despues: b });
  const cambios = [{ tipo: 'flujo', cual: 'finanzas', pestana: mes.getName(), requeridas: COL_FLUJO, fila, columnas: COL_FLUJO, valores: valores.map(comparable_) },
    enBandeja(h, 'estado', antes.estado, 'confirmado')].concat(Object.keys(nuevos).filter(k => antes[k] !== comparable_(nuevos[k])).map(k => enBandeja(h, k, antes[k], comparable_(nuevos[k]))));
  // si no era traspaso, la otra pata vuelve a la bandeja
  if (comparable_(f.pareja) && tipo !== 'movimiento_interno') {
    const p = t.filas.find(x => comparable_(x.huella) === comparable_(f.pareja));
    if (p && p.estado === 'emparejado') { escribir_(t, p._fila, 'estado', 'por_revisar'); cambios.push(enBandeja(comparable_(p.huella), 'estado', 'emparejado', 'por_revisar')); }
  }
  aprender_(f, nuevos);
  return { cambio: bitacora_(quien, 'finanzas', 'confirmar', nuevos.descripcion, antes.estado, TIPOS_FLUJO[tipo] + ' | ' + nuevos.categoria + ' | ' + monto, cambios) };
}
// La primera vez eliges la categoría de un comercio; las siguientes ya viene puesta.
function aprender_(f, n) {
  const clave = normalizar_(f.comercio).replace(/_/g, ' ');
  if (n.tipo !== 'gasto' || clave.length < 3) return;
  const t = tabla_('orbita', 'Reglas');
  if (t.filas.some(x => normalizar_(x.sistema) === 'comercio' && normalizar_(x.clave) === normalizar_(clave))) return;
  agregar_(t, { sistema: 'comercio', clave: texto_(clave, 60), valor: n.categoria, nota: 'aprendida al confirmar' });
}
function movDescartar_(quien, d) {
  const t = tabla_('orbita', 'Movimientos'), f = unica_(t, 'huella', texto_(d.huella, 160), 'ese movimiento');
  if (ABIERTOS.indexOf(f.estado) < 0) throw falla_('ya_revisado', 'Ese movimiento ya estaba revisado.');
  return { cambio: cambiar_(quien, 'finanzas', 'descartar', f.comercio || f.texto, t, f, 'huella', { estado: 'descartado' }) };
}
function movManual_(quien, d) {
  const interno = d.tipo === 'movimiento_interno', fecha = d.fecha ? ms_(d.fecha) : Date.now();
  if (!fecha || fecha > Date.now() + 864e5) throw falla_('fecha', 'Revisa la fecha.');
  const cuenta = interno ? d.cuenta_origen : d.cuenta;
  if (!CUENTAS[cuenta]) throw falla_('cuenta', 'Elige la cuenta.');
  const t = tabla_('orbita', 'Movimientos');
  const m = { huella: 'manual_' + Utilities.getUuid().slice(0, 12), fecha: ahoraTexto_(fecha), cuenta, tipo: d.tipo, monto: enteroPositivo_(d.monto), comercio: '', texto: '',
    categoria: '', descripcion: '', estado: 'por_revisar', cuenta_origen: '', cuenta_destino: '', pareja: '', fuente: 'a mano', creado: ahoraTexto_() };
  agregar_(t, m);
  const f = t.filas[t.filas.length - 1];
  try { return confirmarFila_(quien, t, f, d); }
  catch (e) { if (e.codigo) escribir_(t, f._fila, 'estado', 'descartado'); throw e; }   // no pasó la revisión: no queda dando vueltas en la bandeja
}

function bandeja_() {
  const t = tabla_('orbita', 'Movimientos'), cats = intentar_(categorias_, []);
  const abiertos = t.filas.filter(f => ABIERTOS.indexOf(f.estado) >= 0 || f.estado === 'escribiendo');
  // te debes: lo que sacaste del ahorro (Mercado Pago) hacia BICE menos lo que devolviste
  const debes = t.filas.filter(f => f.estado === 'confirmado' && f.tipo === 'movimiento_interno')
    .reduce((a, f) => a + (f.cuenta_origen === 'mercado_pago' ? 1 : -1) * monto_(f.monto), 0);
  return { ok: true, total: abiertos.length, debes: Math.max(0, debes), categorias: cats.map(c => c.nombre),
    pendientes: abiertos.slice(-40).reverse().map(f => ({ huella: comparable_(f.huella), fecha: ms_(f.fecha), cuenta: f.cuenta, tipo: comparable_(f.tipo), monto: monto_(f.monto) || null,
      comercio: comparable_(f.comercio), texto: comparable_(f.texto), categoria: comparable_(f.categoria), estado: f.estado, cuenta_origen: comparable_(f.cuenta_origen), cuenta_destino: comparable_(f.cuenta_destino) })) };
}
function tituloMes_(d) { const m = MESES[Number(Utilities.formatDate(d, TZ, 'M')) - 1]; return m[0].toUpperCase() + m.slice(1) + ' ' + Utilities.formatDate(d, TZ, 'yyyy'); }
function intentar_(fn, siFalla) { try { return fn(); } catch (e) { console.error(e.message); return siFalla; } }

// El celular avisa que sigue vivo y si puede leer notificaciones: sin compras no hay falla.
function latido_(quien, d) {
  salud_('celular', d.entrenos_ok !== false, d.entrenos_ok === false ? 'No pudo leer Health Connect' : '');
  salud_('avisos del banco', !!d.lee_avisos, d.lee_avisos ? '' : 'Falta activar "Leer notificaciones" en el celular');
  return {};
}
