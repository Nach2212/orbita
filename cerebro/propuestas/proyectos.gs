/**
 * PROPUESTA (sin publicar): reemplaza proyectos_() de Code.gs y agrega dos funciones de apoyo.
 * - "Terminado" y "Pausa" salen de enCurso y van en listas aparte.
 * - Encuentra "⚡ Siguiente Paso (1 Acción)", "📅 Fecha Paso", "Disciplina / Contexto" y el hito
 *   del mes que sea, porque busca la columna por una parte del nombre.
 * Sigue siendo solo lectura. Se prueba con: node --test pruebas/*.test.js
 */

// Índice de la columna: primero el nombre exacto; si no, el único encabezado que lo contiene.
// Si hay dos candidatos devuelve undefined: mejor vacío que leer la columna equivocada.
function columnaQueContiene_(col, parte) {
  const q = normalizar_(parte);
  if (col[q] !== undefined) return col[q];
  const c = Object.keys(col).filter(k => k.indexOf(q) >= 0);
  return c.length === 1 ? col[c[0]] : undefined;
}

// Mismas reglas que grupoProyecto() de js/datos.js
function grupoProyecto_(estado) {
  const e = normalizar_(estado).replace(/^[^a-z]+/, '');   // "⏸️ Pausa" también es Pausa
  if (/^(terminad|finalizad|cerrad|completad|cancelad)/.test(e)) return 'terminados';
  if (/^(en_)?pausa/.test(e)) return 'pausa';
  if (/idea/.test(e)) return 'ideas';
  return 'enCurso';
}

function proyectos_() {
  if (!CONFIG.PROYECTOS_ID) return { ok: false, falta: 'falta PROYECTOS_ID en Config.gs' };
  const cache = CacheService.getScriptCache(), c = cache.get('proyectos');
  if (c) return JSON.parse(c);
  const ss = SpreadsheetApp.openById(CONFIG.PROYECTOS_ID);
  const fondos = fondosAbiertos_(ss);
  const hoja = ss.getSheetByName('Proyectos');
  if (!hoja) return { ok: false, falta: 'no encuentro la pestaña "Proyectos"' };
  const v = hoja.getDataRange().getValues(), e = encabezados_(v, ['Estado', 'Nombre del Proyecto']);
  if (!e) return { ok: false, falta: 'en "Proyectos" no encuentro las columnas Estado y Nombre del Proyecto' };

  const cPaso = columnaQueContiene_(e.col, 'Siguiente Paso'), cFecha = columnaQueContiene_(e.col, 'Fecha Paso');
  const cDisc = columnaQueContiene_(e.col, 'Disciplina'), cHito = columnaQueContiene_(e.col, 'Hito');
  const texto = (fila, i) => i === undefined ? '' : String(fila[i] || '').trim();
  const base = s => normalizar_(s).replace(/_/g, ' ');
  const out = { ok: true, enCurso: [], pausa: [], terminados: [], ideas: [], fondos: fondos.slice(0, 8) };

  for (let r = e.fila + 1; r < v.length; r++) {
    const fila = v[r], nombre = texto(fila, e.col.nombre_del_proyecto);
    if (!nombre) continue;
    const p = { nombre, estado: texto(fila, e.col.estado), disciplina: texto(fila, cDisc), hito: texto(fila, cHito), paso: null };
    const grupo = grupoProyecto_(p.estado);
    if (grupo === 'enCurso') {
      const manual = texto(fila, cPaso), fManual = cFecha === undefined ? null : fechaDe_(fila[cFecha]);
      const fondo = fondos.find(f => f.proyecto && (base(f.proyecto).indexOf(base(nombre)) >= 0 || base(nombre).indexOf(base(f.proyecto)) >= 0));
      if (manual) p.paso = { texto: manual, fecha: fManual, dias: fManual ? dias_(fManual) : null, origen: 'tuyo' };
      else if (fondo) p.paso = { texto: 'Postular a ' + fondo.organismo + (fondo.linea ? ' · ' + fondo.linea : ''), detalle: fondo.docs, fecha: fondo.fecha, dias: fondo.dias, enlace: fondo.enlace, origen: 'fondo' };
    }
    out[grupo].push(p);
  }
  out.enCurso.sort((a, b) => (a.paso && a.paso.fecha ? a.paso.fecha : 9e15) - (b.paso && b.paso.fecha ? b.paso.fecha : 9e15));
  cache.put('proyectos', JSON.stringify(out), 600);
  return out;
}
