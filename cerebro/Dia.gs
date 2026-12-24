/**
 * ÓRBITA · El día: prioridades (con plan B sin IA), entrenos y lo que se revisa solo.
 * Todo corre dentro de cadaDiezMinutos: no agrega activadores.
 */
const LIMITE_FORMULARIO = { rpe: [1, 10], dolor: [0, 10] };

// ============================================================
// Prioridades
// ============================================================
function prioridadesDeHoy_() {
  const hoy = diaLocal_(Date.now());
  const f = tabla_('orbita', 'Prioridades').filas.filter(x => comparable_(x.fecha).slice(0, 10) === hoy).pop();
  if (!f) return null;
  const lista = [1, 2, 3].map(n => ({ texto: comparable_(f['prioridad_' + n]), motivo: comparable_(f['motivo_' + n]) })).filter(p => p.texto);
  return { fecha: hoy, estado: comparable_(f.estado), generado_por: comparable_(f.generado_por), lista };
}

// Misma receta que js/datos.js: entreno del calendario, plazo más cercano y siguiente evento.
function armarPlanB_() {
  const lista = [], evs = eventos_().filter(e => diaLocal_(e.inicio) === diaLocal_(Date.now()) || (e.todoElDia && e.inicio <= Date.now() && e.fin > Date.now()));
  const entreno = evs.find(e => ENTRENO_.test(e.titulo));
  const limite = Number(intentar_(() => reglas_('prioridades').dolor_descanso, 6)) || 6;
  if (entreno) {
    const u = intentar_(() => deporte_().ultimo, null);
    lista.push(u && u.dolor >= limite ? ['Descanso o movilidad', 'Tu último registro tiene dolor ' + u.dolor + ' de 10.'] : [entreno.titulo, 'Es el entreno de hoy en tu calendario.']);
  }
  const p = intentar_(proyectos_, null), plazos = [];
  if (p && p.ok) {
    p.enCurso.forEach(x => { if (x.paso && x.paso.origen === 'tuyo' && x.paso.fecha) plazos.push([x.paso.texto, x.nombre, x.paso.fecha]); });
    p.fondos.forEach(f => plazos.push(['Postular a ' + f.organismo, f.proyecto || f.linea, f.fecha]));
  }
  plazos.filter(x => diaLocal_(x[2]) >= diaLocal_(Date.now())).sort((a, b) => a[2] - b[2]).slice(0, 1)
    .forEach(x => lista.push([x[0], [x[1], 'vence el ' + Utilities.formatDate(new Date(x[2]), TZ, 'd/M')].filter(String).join(', ')]));
  const otro = evs.find(e => e !== entreno && !e.todoElDia) || evs.find(e => e !== entreno);
  if (otro) lista.push([otro.titulo, otro.todoElDia ? 'Hoy, todo el día.' : 'A las ' + Utilities.formatDate(new Date(otro.inicio), TZ, 'H:mm') + '.']);
  return lista.slice(0, 3);
}
const ENTRENO_ = /entren|trote|trotar|running|correr|calisten|\bgym\b|gimnasio|\bpesas\b|handstand|nataci|ciclismo/i;

// 6:50 a 7:00: si no hay fila, plan B. Desde las 7:05: si no pasó una IA, se avisa una vez.
function rondaPrioridades_() {
  const hm = Utilities.formatDate(new Date(), TZ, 'HH:mm'), hoy = diaLocal_(Date.now());
  if (hm < '06:50' || hm >= '23:00') return;
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('planb_visto') !== hoy) {
    const hecho = conCandado_(() => {
      const t = tabla_('orbita', 'Prioridades'), f = t.filas.filter(x => comparable_(x.fecha).slice(0, 10) === hoy).pop();
      if (f && comparable_(f.prioridad_1)) return true;
      if (f && comparable_(f.en_proceso_por) && Date.now() - ms_(f.en_proceso_desde) < 10 * 60e3) return false;   // una IA está en eso
      const o = { fecha: hoy, estado: 'plan_b', generado_por: 'cerebro', generado_a: ahoraTexto_() };
      armarPlanB_().forEach((p, i) => { o['prioridad_' + (i + 1)] = texto_(p[0], 120); o['motivo_' + (i + 1)] = texto_(p[1], 160); });
      if (f) Object.keys(o).forEach(k => escribir_(t, f._fila, k, o[k])); else agregar_(t, o);
      bitacora_('cerebro', 'prioridades', 'plan B', 'No había prioridades de una IA', '', '', null);
      return true;
    });
    if (hecho) { props.setProperty('planb_visto', hoy); olvidar_(); }
  }
  if (hm >= '07:05' && props.getProperty('aviso_prioridades') !== hoy) {
    const p = prioridadesDeHoy_();
    if (!p || p.estado === 'plan_b' || !p.lista.length) avisar_('Prioridades sin IA', 'Hoy ninguna IA dejó tus prioridades. Revisa Órbita.', 'memo');
    props.setProperty('aviso_prioridades', hoy);
  }
}

// ============================================================
// Entrenos: llegan solos desde el reloj. Pasan a Registro fisico por el formulario cuando dices cómo te sentiste.
// ============================================================
// Mismos grupos que shared/entrenos.js (widget del PC) y los nombres de EntrenoFiltro.kt (celular).
function grupoEntreno_(tipo) {
  const t = normalizar_(tipo).replace(/_/g, ' ');
  if (/no realizado/.test(t)) return '';
  if (/caminata/.test(t)) return 'caminata';
  if (/running|trote/.test(t)) return 'trote';
  if (/trek|trail|cerro/.test(t)) return 'cerro';
  if (/calist|fuerza|pesas|hiit|circuito|gimnasia|empuje|tiron/.test(t)) return 'fuerza';
  if (/movilidad|elongacion|yoga|pilates/.test(t)) return 'movilidad';
  if (/natacion|ciclismo|bicicleta|eliptica|remo/.test(t)) return 'cardio';
  return 'otro';
}
const FORM_TIPO = { trote: 'Running Z2 / Trote Progresivo', cerro: 'Trail / Cerro', fuerza: 'Calistenia & Hipertrofia (Fuerza)', movilidad: 'Movilidad, Core (McGill) & Rehab Fascia', cardio: 'Natación / Ciclismo' };
const FORM_ZONAS = ['Ninguna', 'Fascitis plantar / Pie', 'Muñeca izquierda', 'Lumbar (T12-L2)', 'Fatiga muscular normal de entreno'];

// En Registro hay distancias que Sheets guardó o muestra como fecha: "6.09" quedó 6 de septiembre, 12,04 se ve "11.01".
function km_(v) {
  if (!(v instanceof Date)) { const n = typeof v === 'number' ? v : Number(String(v || '').replace(',', '.')); return isFinite(n) ? (n > 40000 ? km_(new Date(1899, 11, 30 + Math.floor(n))) : n) : 0; }
  const serie = (Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()) - Date.UTC(1899, 11, 30)) / 864e5;
  return Math.round((serie < 1000 ? serie : v.getDate() + (v.getMonth() + 1) / 100) * 100) / 100;
}

function registro_() {
  if (!CONFIG.REGISTRO_ID) return [];
  const t = tabla_('registro', 'Registro', ['Fecha', 'Tipo Entrenamiento']);
  const col = (o, parte) => { const i = columnaQueContiene_(t.col, parte); return i === undefined ? '' : o[Object.keys(t.col).find(k => t.col[k] === i)]; };
  return t.filas.filter(f => ms_(f.fecha) && grupoEntreno_(f.tipo_entrenamiento)).map(f => ({
    fecha: ms_(f.fecha), tipo: comparable_(f.tipo_entrenamiento), grupo: grupoEntreno_(f.tipo_entrenamiento), km: km_(col(f, 'Distancia')), min: 0,
    rpe: Number(col(f, 'RPE')) || 0, dolor: Number(col(f, 'Dolor (')) || 0, zona: comparable_(col(f, 'Zona')) }));
}

function deporte_() {
  const reloj = tabla_('orbita', 'Entrenos').filas.filter(f => f.estado !== 'ignorado').map(f => ({ huella: comparable_(f.huella), fecha: ms_(f.inicio), tipo: comparable_(f.tipo), grupo: comparable_(f.grupo),
    km: km_(f.km), min: Number(f.min) || 0, rpe: Number(f.rpe) || 0, dolor: Number(f.dolor) || 0, zona: comparable_(f.zona), falta: f.estado === 'por_completar' }));
  // lo que ya está en Registro completa lo del reloj, no se cuenta dos veces
  const sueltos = registro_().filter(r => {
    const x = reloj.find(e => !e._r && diaLocal_(e.fecha) === diaLocal_(r.fecha) && e.grupo === r.grupo);
    if (!x) return true;
    x._r = true; x.falta = false; if (!x.rpe) { x.rpe = r.rpe; x.dolor = r.dolor; x.zona = r.zona; }
    return false;
  });
  const todos = reloj.concat(sueltos).sort((a, b) => b.fecha - a.fecha);
  todos.forEach(x => { delete x._r; });
  const lunes = new Date(); lunes.setHours(0, 0, 0, 0); lunes.setDate(lunes.getDate() - (lunes.getDay() + 6) % 7);
  const semanas = [0, 1, 2, 3, 4, 5, 6, 7].map(n => { const a = new Date(lunes), b = new Date(lunes); a.setDate(a.getDate() - 7 * n); b.setDate(b.getDate() - 7 * n + 7);
    return { desde: a.getTime(), km: Math.round(todos.filter(x => (x.grupo === 'trote' || x.grupo === 'cerro') && x.fecha >= a && x.fecha < b).reduce((s, x) => s + x.km, 0) * 10) / 10 }; });
  return { ok: true, meta: intentar_(() => reglas_('prioridades').meta_deporte, '') || '', ultimo: todos.find(x => !x.falta) || null, ultimos: todos.slice(0, 12), semanas,
    dias: todos.filter(x => x.fecha > lunes.getTime() - 21 * 864e5).map(x => ({ fecha: x.fecha, tipo: x.tipo, grupo: x.grupo, km: x.km, min: x.min })), zonas: FORM_ZONAS };
}

function entrenoNuevo_(quien, d) {
  const huella = texto_(d.huella, 120), inicio = ms_(d.inicio), min = Math.round(Number(d.min) || 0), km = Math.round((Number(d.km) || 0) * 100) / 100;
  if (!huella || !inicio || min < 0 || min > 1440 || km < 0 || km > 300) throw falla_('entreno', 'El entreno llegó incompleto.');
  const t = tabla_('orbita', 'Entrenos');
  if (t.filas.some(f => comparable_(f.huella) === huella)) return { repetido: true };
  // el reloj puede corregir un entreno (más minutos o la distancia, que llega después): es el mismo, no otro
  const mismo = t.filas.find(f => comparable_(f.inicio).slice(0, 16) === ahoraTexto_(inicio));
  if (mismo) {
    if (mismo.estado === 'por_completar') { escribir_(t, mismo._fila, 'min', Math.max(min, Number(mismo.min) || 0)); escribir_(t, mismo._fila, 'km', Math.max(km, km_(mismo.km))); }
    return { repetido: true };
  }
  const grupo = grupoEntreno_(d.tipo), ignorar = grupo === 'caminata' || min < 5;   // el reloj detecta caminatas solo
  agregar_(t, { huella, inicio: ahoraTexto_(inicio), tipo: texto_(d.tipo, 60) || 'Ejercicio', grupo, km, min, estado: ignorar ? 'ignorado' : 'por_completar', rpe: '', dolor: '', zona: '', notas: '', creado: ahoraTexto_() });
  return { estado: ignorar ? 'ignorado' : 'por_completar', grupo };
}

function entrenoCompletar_(quien, d) {
  const t = tabla_('orbita', 'Entrenos'), f = unica_(t, 'huella', texto_(d.huella, 120), 'ese entreno');
  if (f.estado === 'enviando') throw falla_('a_medias', 'Ese entreno quedó a medias. Revisa en Registro fisico si ya está.');
  if (f.estado !== 'por_completar') throw falla_('ya_registrado', 'Ese entreno ya estaba registrado.');
  const nota = {};
  Object.keys(LIMITE_FORMULARIO).forEach(k => {
    const n = Number(d[k]), [lo, hi] = LIMITE_FORMULARIO[k];
    if (d[k] === '' || d[k] == null || Math.floor(n) !== n || n < lo || n > hi) throw falla_(k, k === 'rpe' ? 'El esfuerzo va de 1 a 10.' : 'El dolor va de 0 a 10.');
    nota[k] = n;
  });
  const zona = FORM_ZONAS.indexOf(d.zona) >= 0 ? d.zona : 'Ninguna';
  const grupo = FORM_TIPO[d.grupo] ? d.grupo : comparable_(f.grupo), tipo = FORM_TIPO[grupo];
  if (!tipo) throw falla_('tipo', 'El reloj no dijo qué ejercicio era. Elige el tipo.');
  const inicio = ms_(f.inicio), ya = registro_().some(r => diaLocal_(r.fecha) === diaLocal_(inicio) && r.grupo === grupo);
  const notas = texto_(d.notas, 300);
  if (!ya) {
    const e = { tipo, comoSalio: texto_(d.comoSalio, 80), km: Number(d.km) > 0 && Number(d.km) <= 300 ? Number(d.km) : km_(f.km), rpe: nota.rpe, dolor: nota.dolor, zona, guardia: d.guardia === true, notas: [f.min ? f.min + ' min (reloj)' : '', notas].filter(String).join('. ') };
    // el formulario anota con la fecha en que se envía: lo de otro día va directo a Registro, con su fecha
    const enviar = diaLocal_(inicio) === diaLocal_(Date.now()) ? () => enviarFormulario_(e) : () => anotarEnRegistro_(e, inicio);
    escribir_(t, f._fila, 'estado', 'enviando'); SpreadsheetApp.flush();
    let ok = false;
    try { ok = enviar(); }
    catch (x) {
      if (x.codigo) { escribir_(t, f._fila, 'estado', 'por_completar'); throw x; }     // no alcanzó a salir
      console.error(x); throw falla_('a_medias', 'No sé si el entreno llegó. Revisa Registro fisico antes de repetir.');
    }
    if (!ok) { escribir_(t, f._fila, 'estado', 'por_completar'); throw falla_('formulario', 'El formulario no aceptó el entreno. No se registró.'); }
  }
  Object.assign(nota, { zona, notas, grupo, estado: 'registrado' });
  Object.keys(nota).forEach(k => escribir_(t, f._fila, k, nota[k]));
  bitacora_(quien, 'entrenos', 'registrar', f.tipo, '', 'esfuerzo ' + nota.rpe + ', dolor ' + nota.dolor, null);
  return { yaEstaba: ya };
}

// Agrega una fila en Registro con las columnas de siempre (la alerta tiene su propia fórmula).
function anotarEnRegistro_(x, inicio) {
  const cab = ['Fecha', 'Guardia', 'Tipo Entrenamiento', 'Distancia (km)', 'RPE (1-10)', 'Dolor (0-10)', 'Zona Dolor', 'Prep Handstand (Min)', 'Notas'];
  const t = tabla_('registro', 'Registro', cab), dia = new Date(inicio); dia.setHours(0, 0, 0, 0);
  t.filas = t.filas.filter(f => ms_(f.fecha));
  const o = {}; [dia, x.guardia, x.tipo, x.km, x.rpe, x.dolor, x.zona, 0, x.notas].forEach((v, i) => { o[cab[i]] = v; });
  agregar_(t, o);
  return true;
}

// Mismo camino que el widget del PC. No se usa el campo de ritmo: el script de la planilla lo confunde con Handstand.
function enviarFormulario_(x) {
  const F = CONFIG.FORM_ENTRENO;
  if (!F || !F.url || !F.campos) throw falla_('falta_config', 'Falta FORM_ENTRENO en Config.gs.');
  const v = { comoSalio: x.comoSalio || '✅ Cumplido tal cual estaba en el plan', tipo: x.tipo, guardia: x.guardia ? 'TRUE' : 'FALSE', km: String(x.km || 0), handstand: '0', rpe: String(x.rpe), dolor: String(x.dolor), zona: x.zona, notas: x.notas };
  const cuerpo = {}; Object.keys(v).forEach(k => { if (F.campos[k]) cuerpo[F.campos[k]] = v[k]; });
  return UrlFetchApp.fetch(F.url, { method: 'post', payload: cuerpo, muteHttpExceptions: true }).getResponseCode() === 200;
}

// ============================================================
// Lo que se junta para las pantallas
// ============================================================
function extras_() {
  const cache = CacheService.getScriptCache(), c = cache.get('extras');
  if (c) return JSON.parse(c);
  const parte = (fn) => { try { return fn(); } catch (e) { return { ok: false, falta: e.message }; } };
  const o = { prioridades: intentar_(prioridadesDeHoy_, null), deporte: parte(deporte_), cobros: parte(cobros_), movimientos: parte(bandeja_), salud: intentar_(saludTodas_, []), cambios: intentar_(ultimosCambios_, []) };
  const s = JSON.stringify(o);
  if (s.length < 95000) cache.put('extras', s, 300);
  return o;
}
// Para el PC y el celular: sin finanzas ni avisos del banco, solo cuántos hay por revisar.
function resumen_() {
  const x = extras_(), p = proyectos_();
  return { ahora: Date.now(), prioridades: x.prioridades, eventos: intentar_(eventos_, null), deporte: x.deporte, cobros: x.cobros, porRevisar: x.movimientos.total || 0,
    proyectos: p.ok ? { ok: true, enCurso: p.enCurso, pausa: p.pausa, terminados: p.terminados, fondos: p.fondos } : p, salud: x.salud,
    plazos: p.ok ? plazos_(p) : [], aire: intentar_(aire_, []), clima: intentar_(clima_, null) };
}
// Pasos propios con fecha y fondos por cerrar, el más cercano primero (misma regla que js/datos.js).
function plazos_(p) {
  const hoy = diaLocal_(Date.now());
  return p.enCurso.filter(x => x.paso && x.paso.origen === 'tuyo' && x.paso.fecha).map(x => ({ texto: x.paso.texto, detalle: x.nombre, fecha: x.paso.fecha }))
    .concat(p.fondos.map(f => ({ texto: f.organismo, detalle: f.proyecto || f.linea || '', fecha: f.fecha })))
    .filter(x => x.fecha && diaLocal_(x.fecha) >= hoy).sort((a, b) => a.fecha - b.fecha).slice(0, 5);
}
// Última lectura de cada sensor, para los widgets. Los gráficos salen de "todo".
function aire_() {
  const cache = CacheService.getScriptCache(), c = cache.get('aire');
  if (c) return JSON.parse(c);
  const o = aparatos_().filter(a => a.canal && a.mide.indexOf('co2') >= 0).map(a => Object.assign({ id: a.id, nombre: a.nombre, lugar: a.lugar, curva: intentar_(() => curva_(a), []) }, ultimaLectura_(a)));
  cache.put('aire', JSON.stringify(o), 60);
  return o;
}
// CO₂ de las últimas 24 h en promedios de 30 min, para dibujarlo en los widgets.
function curva_(a) {
  const cache = CacheService.getScriptCache(), k = 'curva_' + a.id, c = cache.get(k);
  if (c) return JSON.parse(c);
  const r = UrlFetchApp.fetch(TS + '/channels/' + a.canal + '/feeds.json?api_key=' + a.lectura + '&minutes=1440&average=30', { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return [];
  const o = (JSON.parse(r.getContentText()).feeds || []).map(f => ({ t: Date.parse(f.created_at), co2: num_(f.field1) })).filter(p => p.t && p.co2 !== null).map(p => [p.t, Math.round(p.co2)]);
  cache.put(k, JSON.stringify(o), 900);
  return o;
}
function ultimaLectura_(a) {
  const r = UrlFetchApp.fetch(TS + '/channels/' + a.canal + '/feeds.json?api_key=' + a.lectura + '&results=1', { muteHttpExceptions: true });
  const f = r.getResponseCode() === 200 && (JSON.parse(r.getContentText()).feeds || [])[0];
  return f ? { t: Date.parse(f.created_at), co2: num_(f.field1), temp: num_(f.field2), hum: num_(f.field3) } : { t: null, co2: null, temp: null, hum: null };
}

// ---------- rondas (las llama cadaDiezMinutos) ----------
function rondas_() {
  const props = PropertiesService.getScriptProperties();
  if (!planilla_().getSheetByName('Salud')) return;               // todavía no se corre "prepararPlanilla"
  try { rondaPrioridades_(); } catch (e) { console.error('prioridades', e); }
  const hora = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH');
  if (props.getProperty('ronda_hora') !== hora) { props.setProperty('ronda_hora', hora); try { revisarFuentes_(); } catch (e) { console.error('fuentes', e); } }
}
function revisarFuentes_() {
  const prueba = { 'calendario': () => eventos_(),
    'proyectos y fondos': () => { tabla_('proyectos', 'Proyectos', ['Estado', 'Nombre del Proyecto']); tabla_('proyectos', 'Fondos', ['Estado', 'Organismo', 'Fecha Límite', 'Proyecto Asignado']); },
    'finanzas': () => { categorias_(); const m = pestanaDelMes_(libro_('finanzas'), new Date()); if (!m) throw falla_('falta_mes', 'Falta la pestaña de ' + tituloMes_(new Date())); tabla_('finanzas', m.getName(), COL_FLUJO); },
    'registro fisico': () => tabla_('registro', 'Registro', ['Fecha', 'Tipo Entrenamiento']),
    'planillas': () => Object.keys(PESTANAS).forEach(p => tabla_('orbita', p)) };
  const r = Object.keys(prueba).map(k => { try { prueba[k](); return [k, true, '']; } catch (e) { return [k, false, e.message]; } });
  conCandado_(() => r.forEach(x => salud_(x[0], x[1], x[2])));
  const props = PropertiesService.getScriptProperties(), hoy = diaLocal_(Date.now());
  if (horaLocal_(Date.now()) >= 10 && props.getProperty('aviso_salud') !== hoy && saludTodas_().some(f => f.color === 'rojo')) {
    avisar_('Órbita necesita atención', 'Una fuente lleva más de 24 horas sin datos. Revisa Órbita.', 'warning');
    props.setProperty('aviso_salud', hoy);
  }
}
