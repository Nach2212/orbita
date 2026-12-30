// ÓRBITA · cambios al tiro: lo que tocas se ve de inmediato, encima de los datos que ya estaban.
// Guardar en Google toma unos segundos y volver a leer, otros más. Mientras tanto cada cambio vive aquí:
//   guardando → ok → absorbido (los datos nuevos ya lo traen) · error (vuelve atrás y lo dice) · deshaciendo → deshecho
// Un cambio solo se suelta cuando llegan datos PEDIDOS DESPUÉS de guardarlo y que ya lo muestran: así nada parpadea.
// Sin pantalla: se prueba con `node --test pruebas/*.test.js`.
(function (raiz) {
  const D = typeof module !== 'undefined' && module.exports ? require('./datos.js') : raiz.OrbitaDatos;
  const VENCE = 10 * 60e3, ERROR_VISIBLE = 10 * 60e3;
  const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const plano = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const buscar = (xs, campo, v) => (xs || []).find((x) => x[campo] === v);

  // ---------- plata ----------
  // Suma (o resta, signo -1) un movimiento a los totales del mes que ya están en pantalla.
  function sumar(d, m, signo) {
    const f = d.finanzas; if (!f || !f.ok) return;
    const hoy = D.claveDia(Date.now()), dia = D.claveDia(m.fecha || Date.now());
    if (dia.slice(0, 7) !== hoy.slice(0, 7)) return;
    f.ultimos = f.ultimos || [];
    if (signo > 0) f.ultimos.unshift({ fecha: m.fecha, tipo: m.tipo, categoria: m.categoria, desc: m.desc, monto: m.monto });
    else { const i = f.ultimos.findIndex((x) => x.monto === m.monto && x.tipo === m.tipo && x.desc === m.desc); if (i >= 0) f.ultimos.splice(i, 1); }
    if (m.tipo !== 'gasto' && m.tipo !== 'ingreso') return;
    const v = signo * m.monto, mes = (f.historia || [])[(f.historia || []).length - 1];
    if (m.tipo === 'ingreso') { f.ingresos += v; if (mes) mes.ingresos += v; }
    else {
      f.gastos += v; if (mes) mes.gastos += v;
      f.categorias = f.categorias || [];
      let c = f.categorias.find((x) => plano(x.nombre) === plano(m.categoria));
      if (!c && v > 0) f.categorias.push(c = { nombre: m.categoria, monto: 0 });
      if (c) { c.monto += v; const g = buscar(f.grupos, 'id', c.grupo); if (g) g.usado += v; }
      f.categorias = f.categorias.filter((x) => x.monto > 0).sort((a, b) => b.monto - a.monto);
      if (f.porDia) { const n = Number(dia.slice(8)), p = buscar(f.porDia, 'dia', n); if (p) p.gasto += v; else if (v > 0) { f.porDia.push({ dia: n, gasto: v }); f.porDia.sort((a, b) => a.dia - b.dia); } }
    }
    f.saldo = f.ingresos - f.gastos; f.ahorro = f.ingresos > 0 ? f.saldo / f.ingresos : 0;
  }
  const comoMovimiento = (x) => { const a = x.antes || {}, y = x.datos, tipo = y.tipo || a.tipo;
    return { fecha: a.fecha || (y.fecha ? Date.parse(y.fecha + 'T12:00:00') : x.creado), tipo, categoria: tipo === 'movimiento_interno' ? 'Movimiento interno' : y.categoria || a.categoria || '', desc: y.descripcion || a.comercio || '', monto: Number(y.monto || a.monto) || 0 }; };
  const quitarAviso = (d, huella) => { const m = d.movimientos; if (!m || !m.pendientes || !buscar(m.pendientes, 'huella', huella)) return false; m.pendientes = m.pendientes.filter((x) => x.huella !== huella); m.total = Math.max(0, (m.total || 1) - 1); return true; };
  const ponerAviso = (d, x) => { const m = d.movimientos; if (!m || !m.pendientes || buscar(m.pendientes, 'huella', x.antes.huella)) return false; m.pendientes.unshift(copia(x.antes)); m.total = (m.total || 0) + 1; return true; };

  // ---------- saldos que se mueven solos ----------
  // El cerebro responde cada cambio con los saldos ya calculados. Se muestra la respuesta más nueva que los datos todavía no traen.
  const saldosDe = (x) => (x.estado === 'deshecho' ? x.rd && x.rd.saldo : x.estado !== 'ok' ? null : x.accion === 'cuentas_saldo' ? { cuentas: x.datos.saldos, ultimo: null } : x.r && x.r.saldo);
  function ponerSaldos(d, xs) {
    const f = d.finanzas; if (!f || !f.cuentas) return;
    const x = xs.filter(saldosDe).sort((a, b) => b.en - a.en)[0]; if (!x) return;
    const s = saldosDe(x); f.cuentas.forEach((c) => { if (s.cuentas && c.nombre in s.cuentas) c.saldo = Number(s.cuentas[c.nombre]); });
    if (s.ultimo !== undefined) f.ultimoSaldo = copia(s.ultimo);
  }

  // ---------- cobros ----------
  const sumaCobros = (c) => { c.total = c.pendientes.filter((x) => !x._error).reduce((a, x) => a + (Number(x.monto) || 0), 0); };
  const quitarCobro = (d, id) => { const c = d.cobros; if (c && c.pendientes) { c.pendientes = c.pendientes.filter((x) => x.id !== id); sumaCobros(c); } };
  const ponerCobro = (d, cobro) => { const c = d.cobros; if (c && c.pendientes && !buscar(c.pendientes, 'id', cobro.id)) { c.pendientes.push(copia(cobro)); sumaCobros(c); } };

  // ---------- proyectos y fondos ----------
  const proyecto = (d, nombre) => { const p = d.proyectos || {}; return ['enCurso', 'pausa', 'terminados', 'ideas'].reduce((r, g) => r || buscar(p[g], 'nombre', nombre), null); };
  const ESTADO = { activo: 'Producción', pausa: 'Pausa', terminado: 'Terminado', idea: 'Idea' };
  const LISTA = { activo: 'enCurso', pausa: 'pausa', idea: 'ideas' };
  const mismoFondo = (a, b) => plano(a.organismo) === plano(b.organismo) && plano(a.linea) === plano(b.linea);
  const fondoEn = (d, f) => { const p = d.proyectos || {}, t = (p.fondosTodos || []).find((x) => mismoFondo(x, f)); return t ? (t.elegido ? 'postular' : 'decidir') : (p.fondosFuera || []).some((x) => mismoFondo(x, f)) ? 'no' : (p.fondosEnviados || []).some((x) => mismoFondo(x, f)) ? 'enviado' : null; };
  function moverFondo(d, antes, estado) {
    const p = d.proyectos; if (!p || !p.fondosTodos || !antes) return;
    p.fondosTodos = p.fondosTodos.filter((x) => !mismoFondo(x, antes)); p.fondosFuera = (p.fondosFuera || []).filter((x) => !mismoFondo(x, antes)); if (p.fondosEnviados) p.fondosEnviados = p.fondosEnviados.filter((x) => !mismoFondo(x, antes));
    const f = Object.assign(copia(antes), { elegido: estado === 'postular' });
    if (estado === 'no') p.fondosFuera.unshift(f); else if (estado === 'enviado') { f.estado = 'Esperando resultados'; (p.fondosEnviados = p.fondosEnviados || []).unshift(f); } else { p.fondosTodos.push(f); p.fondosTodos.sort((a, b) => (a.fecha || 9e15) - (b.fecha || 9e15)); }
  }
  const paso = (y) => (y.paso ? { texto: y.paso, fecha: y.fecha ? Date.parse(y.fecha + 'T00:00:00') : null, origen: 'tuyo' } : null);

  const GRUPO = { bici: 'cardio', nado: 'cardio' };
  // Por acción: pieza (qué fila marcar mientras se guarda), poner (el resultado), sacar (volver atrás algo que ya estaba en los datos),
  // listo (¿los datos nuevos ya lo traen?).
  const TIPOS = {
    mov_confirmar: { pieza: (d, x) => buscar((d.movimientos || {}).pendientes, 'huella', x.datos.huella),
      poner: (d, x) => { if (quitarAviso(d, x.datos.huella) && !x.yaEstaba) sumar(d, comoMovimiento(x), 1); }, sacar: (d, x) => { if (ponerAviso(d, x)) sumar(d, comoMovimiento(x), -1); },
      listo: (d, x) => !buscar((d.movimientos || {}).pendientes, 'huella', x.datos.huella) },
    mov_descartar: { pieza: (d, x) => buscar((d.movimientos || {}).pendientes, 'huella', x.datos.huella),
      poner: (d, x) => { quitarAviso(d, x.datos.huella); }, sacar: ponerAviso, listo: (d, x) => !buscar((d.movimientos || {}).pendientes, 'huella', x.datos.huella) },
    mov_manual: { nueva: (d, x) => { const f = d.finanzas; if (!f || !f.ok) return null; const m = comoMovimiento(x); (f.ultimos = f.ultimos || []).unshift(m); return m; },
      poner: (d, x) => sumar(d, comoMovimiento(x), 1), sacar: (d, x) => sumar(d, comoMovimiento(x), -1) },
    cobro_nuevo: { nueva: (d, x) => { const c = { id: x.id, fecha: x.creado, quien: x.datos.quien || '', descripcion: x.datos.descripcion || x.datos.quien, monto: Number(x.datos.monto) || 0, proyecto: x.datos.proyecto || '' };
        ponerCobro(d, c); return buscar((d.cobros || {}).pendientes, 'id', x.id); },
      poner: (d, x) => ponerCobro(d, { id: (x.r && x.r.id) || x.id, fecha: x.creado, quien: x.datos.quien || '', descripcion: x.datos.descripcion || x.datos.quien, monto: Number(x.datos.monto) || 0, proyecto: x.datos.proyecto || '' }),
      sacar: (d, x) => quitarCobro(d, (x.r && x.r.id) || x.id), listo: (d, x) => !x.r || !x.r.id || !!buscar((d.cobros || {}).pendientes, 'id', x.r.id) },
    cobro_pagado: { pieza: (d, x) => buscar((d.cobros || {}).pendientes, 'id', x.datos.id), poner: (d, x) => quitarCobro(d, x.datos.id), sacar: (d, x) => ponerCobro(d, x.antes), listo: (d, x) => !buscar((d.cobros || {}).pendientes, 'id', x.datos.id) },
    proyecto_estado: { alTiro: true, pieza: (d, x) => proyecto(d, x.datos.nombre), poner: (d, x) => { const p = proyecto(d, x.datos.nombre); if (p) p.estado = ESTADO[x.datos.estado]; },
      sacar: (d, x) => { const p = proyecto(d, x.datos.nombre); if (p) p.estado = x.antes.estado; }, listo: (d, x) => { const p = proyecto(d, x.datos.nombre); return !p || D.grupoProyecto(p.estado) === D.grupoProyecto(ESTADO[x.datos.estado]); } },
    proyecto_nuevo: { nueva: (d, x) => { TIPOS.proyecto_nuevo.poner(d, x); return proyecto(d, x.datos.nombre); },
      poner: (d, x) => { const p = d.proyectos, y = x.datos; if (!p || !p.ok || proyecto(d, y.nombre)) return; const k = LISTA[y.estado] || 'enCurso'; (p[k] = p[k] || []).push({ nombre: y.nombre, estado: ESTADO[y.estado], disciplina: y.disciplina || '', paso: y.estado === 'activo' ? paso(y) : null }); },
      sacar: (d, x) => { const p = d.proyectos || {}; ['enCurso', 'pausa', 'ideas'].forEach((k) => { if (p[k]) p[k] = p[k].filter((y) => y.nombre !== x.datos.nombre); }); }, listo: (d, x) => !!proyecto(d, x.datos.nombre) },
    proyecto_paso: { alTiro: true, pieza: (d, x) => proyecto(d, x.datos.nombre), poner: (d, x) => { const p = proyecto(d, x.datos.nombre); if (p) p.paso = paso(x.datos); },
      sacar: (d, x) => { const p = proyecto(d, x.datos.nombre); if (p) p.paso = copia(x.antes.paso); }, listo: (d, x) => { const p = proyecto(d, x.datos.nombre); return !p || plano(p.paso && p.paso.origen === 'tuyo' ? p.paso.texto : '') === plano(x.datos.paso); } },
    fondo_estado: { alTiro: true, pieza: (d, x) => { const p = d.proyectos || {}; return (p.fondosTodos || []).concat(p.fondosFuera || [], p.fondosEnviados || []).find((f) => mismoFondo(f, x.datos)); }, poner: (d, x) => moverFondo(d, x.antes, x.datos.estado),
      sacar: (d, x) => moverFondo(d, x.antes, x.antes.elegido ? 'postular' : x.antes._fuera ? 'no' : 'decidir'), listo: (d, x) => fondoEn(d, x.datos) === x.datos.estado },
    cuentas_saldo: { alTiro: true, pieza: (d) => d.finanzas, poner: (d, x) => ((d.finanzas || {}).cuentas || []).forEach((c) => { if (c.nombre in x.datos.saldos) { c.saldo = Number(x.datos.saldos[c.nombre]); c.fecha = x.creado; } }),
      sacar: (d, x) => ((d.finanzas || {}).cuentas || []).forEach((c) => { const a = buscar(x.antes, 'nombre', c.nombre); if (a) Object.assign(c, a); }),
      listo: (d, x) => ((d.finanzas || {}).cuentas || []).every((c) => !(c.nombre in x.datos.saldos) || c.saldo === Number(x.datos.saldos[c.nombre])) },
    saldo_repartir: { pieza: (d) => (d.finanzas || {}).ultimoSaldo, poner() {} },
    // un entreno que el reloj no registró: queda hecho en la semana y aparece abajo para anotar cómo se sintió
    entreno_nuevo: { pieza: (d, x) => (((d.deporte || {}).semana || {}).entrenos || []).find((e) => e.inicio === Date.parse(x.datos.inicio)),
      poner: (d, x) => { const p = d.deporte, s = p && p.semana, e = TIPOS.entreno_nuevo.pieza(d, x); if (!e || buscar(p.ultimos, 'huella', x.datos.huella)) return;
        if (e.estado !== 'hecho') { e.estado = 'hecho'; s.hechos++; }
        (p.ultimos = p.ultimos || []).unshift({ huella: x.datos.huella, fecha: e.inicio, tipo: x.datos.tipo, grupo: GRUPO[e.deporte] || e.deporte, km: Number(x.datos.km) || 0, min: Number(x.datos.min) || 0, falta: true }); },
      listo: (d, x) => !!buscar((d.deporte || {}).ultimos, 'huella', x.datos.huella) },
    entreno_completar: { pieza: (d, x) => buscar((d.deporte || {}).ultimos, 'huella', x.datos.huella), poner: (d, x) => { const e = buscar((d.deporte || {}).ultimos, 'huella', x.datos.huella); const dep = x.datos.deporte;
        if (e) Object.assign(e, { falta: false, rpe: Number(x.datos.rpe), dolor: Number(x.datos.dolor), zona: x.datos.zona }, dep && D.deporteDe(e.tipo) !== dep ? { tipo: dep === 'bici' ? 'Ciclismo' : 'Natación', grupo: 'cardio' } : {}); },
      listo: (d, x) => { const e = buscar((d.deporte || {}).ultimos, 'huella', x.datos.huella); return !e || !e.falta; } },
  };

  // Mantención: "Listo" parte de cero; "Ajustar" corrige lo que lleva y cada cuánto toca.
  const cuidado = (d, id) => ((d.deporte || {}).equipo || []).reduce((r, e) => r || buscar(e.cuidados, 'id', id), null);
  const volver = (d, x) => { const c = cuidado(d, x.datos.id); if (c && x.antes) Object.assign(c, copia(x.antes)); };
  TIPOS.equipo_hecho = { alTiro: true, pieza: (d, x) => cuidado(d, x.datos.id), poner: (d, x) => { const c = cuidado(d, x.datos.id); if (c) Object.assign(c, { lleva: 0, toca: false, aplazado: null, hecho: x.creado }); }, sacar: volver,
    listo: (d, x) => { const c = cuidado(d, x.datos.id); return !c || c.hecho > ((x.antes || {}).hecho || 0); } };
  TIPOS.equipo_aplazar = { alTiro: true, pieza: (d, x) => cuidado(d, x.datos.id), poner: (d, x) => { const c = cuidado(d, x.datos.id); if (c) c.aplazado = x.creado + (c.dias || 7) * 864e5; }, sacar: volver, listo: (d, x) => { const c = cuidado(d, x.datos.id); return !c || !!c.aplazado || !c.toca; } };
  TIPOS.equipo_ajustar = { alTiro: true, pieza: (d, x) => cuidado(d, x.datos.id), sacar: volver,
    poner: (d, x) => { const c = cuidado(d, x.datos.id), y = x.datos; if (!c) return; if (y.lleva != null) c.lleva = Number(y.lleva); c.cada = Number(y.cada); c.aplazado = null; c.toca = c.lleva != null && c.lleva >= c.cada; },
    listo: (d, x) => { const c = cuidado(d, x.datos.id), y = x.datos; return !c || (c.cada === Number(y.cada) && (y.lleva == null || c.lleva !== (x.antes || {}).lleva)); } };

  function crearLista() {
    let xs = [], n = 0;
    const clave = (accion, y) => [/^mov_(con|des)/.test(accion) ? 'mov' : accion.split('_')[0], y.huella || y.id || y.cambio || y.nombre || (y.organismo ? y.organismo + '|' + y.linea : '')].join(':');

    // Devuelve null si eso mismo ya se está guardando: el segundo toque no hace nada.
    function crear(accion, datos, antes, ahora = Date.now()) {
      const k = clave(accion, datos), fila = !/:$/.test(k);
      if (fila && xs.some((x) => x.clave === k && (x.estado === 'guardando' || x.estado === 'deshaciendo'))) return null;
      if (fila) xs = xs.filter((x) => !(x.clave === k && x.estado === 'error'));
      const x = { id: 'cambio_' + ahora + '_' + ++n, clave: k, accion, datos: copia(datos), antes: copia(antes), estado: 'guardando', creado: ahora };
      xs.push(x); return x;
    }
    const ok = (x, r, ahora = Date.now()) => { x.estado = 'ok'; x.r = r || {}; x.yaEstaba = !!(r && r.yaEstaba); x.en = ahora; x.cambio = r && r.cambio; };
    const falla = (x, mensaje, ahora = Date.now()) => { x.estado = 'error'; x.mensaje = mensaje; x.en = ahora; };
    const quitar = (id) => { xs = xs.filter((x) => x.id !== id); };
    const buscarCambio = (cambio) => xs.find((x) => x.cambio === cambio && (x.estado === 'ok' || x.estado === 'absorbido'));
    const deshacer = (x) => { x.previo = x.estado; x.estado = 'deshaciendo'; };
    const deshecho = (x, r, ahora = Date.now()) => { x.estado = 'deshecho'; x.rd = r || {}; x.en = ahora; };
    const noDeshecho = (x) => { x.estado = x.previo; };

    // Los datos tal como llegaron + lo que todavía no traen. pedidoEn = cuándo se pidieron.
    function aplicar(crudo, op = {}) {
      if (!crudo || !xs.length) return crudo;
      const d = copia(crudo);
      xs.forEach((x) => {
        const T = TIPOS[x.accion]; if (!T) return;
        const yaEstabaEnDatos = x.previo === 'absorbido';
        if (x.estado === 'ok') return T.poner(d, x);
        if (op.soloFirmes) { if (x.estado === 'deshecho' && yaEstabaEnDatos && T.sacar) T.sacar(d, x); return; }
        if (x.estado === 'guardando' || x.estado === 'error') {
          const mal = x.estado === 'error';
          if (T.alTiro && !mal) T.poner(d, x);
          const f = T.nueva ? T.nueva(d, x) : T.pieza(d, x);
          if (f) { f._cambio = x.id; if (mal) f._error = x.mensaje; else f._guardando = 'Guardando…'; }
          if (T.nueva && d.cobros && d.cobros.pendientes) sumaCobros(d.cobros);
        } else if (x.estado === 'deshaciendo' || x.estado === 'deshecho') {
          if (yaEstabaEnDatos && T.sacar) T.sacar(d, x);
          if (x.estado === 'deshaciendo' && T.pieza) { const f = T.pieza(d, x); if (f) f._guardando = 'Deshaciendo…'; }
        }
      });
      ponerSaldos(d, xs);
      xs.forEach((x) => { if (!op.soloFirmes && x.accion === 'cuentas_saldo' && x.estado === 'guardando') TIPOS.cuentas_saldo.poner(d, x); });
      return d;
    }
    // Llegaron datos: se sueltan los cambios que ya vienen incluidos.
    function llego(crudo, pedidoEn, ahora = Date.now()) {
      xs = xs.filter((x) => {
        const T = TIPOS[x.accion] || {};
        if (x.estado === 'error') return ahora - x.en < ERROR_VISIBLE;
        if (x.estado === 'ok' && pedidoEn > x.en && (!T.listo || T.listo(crudo, x) || ahora - x.en > VENCE)) x.estado = 'absorbido';
        if (x.estado === 'deshecho' && pedidoEn > x.en) return false;
        return !(x.estado === 'absorbido' && ahora - x.en > 864e5);
      });
    }
    // Datos pedidos antes o durante un guardado: pueden traer la mitad vieja. No se usan; después de guardar se piden de nuevo.
    const solapa = (pedidoEn) => xs.some((x) => x.estado === 'guardando' || x.estado === 'deshaciendo' || ((x.estado === 'ok' || x.estado === 'deshecho') && x.en >= pedidoEn));
    const guardando = () => xs.filter((x) => x.estado === 'guardando' || x.estado === 'deshaciendo').length;
    const cambio = (id) => xs.find((x) => x.id === id);
    return { crear, ok, falla, quitar, buscarCambio, deshacer, deshecho, noDeshecho, aplicar, llego, solapa, guardando, cambio };
  }

  // La fila que se está por cambiar, tal como se ve ahora (sirve para volver atrás).
  function antesDe(d, accion, y) {
    if (accion === 'cuentas_saldo') return ((d && d.finanzas || {}).cuentas || []).map((c) => ({ nombre: c.nombre, saldo: c.saldo, fecha: c.fecha }));
    const T = TIPOS[accion], f = T && T.pieza && d ? T.pieza(d, { datos: y }) : null, a = copia(f);
    if (a) { delete a._error; delete a._guardando; delete a._cambio; if (accion === 'fondo_estado') a._fuera = fondoEn(d, y) === 'no'; }
    return a;
  }
  // Avisos del banco que ya resolviste desde la notificación del celular, después de pedidos estos datos.
  function sinRevisados(d, revisados, pedidoEn) {
    const xs = (revisados || []).filter((r) => r.t > (pedidoEn || 0));
    if (!d || !xs.length) return d;
    const c = copia(d); xs.forEach((r) => quitarAviso(c, r.huella)); return c;
  }

  const api = { crearLista, antesDe, sinRevisados };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.OrbitaCambios = Object.assign(crearLista(), { antesDe, sinRevisados });
})(typeof window !== 'undefined' ? window : globalThis);
