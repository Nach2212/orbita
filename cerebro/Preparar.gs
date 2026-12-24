/**
 * ÓRBITA · Preparación. Se corre a mano desde el editor, en este orden (ver cerebro/PASOS.md):
 *   1. respaldarPlanillas   2. prepararPlanilla   3. crearLlavePC y crearLlaveCelular
 * Ninguna borra ni cambia datos existentes. Se pueden repetir.
 */
function respaldarPlanillas() {
  const cuando = ahoraTexto_().replace(':', '.');
  ['orbita', 'proyectos', 'finanzas', 'registro'].forEach(c => {
    const ss = libro_(c), copia = ss.copy('Respaldo ' + cuando + ' · ' + ss.getName());
    console.log('Copiada: ' + copia.getName() + ' · ' + copia.getUrl());
  });
  PropertiesService.getScriptProperties().setProperty('respaldo', String(Date.now()));
}
function exigirRespaldo_() {
  if (Date.now() - Number(PropertiesService.getScriptProperties().getProperty('respaldo') || 0) > 24 * 3600e3) throw new Error('Primero corre "respaldarPlanillas".');
}

function prepararPlanilla() {
  exigirRespaldo_();
  const ss = planilla_();
  Object.keys(PESTANAS).forEach(nombre => {
    if (ss.getSheetByName(nombre)) return;                        // si ya existe no se toca
    const h = ss.insertSheet(nombre), cab = PESTANAS[nombre];
    // texto plano: así Sheets no convierte fechas ni "6.09" por su cuenta
    cab.forEach((c, i) => { if (NUMERICAS.indexOf(c) < 0) h.getRange(1, i + 1, h.getMaxRows(), 1).setNumberFormat('@'); });
    h.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    h.setFrozenRows(1);
  });
  sembrar_('Reglas', REGLAS_INICIALES, ['sistema', 'clave']);
  sembrar_('Mapa', MAPA_INICIAL, ['dato', 'columna']);
  olvidar_();
  console.log('Listo: ' + Object.keys(PESTANAS).join(', '));
}
// Agrega las filas que falten; las que ya están (o cambiaste) quedan igual.
function sembrar_(pestana, filas, clave) {
  const t = tabla_('orbita', pestana), cab = PESTANAS[pestana], id = o => clave.map(k => normalizar_(o[k])).join('|');
  const ya = {}; t.filas.forEach(f => { ya[id(f)] = true; });
  filas.forEach(f => { const o = {}; cab.forEach((c, i) => { o[c] = f[i]; }); if (!ya[id(o)]) agregar_(t, o); });
}

function crearLlavePC() { crearLlave_('pc'); }
function crearLlaveCelular() { crearLlave_('celular'); }
function revocarLlavePC() { PropertiesService.getScriptProperties().deleteProperty('llave_pc'); }
function revocarLlaveCelular() { PropertiesService.getScriptProperties().deleteProperty('llave_celular'); }

// ---------- distancias de Registro que quedaron como fecha ----------
function celdasRotas_() {
  const t = tabla_('registro', 'Registro', ['Fecha', 'Tipo Entrenamiento']), c = columnaQueContiene_(t.col, 'Distancia'), k = Object.keys(t.col).find(x => t.col[x] === c);
  return t.filas.filter(f => f[k] instanceof Date || Number(f[k]) > 40000).map(f => ({ celda: t.hoja.getRange(f._fila, c + 1), fila: f._fila, km: km_(f[k]) }));
}
function verDistanciasRotas() { celdasRotas_().forEach(x => console.log('Fila ' + x.fila + ': quedaría en ' + x.km + ' km')); }
function repararDistancias() {
  exigirRespaldo_();
  conCandado_(() => celdasRotas_().forEach(x => { x.celda.setNumberFormat('0.00').setValue(x.km); bitacora_('cerebro', 'entrenos', 'reparar distancia', 'Registro, fila ' + x.fila, 'fecha', x.km, null); }));
}

const REGLAS_INICIALES = [
  ['prioridades', 'cantidad', '3', 'máximo por día'], ['prioridades', 'hora_lista', '07:00', 'hora de Chile'],
  ['prioridades', 'plan_b', '06:55', 'el cerebro arma plan B si no hay fila'], ['prioridades', 'entreno_siempre', 'sí', 'el entreno del Calendar entra siempre'],
  ['prioridades', 'dolor_descanso', '6', 'desde este dolor se propone descanso o movilidad'], ['prioridades', 'dia_lleno_horas', '6', 'con más horas de eventos, prioridades más chicas'],
  ['prioridades', 'cobro_dias', '30', 'un cobro con más días pendiente puede entrar'], ['prioridades', 'repetir_max', '3', 'días seguidos que puede repetirse algo sin avance'],
  ['prioridades', 'candado_minutos', '10', 'tiempo que se respeta la marca de otra IA'], ['prioridades', 'estados_fuera', 'Terminado, Pausa, Idea', 'proyectos que no se consideran'],
  ['prioridades', 'meta_deporte', 'Maratón de Viña 42K', 'contexto para los entrenos'],
];
const MAPA_INICIAL = [
  ['estado del proyecto', 'Manejo de fondos', 'Proyectos', 'Estado', 'Nacho y el cerebro'], ['nombre del proyecto', 'Manejo de fondos', 'Proyectos', 'Nombre del Proyecto', 'Nacho'],
  ['siguiente paso', 'Manejo de fondos', 'Proyectos', '⚡ Siguiente Paso (1 Acción)', 'Nacho'], ['fecha del paso', 'Manejo de fondos', 'Proyectos', '📅 Fecha Paso', 'Nacho'],
  ['hito', 'Manejo de fondos', 'Proyectos', '🎯 Hito de (mes)', 'Nacho'], ['cierre de fondos', 'Manejo de fondos', 'Fondos', 'Fecha Límite', 'rutina de fondos'],
  ['estado de fondos', 'Manejo de fondos', 'Fondos', 'Estado', 'Nacho y rutina de fondos'], ['proyecto del fondo', 'Manejo de fondos', 'Fondos', 'Proyecto Asignado', 'rutina de fondos'],
  ['movimientos del mes', 'Flujo de ingresos', '(mes y año)', 'Fecha, Tipo, Categoría, Descripción, Monto', 'Nacho y el cerebro (solo agrega)'],
  ['categorías', 'Flujo de ingresos', 'Presupuesto', 'Categoría, Grupo', 'Nacho'], ['entrenos', 'Registro fisico', 'Registro', 'Fecha, Tipo Entrenamiento, Distancia, RPE, Dolor, Zona', 'formulario'],
  ['cobros', 'Órbita · datos', 'Cobros', 'quien, descripcion, monto, fecha, estado', 'el cerebro'], ['avisos del banco', 'Órbita · datos', 'Movimientos', 'estado', 'el cerebro'],
  ['entrenos del reloj', 'Órbita · datos', 'Entrenos', 'estado', 'el cerebro'], ['prioridades', 'Órbita · datos', 'Prioridades', 'todas', 'las IA; el cerebro solo el plan B'],
];
