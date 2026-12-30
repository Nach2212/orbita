// ÓRBITA · modo demo: datos inventados para probar la app sin cerebro ni login.
// ?demo=1        lo que manda hoy el cerebro publicado
// ?demo=completo además lo que mandará después (prioridades del día y último entreno)
(function () {
  const COMPLETO = new URLSearchParams(location.search).get('demo') === 'completo';
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const hace = (n) => { const f = new Date(); f.setDate(1); f.setMonth(f.getMonth() - n); return MESES[f.getMonth()].slice(0, 3).toLowerCase() + ' ' + String(f.getFullYear()).slice(2); };
  function serie24h() {
    const ahora = Date.now(), pts = [];
    for (let t = ahora - 24 * 3600e3; t <= ahora; t += 300e3) {
      const h = new Date(t).getHours() + new Date(t).getMinutes() / 60;
      // de noche con la puerta cerrada sube; en la mañana se ventila
      let co2 = 620 + 180 * Math.sin((h - 9) / 24 * Math.PI * 2);
      if (h >= 0 && h < 8) co2 = 700 + h * 95;
      if (h >= 8 && h < 9) co2 = 1460 - (h - 8) * 820;
      if (h >= 18) co2 += (h - 18) * 60;
      co2 += Math.sin(t / 7e5) * 25;
      if (t > ahora - 14 * 3600e3 && t < ahora - 13.3 * 3600e3) continue;   // un corte de WiFi: hueco
      pts.push({ t, co2: Math.round(co2), temp: Math.round((21.5 + Math.sin((h - 15) / 24 * Math.PI * 2) * 2) * 10) / 10, hum: Math.round(52 + Math.sin(h / 4) * 6) });
    }
    return pts;
  }

  // ---------- demo=completo: lo que mandará el cerebro nuevo. Las acciones cambian estos datos inventados. ----------
  const DIA = 864e5, T0 = Date.now(), lunes = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); })();
  const S = {
    movs: [{ huella: 'm1', fecha: T0 - 3600e3, cuenta: 'mercado_pago', tipo: 'gasto', monto: 4500, comercio: 'Café Central', texto: 'Pagaste $4.500 en Café Central', categoria: 'Comida', estado: 'por_revisar' },
      { huella: 'm2', fecha: T0 - 5 * 3600e3, cuenta: 'bice', tipo: 'movimiento_interno', monto: 30000, comercio: '', texto: '', categoria: '', estado: 'por_revisar', cuenta_origen: 'mercado_pago', cuenta_destino: 'bice' },
      { huella: 'm3', fecha: T0 - DIA, cuenta: 'bice', tipo: '', monto: null, comercio: '', texto: 'Tienes una novedad en tu tarjeta', categoria: '', estado: 'sin_clasificar' }],
    cobros: [{ id: 'c1', fecha: T0 - 41 * DIA, quien: 'Productora Norte', descripcion: 'Mapping fachada', monto: 180000, proyecto: 'Proyecto E' }, { id: 'c2', fecha: T0 - 6 * DIA, quien: '', descripcion: 'Taller VR', monto: 60000, proyecto: '' }],
    entrenos: [{ huella: 'e1', fecha: T0 - 2 * 3600e3, tipo: 'Running', grupo: 'trote', km: 6.2, min: 33, falta: true }, { fecha: T0 - 2 * DIA, tipo: 'Calistenia', grupo: 'fuerza', km: 0, min: 42, rpe: 6, dolor: 0, zona: '' }, { fecha: T0 - 5 * DIA, tipo: 'Running', grupo: 'trote', km: 13.6, min: 74, rpe: 5, dolor: 2, zona: 'Fascitis plantar / Pie' }],
    equipo: [{ equipo: 'Bici', deporte: 'bici', km: 203.4, cuidados: [{ id: 'bici_aceite', cuidado: 'Aceitar la cadena', cada: 200, unidad: 'km', lleva: 203.4, hecho: T0 - 23 * DIA, toca: true, dias: 3, como: 'Limpia la cadena con un paño, ponle lubricante de bici (no WD-40) y seca lo que sobre. Si se mojó, hazlo antes.' },
        { id: 'bici_ruedas', cuidado: 'Aire de las ruedas', cada: 7, unidad: 'días', lleva: 3, hecho: T0 - 3 * DIA, toca: false, dias: 3, como: 'Ínflalas dentro del rango que dice el costado de la rueda y mira que no tengan cortes ni vidrios.' }] },
      { equipo: 'Zapatillas', deporte: 'trote', km: 540, cuidados: [{ id: 'zapatillas_cambio', cuidado: 'Cambiarlas', cada: 500, unidad: 'km', lleva: 512, hecho: null, toca: true, dias: 30, boton: 'Ya las cambié', como: 'Suelen durar entre 500 y 800 km. Si la suela sigue buena, puedes seguir con ellas.' }] }],
    estados: {}, debes: 15000, cambios: [], pasos: {}, fondos: {}, saldos: {},
  };
  function actuar(accion, d) {
    const falla = (m) => ({ ok: false, error: 'demo', detalle: m }), copia = JSON.stringify({ ...S, cambios: undefined });
    let que = '';
    if (accion === 'deshacer') { const c = S.cambios.find((x) => x.id === d.id); Object.assign(S, JSON.parse(c.copia)); c.deshecho = true; c.sePuede = false; return { ok: true }; }
    if (accion === 'mov_confirmar') { const m = S.movs.find((x) => x.huella === d.huella), tipo = d.tipo || m.tipo; if (tipo !== 'movimiento_interno' && !(d.categoria || m.categoria)) return falla('Elige una categoría.'); if (!(d.monto || m.monto)) return falla('El monto tiene que ser un número mayor que cero.'); S.movs = S.movs.filter((x) => x !== m); if (tipo === 'movimiento_interno') S.debes += m.monto; que = m.comercio || 'Movimiento'; }
    if (accion === 'mov_descartar') { S.movs = S.movs.filter((x) => x.huella !== d.huella); que = 'Aviso'; }
    if (accion === 'mov_manual') { if (!d.monto) return falla('El monto tiene que ser un número mayor que cero.'); if (d.tipo !== 'movimiento_interno' && !d.categoria) return falla('Elige una categoría.'); que = d.descripcion || 'Movimiento'; }
    if (accion === 'cobro_nuevo') { if (!d.monto) return falla('El monto tiene que ser un número mayor que cero.'); S.cobros.push({ id: 'c' + Date.now(), fecha: Date.now(), quien: d.quien, descripcion: d.descripcion, monto: Number(d.monto), proyecto: d.proyecto }); que = d.quien || d.descripcion; }
    if (accion === 'cobro_pagado') { que = S.cobros.find((x) => x.id === d.id).descripcion; S.cobros = S.cobros.filter((x) => x.id !== d.id); }
    if (accion === 'proyecto_estado') { S.estados[d.nombre] = { activo: 'Producción', pausa: 'Pausa', terminado: 'Terminado' }[d.estado]; que = d.nombre; }
    if (accion === 'proyecto_paso') { S.pasos[d.nombre] = d.paso ? { texto: d.paso, fecha: d.fecha ? Date.parse(d.fecha + 'T00:00:00') : null, origen: 'tuyo' } : null; que = d.nombre; }
    if (accion === 'fondo_estado') { S.fondos[d.organismo] = d.estado; que = d.organismo; }
    if (accion === 'cuentas_saldo') { Object.assign(S.saldos, d.saldos); que = Object.keys(d.saldos).join(', '); }
    if (accion === 'entreno_completar') { if (!d.rpe) return falla('El esfuerzo va de 1 a 10.'); if (d.dolor === '') return falla('El dolor va de 0 a 10.'); const e = S.entrenos.find((x) => x.huella === d.huella); Object.assign(e, { rpe: Number(d.rpe), dolor: Number(d.dolor), zona: d.zona, grupo: d.grupo, falta: false }); que = e.tipo; }
    if (/^equipo_/.test(accion)) { const c = S.equipo.flatMap((e) => e.cuidados).find((x) => x.id === d.id); if (accion === 'equipo_hecho') { c.lleva = 0; c.hecho = Date.now(); } else if (accion === 'equipo_ajustar') { if (d.lleva != null) c.lleva = Number(d.lleva); c.cada = Number(d.cada); } c.aplazado = accion === 'equipo_aplazar' ? Date.now() + c.dias * DIA : null; c.toca = c.lleva != null && c.lleva >= c.cada; que = c.cuidado; }
    const id = 'x' + Date.now(); S.cambios.unshift({ id, fecha: Date.now(), quien: 'orbita', accion: accion.replace('_', ' '), detalle: que, deshecho: false, sePuede: true, copia });
    return { ok: true, cambio: id };
  }

  function fondosDemo() {
    const xs = [['Fondo regional', 'Línea X', 'Proyecto A', 2], ['Concurso nacional', '', 'Proyecto B', 23], ['Festival inmersivo', 'Obra VR', 'Proyecto F', 41]].map(([organismo, linea, proyecto, n]) => ({ organismo, linea, proyecto, fecha: T0 + n * DIA, dias: n, enlace: 'https://example.com', elegido: (S.fondos[organismo] || (n === 2 ? 'postular' : '')) === 'postular' }));
    return { fondosTodos: xs.filter((f) => S.fondos[f.organismo] !== 'no'), fondosFuera: xs.filter((f) => S.fondos[f.organismo] === 'no') };
  }

  function responder(accion, extra) {
    return new Promise((ok) => setTimeout(() => {
      if (accion === 'orden') return ok({ ok: true, enviada: Date.now(), demo: true });
      if (accion !== 'todo') return ok(COMPLETO ? actuar(accion, extra.datos) : { ok: false, error: 'accion_desconocida' });
      const serie = serie24h(), u = serie[serie.length - 1];
      const hoy = new Date(); hoy.setSeconds(0, 0);
      const en = (min) => hoy.getTime() + min * 60e3;
      ok({
        ok: true, ahora: Date.now(), demo: true,
        aparatos: [{
          id: 'kpler', nombre: 'K-PLER', lugar: 'Pieza', mide: ['co2', 'temp', 'hum'],
          acciones: [{ id: 'fiesta', nombre: 'Fiesta' }, { id: 'parar', nombre: 'Parar' }, { id: 'clima', nombre: 'Mostrar clima' }, { id: 'calibrar_co2', nombre: 'Calibrar CO2' }],
          ultimo: { t: Date.now() - 50e3, co2: u.co2, temp: u.temp, hum: u.hum, nivel: u.co2 >= 1200 ? 2 : u.co2 >= 800 ? 1 : 0 },
          serie,
          noche: { prom: 1060, max: 1460, minutosSobre1000: 214, nota: 4, enCurso: new Date().getHours() < 8 },
          calibrar: false,
        }],
        finanzas: { ok: true, mes: MESES[hoy.getMonth()] + ' ' + hoy.getFullYear(), dia: hoy.getDate(), diasMes: new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate(), ingresos: 250000, gastos: 142300, saldo: 107700, ahorro: 0.43,
          grupos: [{ id: 'basico', nombre: 'Básico', fijo: true, regla: null, tope: 51353, usado: 38300, topeSemana: 12838, usadoSemana: 9100 }, { id: 'ocio', nombre: 'Ocio', fijo: true, regla: null, tope: 20541, usado: 16000, topeSemana: 5135, usadoSemana: 6200 }, { id: 'lab', nombre: 'Lab', fijo: true, regla: null, tope: 10270, usado: 4000, topeSemana: 2568, usadoSemana: 0 }],
          porDia: [[1, 12000], [3, 18800], [5, 9500], [8, 31500], [11, 8000], [14, 26000], [17, 20000], [20, 16500]].filter(([x]) => x <= hoy.getDate()).map(([dia, gasto]) => ({ dia, gasto })),
          categorias: [{ nombre: 'Comida', monto: 38000, grupo: 'basico' }, { nombre: 'Supermercado', monto: 31500, grupo: 'basico' }, { nombre: 'Ocio', monto: 26000, grupo: 'ocio' }, { nombre: 'Transporte', monto: 18800, grupo: 'basico' }, { nombre: 'Salud', monto: 8000, grupo: 'basico' }],
          cuentas: [{ nombre: 'Básico', regla: 0.5, saldo: 40000 }, { nombre: 'Ocio', regla: 0.3, saldo: 12000 }, { nombre: 'Ahorro', regla: 0.2, saldo: 150000 }].map((c) => ({ ...c, saldo: c.nombre in S.saldos ? S.saldos[c.nombre] : c.saldo, fecha: COMPLETO ? T0 - DIA : null })),
          historia: [{ mes: hace(2), ingresos: 200000, gastos: 90000 }, { mes: hace(1), ingresos: 230000, gastos: 195000 }, { mes: hace(0), ingresos: 250000, gastos: 142300 }],
          ultimos: [{ fecha: Date.now(), tipo: 'gasto', categoria: 'Comida', desc: 'Almuerzo', monto: 4500 }, { fecha: Date.now() - 864e5, tipo: 'ingreso', categoria: 'Otros', desc: 'Pago proyecto', monto: 100000 },
            { fecha: Date.now() - 2 * 864e5, tipo: 'movimiento_interno', categoria: 'Ahorro', desc: 'De ahorro a cuenta diaria', monto: 30000 }],
          consejos: ['Vas gastando Ocio más rápido que el mes: llevas 85% del tope y va el 87% del mes.', 'Vas ahorrando 43% de lo que entró: sobre tu meta del 20%.'] },
        proyectos: { ok: true,
          enCurso: [
            { nombre: 'Proyecto A', estado: 'En Desarrollo', disciplina: 'XR', paso: { texto: 'Postular a fondo regional', detalle: 'Pendiente de anexos', dias: 2, origen: 'fondo', enlace: 'https://example.com' } },
            { nombre: 'Proyecto B, obra de teatro (con nombre largo)', estado: 'Postproducción', disciplina: 'VR', paso: { texto: 'Grabar video demo', dias: 6, origen: 'tuyo' } },
            { nombre: 'Proyecto C', estado: 'En Desarrollo', disciplina: 'Juego', paso: null },
            { nombre: 'Proyecto F', estado: 'Producción', disciplina: 'VR', paso: { texto: 'Cerrar el guion', fecha: T0 - 9 * DIA, dias: -9, origen: 'tuyo' } },
            { nombre: 'Proyecto D', estado: 'Terminado', disciplina: 'VR', paso: null },
            { nombre: 'Proyecto E', estado: 'Pausa', disciplina: 'Mapping', paso: null }].map((x) => ({ ...x, estado: S.estados[x.nombre] || x.estado, paso: x.nombre in S.pasos ? S.pasos[x.nombre] : x.paso })),
          ideas: [{ nombre: 'Idea 1', disciplina: 'Nuevos medios' }, { nombre: 'Idea 2', disciplina: 'VR' }],
          fondos: [{ organismo: 'Fondo regional', linea: 'Línea X', proyecto: 'Proyecto A', dias: 2, enlace: 'https://example.com' }, { organismo: 'Concurso nacional', proyecto: 'Proyecto B', dias: 23 }], ...(COMPLETO ? fondosDemo() : {}) },
        clima: { temp: 16.4, sensacion: 15.1, codigo: 2, viento: 14, max: 19, min: 9, lluvia: 10, t: Date.now() },
        eventos: [
          { titulo: 'Reunión de proyecto', inicio: en(42), fin: en(132), todoElDia: false, calendario: 'Personal' },
          { titulo: 'Running 5 km suave', inicio: en(240), fin: en(300), todoElDia: false, calendario: 'Personal' },
          { titulo: 'Certamen', inicio: en(60 * 26), fin: en(60 * 28), todoElDia: false, calendario: 'Universidad' },
        ],
        ...(COMPLETO ? {
          puede: ['cuentas_saldo', 'proyecto_paso', 'fondo_estado'],   // el demo no mueve saldos solo
          prioridades: { fecha: window.OrbitaDatos.claveDia(Date.now()), estado: 'revisado', generado_por: 'Claude', lista: [
            { texto: 'Enviar anexos del fondo regional', motivo: 'Cierra en 2 días y falta la carta de apoyo.' },
            { texto: 'Trotar 5 km suave', motivo: 'Es el entreno del calendario y no tienes dolor.' },
            { texto: 'Grabar el video demo del Proyecto B', motivo: 'Es su siguiente paso y vence en 6 días.' }] },
          deporte: { ok: true, meta: 'Carrera de prueba', ultimo: S.entrenos.find((x) => !x.falta), ultimos: S.entrenos, equipo: S.equipo, zonas: ['Ninguna', 'Fascitis plantar / Pie', 'Fatiga muscular normal de entreno'], semanas: [6.2, 19.8, 24, 11, 15.5, 9, 18, 12].map((k, i) => ({ desde: lunes - i * 7 * DIA, km: k })) },
          movimientos: { ok: true, total: S.movs.length, debes: S.debes, categorias: ['Comida', 'Supermercado', 'Transporte', 'Ocio', 'Otros'], pendientes: S.movs },
          cobros: { ok: true, usado: true, total: S.cobros.reduce((a, c) => a + c.monto, 0), pendientes: S.cobros },
          salud: [{ fuente: 'calendario', ultima: Date.now() - 9e5, color: 'verde', detalle: '' }, { fuente: 'celular', ultima: Date.now() - 5 * 3600e3, color: 'amarillo', detalle: '' }, { fuente: 'avisos del banco', ultima: null, color: 'rojo', detalle: 'Falta activar "Leer notificaciones" en el celular' }],
          cambios: S.cambios,
        } : {}),
      });
    }, 350));
  }

  window.OrbitaDemo = { responder };
})();
