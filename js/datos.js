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

  function textoDias(dias) {
    if (dias == null) return '';
    if (dias < 0) return dias === -1 ? 'venció ayer' : 'venció hace ' + -dias + ' días';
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
      .map((x) => ({ texto: x.paso.texto, detalle: x.nombre, dias: diasDe(x.paso, ahora), enlace: x.paso.enlace, accion: x.paso.texto }));
    const fondos = (p.fondos || [])
      .map((f) => ({ texto: f.organismo, detalle: [f.linea, f.proyecto].filter(Boolean).join(', '), dias: diasDe(f, ahora), enlace: f.enlace, accion: 'Postular a ' + f.organismo }))
      .filter((f) => f.dias != null && f.dias >= 0);
    return pasos.concat(fondos).sort((a, b) => a.dias - b.dias);
  }
  // En Hoy: lo de las próximas dos semanas (máx. 4). Si no hay nada tan cerca, al menos el siguiente.
  function plazosCercanos(p, ahora) {
    const todos = plazos(p, ahora), cerca = todos.filter((x) => x.dias <= 14).slice(0, 4);
    return cerca.length ? cerca : todos.slice(0, 1);
  }

  const proximos = (p, ahora) => plazos(p, ahora).filter((x) => x.dias >= 0);
  const vencidos = (p, ahora) => plazos(p, ahora).filter((x) => x.dias < 0);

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
    if (plazo) lista.push({ texto: plazo.accion, motivo: [plazo.detalle, textoDias(plazo.dias)].filter(Boolean).join(', ') });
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

  const api = { claveDia, diasHasta, diasDe, textoDias, grupoProyecto, separarProyectos, plazos, plazosCercanos, proximos, vencidos, esEntreno, agenda, prioridades, nombreEntreno, ritmo, signoMovimiento };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.OrbitaDatos = api;
})(typeof window !== 'undefined' ? window : globalThis);
