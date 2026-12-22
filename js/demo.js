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

  function responder(accion, extra) {
    return new Promise((ok) => setTimeout(() => {
      if (accion === 'orden') return ok({ ok: true, enviada: Date.now(), demo: true });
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
          categorias: [{ nombre: 'Comida', monto: 38000, grupo: 'basico' }, { nombre: 'Supermercado', monto: 31500, grupo: 'basico' }, { nombre: 'Ocio', monto: 26000, grupo: 'ocio' }, { nombre: 'Transporte', monto: 18800, grupo: 'basico' }, { nombre: 'Salud', monto: 8000, grupo: 'basico' }],
          cuentas: [{ nombre: 'Básico', regla: 0.5, saldo: 40000 }, { nombre: 'Ocio', regla: 0.3, saldo: 12000 }, { nombre: 'Ahorro', regla: 0.2, saldo: 150000 }],
          historia: [{ mes: hace(2), ingresos: 200000, gastos: 90000 }, { mes: hace(1), ingresos: 230000, gastos: 195000 }, { mes: hace(0), ingresos: 250000, gastos: 142300 }],
          ultimos: [{ fecha: Date.now(), tipo: 'gasto', categoria: 'Comida', desc: 'Almuerzo', monto: 4500 }, { fecha: Date.now() - 864e5, tipo: 'ingreso', categoria: 'Otros', desc: 'Pago proyecto', monto: 100000 },
            { fecha: Date.now() - 2 * 864e5, tipo: 'movimiento_interno', categoria: 'Ahorro', desc: 'De ahorro a cuenta diaria', monto: 30000 }],
          consejos: ['Vas gastando Ocio más rápido que el mes: llevas 85% del tope y va el 87% del mes.', 'Vas ahorrando 43% de lo que entró: sobre tu meta del 20%.'] },
        proyectos: { ok: true,
          enCurso: [
            { nombre: 'Proyecto A', estado: 'En Desarrollo', disciplina: 'XR', paso: { texto: 'Postular a fondo regional', detalle: 'Pendiente de anexos', dias: 2, origen: 'fondo', enlace: 'https://example.com' } },
            { nombre: 'Proyecto B', estado: 'En Desarrollo', disciplina: 'VR', paso: { texto: 'Grabar video demo', dias: 6, origen: 'tuyo' } },
            { nombre: 'Proyecto C', estado: 'En Desarrollo', disciplina: 'Juego', paso: null },
            { nombre: 'Proyecto D', estado: 'Terminado', disciplina: 'VR', paso: null },
            { nombre: 'Proyecto E', estado: 'Pausa', disciplina: 'Mapping', paso: null }],
          ideas: [{ nombre: 'Idea 1', disciplina: 'Nuevos medios' }, { nombre: 'Idea 2', disciplina: 'VR' }],
          fondos: [{ organismo: 'Fondo regional', linea: 'Línea X', proyecto: 'Proyecto A', dias: 2, enlace: 'https://example.com' }, { organismo: 'Concurso nacional', proyecto: 'Proyecto B', dias: 23 }] },
        clima: { temp: 16.4, sensacion: 15.1, codigo: 2, viento: 14, max: 19, min: 9, lluvia: 10, t: Date.now() },
        eventos: [
          { titulo: 'Reunión de proyecto', inicio: en(42), fin: en(132), todoElDia: false, calendario: 'Personal' },
          { titulo: 'Running 5 km suave', inicio: en(240), fin: en(300), todoElDia: false, calendario: 'Personal' },
          { titulo: 'Certamen', inicio: en(60 * 26), fin: en(60 * 28), todoElDia: false, calendario: 'Universidad' },
        ],
        ...(COMPLETO ? {
          prioridades: { fecha: window.OrbitaDatos.claveDia(Date.now()), estado: 'revisado', generado_por: 'Claude', lista: [
            { texto: 'Enviar anexos del fondo regional', motivo: 'Cierra en 2 días y falta la carta de apoyo.' },
            { texto: 'Trotar 5 km suave', motivo: 'Es el entreno del calendario y no tienes dolor.' },
            { texto: 'Grabar el video demo del Proyecto B', motivo: 'Es su siguiente paso y vence en 6 días.' }] },
          deporte: { ultimo: { fecha: Date.now() - 2 * 864e5, tipo: 'Running', km: 6.2, rpe: 4, dolor: 0, zona: '' } },
        } : {}),
      });
    }, 350));
  }

  window.OrbitaDemo = { responder };
})();
