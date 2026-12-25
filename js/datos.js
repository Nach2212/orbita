// ÓRBITA · reglas sobre los datos (sin pantalla): fechas, proyectos, plazos, entreno y prioridades.
// No toca el DOM: se prueba con `node --test pruebas/*.test.js`.
(function (raiz) {
  const ZONA = 'America/Santiago';
  const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });

  // ---------- fechas: días de calendario en Chile, no bloques de 24 h ----------
  const claveDia = (ms) => fmtDia.format(new Date(ms));              // "2026-12-22"
  const numeroDia = (ms) => Date.parse(claveDia(ms) + 'T00:00:00Z') / 864e5;
  const diasHasta = (ms, ahora = Date.now()) => numeroDia(ms) - numeroDia(ahora);
  // Con fecha se recalcula aquí (los datos guardados pueden ser de ayer); si no viene, sirve lo que mandó el cerebro.
  const diasDe = (x, ahora) => (x && x.fecha ? diasHasta(x.fecha, ahora) : x && x.dias != null ? x.dias : null);

  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fechaCorta = (ms) => { const [, m, d] = claveDia(ms).split('-'); return Number(d) + ' ' + MES[m - 1]; };   // "12 nov"
  // Nada "vence" en un proyecto activo: lo que pasó es que un paso tenía fecha y ya pasó.
  function textoPaso(p, ahora) {
    const n = diasDe(p, ahora);
    if (n == null) return '';
    if (n < 0) return p.fecha ? 'Lo tenías para el ' + fechaCorta(p.fecha) : 'Lo tenías para hace ' + -n + (n === -1 ? ' día' : ' días');
    return n === 0 ? 'Para hoy' : n === 1 ? 'Para mañana' : p.fecha ? 'Para el ' + fechaCorta(p.fecha) + ', ' + textoDias(n) : 'Para ' + textoDias(n);
  }

  function textoDias(dias) {
    if (dias == null) return '';
    if (dias < 0) return dias === -1 ? 'ayer' : 'hace ' + -dias + ' días';
    return dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : 'en ' + dias + ' días';
  }

  // ---------- proyectos ----------
  // El cerebro publicado manda como "en curso" todo lo que no sea Idea, así que se separa aquí por Estado.
  function grupoProyecto(estado) {
    const e = String(estado || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^[^a-z]+/, '').trim();   // "⏸️ Pausa" también es Pausa
    if (/^(terminad|finalizad|cerrad|completad|cancelad)/.test(e)) return 'terminados';
    if (/^(en )?pausa/.test(e)) return 'pausa';
    if (/idea/.test(e)) return 'ideas';
    return 'activos';
  }

  function separarProyectos(p, ahora) {
    const g = { activos: [], pausa: [], terminados: [], ideas: [] };
    const vistos = new Set();
    [].concat(p.enCurso || [], p.pausa || [], p.terminados || [], p.ideas || []).forEach((x) => {
      if (vistos.has(x)) return;
      vistos.add(x);
      g[(p.ideas || []).includes(x) ? 'ideas' : grupoProyecto(x.estado)].push(x);
    });
    const orden = (x) => { const d = x.paso ? diasDe(x.paso, ahora) : null; return d != null ? d : x.paso ? 1e6 : 1e7; };
    g.activos.sort((a, b) => orden(a) - orden(b));
    return g;
  }

  // ---------- plazos: fondos por cerrar + pasos propios con fecha ----------
  function plazos(p, ahora) {
    if (!p || !p.ok) return [];
    const pasos = separarProyectos(p, ahora).activos
      .filter((x) => x.paso && x.paso.origen !== 'fondo' && diasDe(x.paso, ahora) != null)
      .map((x) => ({ texto: x.paso.texto, detalle: x.nombre, dias: diasDe(x.paso, ahora), fecha: x.paso.fecha, propio: true, enlace: x.paso.enlace, accion: x.paso.texto }));
    const fs = (p.fondosTodos || p.fondos || [])
      .map((f) => ({ texto: f.organismo, detalle: [f.linea, f.proyecto].filter(Boolean).join(', '), dias: diasDe(f, ahora), enlace: f.enlace, accion: 'Postular a ' + f.organismo }))
      .filter((f) => f.dias != null && f.dias >= 0);
    return pasos.concat(fs).sort((a, b) => a.dias - b.dias);
  }
  // En Hoy: lo de las próximas dos semanas (máx. 4). Si no hay nada tan cerca, al menos el siguiente.
  function plazosCercanos(p, ahora) {
    const todos = plazos(p, ahora), cerca = todos.filter((x) => x.dias <= 14).slice(0, 4);
    return cerca.length ? cerca : todos.slice(0, 1);
  }

  const proximos = (p, ahora) => plazos(p, ahora).filter((x) => x.dias >= 0);
  // Pasos propios cuya fecha ya pasó: no son plazos perdidos, solo piden fecha nueva.
  const pasosPasados = (p, ahora) => plazos(p, ahora).filter((x) => x.dias < 0);

  // ---------- agenda ----------
  const ENTRENO = /\bentren|\btrot(e|ar)|\brunning|\bcorrer\b|calisten|\bgym\b|gimnasio|\bpesas\b|handstand|\bnataci|\bnad(o|ar)\b|\bpiscina|\bciclismo|\bbici(cleta)?\b|\btriatl/i;
  const esEntreno = (e) => ENTRENO.test(e.titulo || '');

  function agenda(eventos, ahora = Date.now()) {
    const vivos = (eventos || []).filter((e) => e.fin > ahora)
      .sort((a, b) => (a.todoElDia ? 0 : 1) - (b.todoElDia ? 0 : 1) || a.inicio - b.inicio);
    return {
      hoy: vivos.filter((e) => diasHasta(e.inicio, ahora) <= 0),
      manana: vivos.filter((e) => diasHasta(e.inicio, ahora) === 1),
    };
  }

  // ---------- prioridades ----------
  const DOLOR_DESCANSO = 6;
  // Usa las del cerebro si son de hoy; si no, arma un plan B con la misma receta (entreno, plazo, evento) y lo dice.
  function prioridades(d, ahora = Date.now()) {
    const pr = d.prioridades;
    if (pr && pr.fecha === claveDia(ahora) && (pr.lista || []).length) {
      return { planB: pr.estado === 'plan_b', por: pr.generado_por || '', lista: pr.lista.slice(0, 3) };
    }
    const hoy = agenda(d.eventos, ahora).hoy, lista = [];
    const entreno = hoy.find(esEntreno), ultimo = d.deporte && d.deporte.ultimo;
    if (entreno) {
      lista.push(ultimo && ultimo.dolor >= DOLOR_DESCANSO
        ? { texto: 'Descanso o movilidad', motivo: 'Tu último registro tiene dolor ' + ultimo.dolor + ' de 10.' }
        : { texto: entreno.titulo, motivo: 'Es el entreno de hoy en tu calendario.' });
    }
    const plazo = plazos(d.proyectos, ahora)[0];
    if (plazo) lista.push({ texto: plazo.accion, motivo: [plazo.detalle, plazo.propio ? textoPaso(plazo, ahora).replace(/^./, (c) => c.toLowerCase()) : 'cierra ' + textoDias(plazo.dias)].filter(Boolean).join(', ') });
    const evento = hoy.find((e) => e !== entreno && !e.todoElDia && e.inicio > ahora) || hoy.find((e) => e !== entreno && e.todoElDia);
    if (evento) lista.push({ texto: evento.titulo, motivo: 'Lo siguiente en tu calendario.' });
    return { planB: true, por: '', lista };
  }

  // ---------- entrenos ----------
  const NOMBRES = { trote: 'Trote', cerro: 'Cerro', fuerza: 'Calistenia o fuerza', movilidad: 'Movilidad', cardio: 'Cardio' };
  const nombreEntreno = (x) => (x.grupo === 'trote' ? 'Trote' : /^otro/i.test(x.tipo || '') || !x.tipo ? NOMBRES[x.grupo] || 'Ejercicio' : x.tipo);
  function ritmo(x) {
    if (x.grupo !== 'trote' || !(x.km > 0.5) || !x.min) return '';
    const s = Math.round(x.min * 60 / x.km); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' /km';
  }

  // ---------- plata ----------
  // Un traspaso entre cuentas propias no es gasto ni ingreso.
  const signoMovimiento = (tipo) => (tipo === 'ingreso' ? '+' : tipo === 'gasto' ? '−' : '');

  // ---------- fondos ----------
  // El cerebro nuevo manda todos (fondosTodos) y los que dijiste que no (fondosFuera); el anterior, solo los 8 más cercanos.
  function fondos(p, ahora) {
    const abiertos = (p.fondosTodos || p.fondos || []).filter((f) => { const n = diasDe(f, ahora); return n != null && n >= 0; });
    return { elegidos: abiertos.filter((f) => f.elegido), porDecidir: abiertos.filter((f) => !f.elegido), fuera: p.fondosFuera || [] };
  }

  // ---------- cuentas ----------
  const BANCO = { basico: 'Mercado Pago', ahorro: 'Mercado Pago', ocio: 'BICE' };
  const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function cuentas(f) {
    const xs = ((f && f.cuentas) || []).map((c) => ({ ...c, banco: c.banco || BANCO[sinTildes(c.nombre)] || '' }));
    const fechas = xs.map((c) => c.fecha).filter(Boolean);
    return { lista: xs, total: xs.reduce((a, c) => a + (Number(c.saldo) || 0), 0), fecha: fechas.length === xs.length && fechas.length ? Math.min(...fechas) : null };
  }

  const api = { claveDia, fechaCorta, textoPaso, fondos, cuentas, diasHasta, diasDe, textoDias, grupoProyecto, separarProyectos, plazos, plazosCercanos, proximos, pasosPasados, esEntreno, agenda, prioridades, nombreEntreno, ritmo, signoMovimiento };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.OrbitaDatos = api;
})(typeof window !== 'undefined' ? window : globalThis);
