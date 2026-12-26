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
      g[!x.estado && (p.ideas || []).includes(x) ? 'ideas' : grupoProyecto(x.estado)].push(x);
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
  const ENTRENO = /\bentren|\btrot(e|ar)|\brunning|\bcorrer\b|calisten|\bgym\b|gimnasio|\bpesas\b|handstand|\bnataci|\bnad(o|ar)\b|\bpiscina|\bciclismo|\bbici(cleta)?\b|\btriatl|\bduatl|\bhiit\b|\byoga\b|\bpilates\b|\belongaci|\bmovilidad\b(?! (sustentable|urbana|social|estudiantil|acad[eé]mica))/i;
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
  const deCardio = (t) => { const n = /nataci|\bnad(o|ar)\b|piscina/i.test(t), b = /ciclismo|\bbici/i.test(t); return n && b ? 'Natación o bici' : n ? 'Natación' : b ? 'Bici' : ''; };
  // Bici y natación son dos deportes. El cerebro los guarda en el grupo cardio y el nombre del reloj dice cuál fue ('' = no se sabe).
  const deporteDe = (tipo) => ({ Bici: 'bici', 'Natación': 'nado' }[deCardio(tipo || '')] || '');
  // Las opciones de "Tipo" al completar un entreno, con la que ya dijo el reloj elegida.
  function tiposDe(e) {
    const xs = [['trote', 'Trote'], ['bici', 'Bici'], ['nado', 'Natación'], ['fuerza', 'Calistenia o fuerza'], ['movilidad', 'Movilidad'], ['cerro', 'Cerro']], clave = e.grupo === 'cardio' ? deporteDe(e.tipo) || 'cardio' : e.grupo;
    if (clave === 'cardio') xs.push(['cardio', /nataci|cicl/i.test(e.tipo || '') || !e.tipo ? 'Otro cardio' : e.tipo]);   // elíptica, remo
    const sabe = xs.some((x) => x[0] === clave);
    return { opciones: sabe ? xs : [['', 'Elige uno']].concat(xs), elegido: sabe ? clave : '' };
  }
  // Lo que se manda: el cerebro publicado entiende el grupo; el deporte aparte lo usa el nuevo. Si el reloj no lo dijo, queda también en las notas.
  function tipoElegido(e, clave, notas = '') {
    if (clave !== 'bici' && clave !== 'nado') return { grupo: clave, notas };
    return { grupo: 'cardio', deporte: clave, notas: deporteDe(e.tipo) === clave ? notas : [clave === 'bici' ? 'Bici.' : 'Nado.', notas].filter(Boolean).join(' ') };
  }
  const nombreEntreno = (x) => (x.grupo === 'cardio' && deCardio(x.tipo || '') ? deCardio(x.tipo) : x.grupo === 'trote' ? 'Trote' : /^otro/i.test(x.tipo || '') || !x.tipo ? NOMBRES[x.grupo] || 'Ejercicio' : x.tipo);
  // Lo agendado para hoy que ya hiciste a otra hora: el evento sigue en el calendario, pero no queda por hacer.
  const yaHecho = (s, e) => !!(s && e && s.entrenos.some((x) => x.inicio === e.inicio && x.estado === 'hecho'));
  // Los que faltan de anotar, del más nuevo al más viejo. En Hoy salen los de la última semana; en Ejercicio, todos.
  const nuevosPrimero = (xs) => (xs || []).slice().sort((a, b) => b.fecha - a.fecha);
  const sinSentir = (p, ahora, dias = 7) => nuevosPrimero(((p && p.ultimos) || []).filter((x) => (x.falta || x._error) && diasHasta(x.fecha, ahora) >= -dias));
  function ritmo(x) {
    if (x.grupo !== 'trote' || !(x.km > 0.5) || !x.min) return '';
    const s = Math.round(x.min * 60 / x.km); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' /km';
  }

  // La semana sale de Google Calendar (cerebro nuevo). Los datos guardados pueden ser de la semana pasada: ahí sirve la próxima.
  // Lo que no está hecho se vuelve a mirar con la fecha de ahora: falta (ya pasó), hoy o viene. Sin eso, null y todo sigue como antes.
  function semanaEntreno(p, ahora = Date.now()) {
    if (!p || !p.semana) return null;
    const lunes = numeroDia(ahora) - (new Date(claveDia(ahora) + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const de = (n) => [p.semana, p.proxima_semana].find((s) => s && s.desde && numeroDia(s.desde) === n), esta = de(lunes);
    if (!esta) return null;
    const entrenos = (esta.entrenos || []).map((x) => { const n = diasHasta(x.inicio, ahora); return { ...x, estado: x.estado === 'hecho' ? 'hecho' : n < 0 ? 'falta' : n === 0 ? 'hoy' : 'viene' }; });
    const proxima = de(lunes + 7) || null, fin = (x) => x.inicio + (x.min || 0) * 60e3;
    const siguiente = entrenos.concat((proxima && proxima.entrenos) || []).find((x) => x.estado !== 'hecho' && x.estado !== 'falta' && fin(x) > ahora) || null;
    const extra = conCambios(entrenos, p, ahora);
    return { total: esta.total, hechos: esta.hechos, extra, entrenos, proxima: proxima ? proxima.total : null, siguiente, listoHoy: entrenos.some((x) => x.estado === 'hecho' && diasHasta(x.inicio, ahora) === 0) };
  }
  // ---------- los tres deportes del triatlón, cada uno con su nombre y su color ----------
  const DEPORTE = { bici: 'Bici', trote: 'Trote', nado: 'Natación' }, OTRO = { fuerza: 'Calistenia', movilidad: 'Movilidad', cardio: 'Cardio' };
  const claveDeporte = (x) => (x.grupo === 'cardio' ? deporteDe(x.tipo) || 'cardio' : x.grupo === 'cerro' ? 'trote' : x.grupo);
  const nombreDeporte = (k) => DEPORTE[k] || OTRO[k] || 'Ejercicio';
  const inicioSemana = (ahora) => numeroDia(ahora) - (new Date(claveDia(ahora) + 'T12:00:00Z').getUTCDay() + 6) % 7;
  // Lo hecho en una semana (0 = esta, 1 = la pasada), por deporte. Fuerza y movilidad solo se cuentan.
  function porDeporte(p, ahora = Date.now(), atras = 0) {
    const lunes = inicioSemana(ahora) - 7 * atras, xs = ((p && (p.dias || p.ultimos)) || []).filter((x) => { const n = numeroDia(x.fecha); return n >= lunes && n < lunes + 7; });
    const de = (k) => { const ys = xs.filter((x) => claveDeporte(x) === k); return { clave: k, nombre: nombreDeporte(k), veces: ys.length, km: Math.round(ys.reduce((a, x) => a + (x.km || 0), 0) * 100) / 100, min: ys.reduce((a, x) => a + (x.min || 0), 0) }; };
    return { deportes: Object.keys(DEPORTE).map(de), otros: Object.keys(OTRO).map(de).filter((x) => x.veces), xs };
  }
  // En el agua se cuenta en metros hasta el kilómetro.
  const distancia = (k, km) => (k === 'nado' && km < 1 ? [String(Math.round(km * 1000)), 'm'] : [String(Math.round(km * 10) / 10).replace('.', ','), 'km']);
  // "Calistenia en Casa (Esquema 5 Bloques: …) (4.7 km)" → "Calistenia en Casa"
  const tituloCorto = (t) => String(t || '').replace(/[\uFFFD\u2705]/g, '').replace(/\s*\([^()]*\)/g, '').trim() || String(t || '');

  // Hizo otro deporte el mismo día: "Bici en vez de calistenia". Cuenta en la semana y no queda como falta.
  function conCambios(entrenos, p, ahora) {
    const libres = porDeporte(p, ahora).xs.map((x) => ({ x, dia: numeroDia(x.fecha), k: claveDeporte(x) })), quitar = (f) => { const i = libres.findIndex(f); return i < 0 ? null : libres.splice(i, 1)[0]; };
    const de = (e) => (e.deporte === 'cerro' ? 'trote' : e.deporte), hechos = entrenos.filter((e) => e.estado === 'hecho');
    const sinPareja = hechos.filter((e) => !quitar((l) => l.dia === numeroDia(e.inicio) && l.k === de(e)));
    sinPareja.forEach((e) => {
      const n = numeroDia(e.inicio), otro = libres.find((l) => l.dia === n);
      if (!otro) { quitar((l) => l.k === de(e)); return; }
      const suyos = libres.filter((l) => l.dia === n && l.k === otro.k); suyos.forEach((l) => libres.splice(libres.indexOf(l), 1));
      e.cambio = { clave: otro.k, nombre: nombreDeporte(otro.k), por: nombreDeporte(de(e)).toLowerCase(), km: suyos.reduce((a, l) => a + (l.x.km || 0), 0), min: suyos.reduce((a, l) => a + (l.x.min || 0), 0), veces: suyos.length };
    });
    return libres.length;
  }

  // "Anotar que lo hice" sale 3 horas después de terminado: antes, lo más probable es que todavía llegue solo del reloj.
  const puedeAnotarse = (x, ahora = Date.now()) => x.estado !== 'hecho' && x.inicio + (x.min || 0) * 60e3 + 3 * 3600e3 < ahora;
  const TIPO = { trote: 'Running', bici: 'Ciclismo', nado: 'Natación', fuerza: 'Calistenia', movilidad: 'Movilidad', cerro: 'Trail', cardio: 'Cardio' };
  const tipoDe = (x) => TIPO[x.deporte] || String(x.titulo || 'Ejercicio').slice(0, 60);
  const SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const diaCorto = (ms) => SEMANA[new Date(claveDia(ms) + 'T12:00:00Z').getUTCDay()] + ' ' + Number(claveDia(ms).slice(8));

  // ---------- plata ----------
  // Un traspaso entre cuentas propias no es gasto ni ingreso.
  const signoMovimiento = (tipo) => (tipo === 'ingreso' ? '+' : tipo === 'gasto' ? '−' : '');

  // ---------- fondos ----------
  // El cerebro nuevo manda todos (fondosTodos) y los que dijiste que no (fondosFuera); el anterior, solo los 8 más cercanos.
  const CERCA = 3;   // a la vista van los que elegiste y los 3 que cierran antes; el resto, en "Ver más"
  function fondos(p, ahora) {
    const abiertos = (p.fondosTodos || p.fondos || []).filter((f) => { const n = diasDe(f, ahora); return n != null && n >= 0; });
    const porDecidir = abiertos.filter((f) => !f.elegido).sort((a, b) => diasDe(a, ahora) - diasDe(b, ahora));
    return { elegidos: abiertos.filter((f) => f.elegido), porDecidir, cerca: porDecidir.slice(0, CERCA), resto: porDecidir.slice(CERCA), fuera: p.fondosFuera || [] };
  }

  // ---------- cuentas ----------
  const BANCO = { basico: 'Mercado Pago', ahorro: 'Mercado Pago', ocio: 'BICE' };
  const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function cuentas(f) {
    const xs = ((f && f.cuentas) || []).map((c) => ({ ...c, banco: c.banco || BANCO[sinTildes(c.nombre)] || '' }));
    const fechas = xs.map((c) => c.fecha).filter(Boolean);
    return { lista: xs, total: xs.reduce((a, c) => a + (Number(c.saldo) || 0), 0), fecha: fechas.length === xs.length && fechas.length ? Math.min(...fechas) : null };
  }

  // ---------- saldos que se mueven solos ----------
  const pesos = (n) => '$' + Math.abs(Math.round(n || 0)).toLocaleString('es-CL');
  const juntar = (xs) => xs.join(' y ');
  // Lo último que movió tus saldos, en palabras, con lo que se puede corregir de un toque.
  function ultimoSaldo(f) {
    const u = f && f.ultimoSaldo; if (!u) return null;
    const ks = Object.keys(u.deltas || {}), sale = ks.filter((k) => u.deltas[k] < 0), entra = ks.filter((k) => u.deltas[k] > 0), nombre = u.tipo === 'movimiento_interno' ? 'Traspaso' : u.detalle && u.detalle !== 'Sin detalle' ? u.detalle : u.tipo === 'ingreso' ? 'Ingreso' : 'Gasto';
    const de = juntar(sale.map((k) => (sale.length > 1 ? pesos(u.deltas[k]) + ' de ' : '') + k)), a = juntar(entra);
    const n1 = pesos(sale.reduce((s, k) => s + u.deltas[k], 0)), n2 = pesos(entra.reduce((s, k) => s + u.deltas[k], 0));
    let texto = sale.length && entra.length ? `salieron ${sale.length > 1 ? de : n1 + ' de ' + de} y entraron a ${a}.` : sale.length ? `salieron ${sale.length > 1 ? de : n1 + ' de ' + de}.` : entra.length ? `entraron ${n2} a ${a}.`
      : u.porque === 'anterior' ? 'no movió tus saldos, porque es de antes de que los anotaras.' : u.porque === 'formula' ? 'no movió tus saldos, porque esa celda es una fórmula en tu planilla.' : u.falta ? '' : 'no movió tus saldos.';
    if (u.falta) texto += (texto ? ' ' : '') + `No alcanzaba por ${pesos(u.falta)}: revisa cuánto tienes de verdad.`;
    const T = { auto: 'Contarlo igual', ninguna: 'Ya estaba contado' };
    return { cambio: u.cambio, nombre, texto, falta: u.falta || 0, _guardando: u._guardando, _error: u._error, _cambio: u._cambio, opciones: (u.opciones || []).map((p) => ({ parte: p, texto: T[p] || (sale.length ? `Que salga todo de ${p}` : `Dejarlo en ${p}`) })) };
  }

  // ---------- la división en % ----------
  // Con el cerebro nuevo sale del Excel (f.division). Con el actual se calcula desde los topes: lo que no es tope es ahorro.
  function division(f) {
    const gs = (f && f.grupos) || [], usado = (id) => { const g = gs.find((x) => x.id === id); return g ? g.usado : null; };
    let base, partes;
    if (f && f.division) { base = f.division.base; partes = f.division.partes.map((p) => ({ ...p, parte: p.parte * 100 })); }
    else {
      const topes = gs.filter((g) => g.tope), c = ((f && f.cuentas) || []).find((x) => sinTildes(x.nombre) === 'ahorro'), ahorro = c ? Number(c.regla) || 0 : 0; if (!topes.length || ahorro >= 1) return null;
      base = Math.round(topes.reduce((a, g) => a + g.tope, 0) / (1 - ahorro));
      partes = topes.map((g) => ({ id: g.id, nombre: g.nombre, parte: g.tope / base * 100, monto: g.tope }));
      if (ahorro) partes.push({ id: 'ahorro', nombre: c.nombre, parte: ahorro * 100, monto: Math.round(base * ahorro) });
    }
    partes = partes.map((p) => ({ ...p, parte: Math.round(p.parte * 10) / 10, usado: usado(p.id) })).sort((a, b) => (a.id === 'ahorro') - (b.id === 'ahorro'));
    return { base, partes, suma: Math.round(partes.reduce((a, p) => a + p.parte, 0)), delExcel: !!f.division };
  }

  // ---------- por revisar: lo que no calza entre tus planillas ----------
  // Pasos, fondos y prioridades se miran aquí mismo, con los datos ya cargados: al arreglar uno, sale de la lista al tiro.
  // Lo demás lo mira el cerebro una vez al día (d.revision); el que no lo manda, simplemente no aparece.
  const PASO_PASADO = 14;   // días, igual que la revisión del cerebro
  const plano = (s) => sinTildes(String(s || '').replace(/_/g, ' ')).replace(/\s+/g, ' '), base = (s) => plano(String(s || '').replace(/\([^()]*\)/g, ''));
  const varios = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1]);
  const AQUI = ['Pasos vencidos', 'Fondos sin proyecto', 'Prioridades de hoy'];
  // Qué significa cada revisión del cerebro y qué hacer. abre = planilla (viene en revision.enlaces) o sección de la app.
  const DEL_CEREBRO = {
    'Pestaña del mes': ['Falta preparar el mes en tu Excel', 'Sin eso, la app no puede leer ni anotar los gastos de ese mes.', 'En Flujo de ingresos, duplica la pestaña del mes anterior, cámbiale el nombre y súmala al Dashboard.', 'finanzas'],
    'División de tu plata': ['Tu división no suma 100 %', 'Los topes de tu presupuesto salen de esos porcentajes.', 'Corrige la columna Regla del Dashboard hasta que sume 100 %.', 'finanzas'],
    'Categorías': ['Hay categorías sin grupo', 'Lo que gastas ahí no se cuenta en Básico, Ocio ni Lab.', 'Ponles grupo en la hoja Presupuesto.', 'finanzas'],
    'Gastos repetidos': ['Puede que un gasto esté dos veces', 'Hay uno confirmado desde el banco y otro igual escrito a mano, casi el mismo día.', 'Si es el mismo, borra una de las dos filas en la pestaña del mes. Si fueron dos compras, déjalo así.', 'finanzas'],
    'Entrenos en el calendario': ['Un entreno choca con otra cosa', 'Están a la misma hora en tu Google Calendar.', 'Mueve uno de los dos en el calendario.', '#ejercicio'],
    'Carrera': ['Tu carrera está escrita de dos formas', 'La app y tus prioridades miran nombres distintos.', 'Escribe la misma en las dos filas de la hoja Reglas.', 'reglas'],
  };
  function porRevisar(d, ahora = Date.now()) {
    const p = d && d.proyectos, cosas = [], r = d && d.revision;
    if (p && p.ok) {
      const g = separarProyectos(p, ahora), todos = g.activos.concat(g.pausa, g.terminados, g.ideas), hay = new Set(todos.map((x) => base(x.nombre)));
      const pasos = g.activos.filter((x) => x.paso && x.paso.origen !== 'fondo' && diasDe(x.paso, ahora) < -PASO_PASADO);
      if (pasos.length) cosas.push({ que: AQUI[0], titulo: pasos.length === 1 ? 'Un paso con la fecha pasada' : pasos.length + ' pasos con la fecha pasada', hacer: 'Si ya lo hiciste, anota lo que sigue. Si no, ponle una fecha nueva.',
        partes: pasos.map((x) => ({ tipo: 'paso', proyecto: x, texto: x.nombre, detalle: x.paso.texto + '. ' + textoPaso(x.paso, ahora) })) });
      const faltan = new Map();
      (p.fondosTodos || p.fondos || []).filter((f) => diasDe(f, ahora) >= 0).forEach((f) => String(f.proyecto || '').split('/').map((n) => n.trim()).filter((n) => n && !hay.has(base(n))).forEach((n) => { const k = base(n); if (!faltan.has(k)) faltan.set(k, { n, de: [] }); if (!faltan.get(k).de.includes(f.organismo)) faltan.get(k).de.push(f.organismo); }));
      if (faltan.size) cosas.push({ que: AQUI[1], titulo: faltan.size === 1 ? 'Un nombre que no está en tus proyectos' : faltan.size + ' nombres que no están en tus proyectos', hacer: 'Si es un proyecto aparte, agrégalo en Manejo de fondos, hoja Proyectos, con ese mismo nombre. Si es otro nombre para uno que ya tienes, corrígelo en la hoja Fondos.', abre: 'proyectos', ir: '#proyectos/fondos', irTexto: 'Ver los fondos',
        partes: [...faltan.values()].map((x) => ({ texto: x.n, detalle: (x.de.length === 1 ? 'Lo nombra el fondo ' : 'Lo nombran ') + varios(x.de.length > 3 ? x.de.slice(0, 2).concat(x.de.length - 2 + ' fondos más') : x.de) })) });
      const pr = d.prioridades, lista = pr && pr.fecha === claveDia(ahora) ? pr.lista || [] : [], dice = (x, n) => n.length > 3 && plano(x.texto + ' ' + (x.motivo || '')).includes(n);
      const malas = lista.flatMap((x) => { const t = g.terminados.find((y) => dice(x, base(y.nombre))), f = !t && (p.fondosFuera || []).find((y) => dice(x, plano(y.organismo)));
        return t ? [{ tipo: 'terminado', proyecto: t, texto: x.texto, detalle: t.nombre + ' está como Terminado' }] : f ? [{ texto: x.texto, detalle: 'Dijiste que no vas a postular a ' + f.organismo }] : []; });
      if (malas.length) cosas.push({ que: AQUI[2], titulo: malas.length === 1 ? 'Una prioridad de algo que ya cerraste' : 'Prioridades de cosas que ya cerraste', hacer: 'Si de verdad está cerrado, no le hagas caso. Si sigue vivo, cámbiale el estado.', partes: malas });
    }
    const otras = ((r && r.cosas) || []).filter((x) => !AQUI.includes(x.que));
    otras.filter((x) => x.estado !== 'sin leer').forEach((x) => { const [titulo, significa, hacer, abre] = DEL_CEREBRO[x.que] || [x.que, '', x.arreglo, ''];
      cosas.push({ que: x.que, titulo, significa, hacer, abre: abre[0] === '#' ? '' : abre, ir: abre[0] === '#' ? abre : '', irTexto: 'Ver mi semana', diaria: true, partes: String(x.detalle || '').split('; ').filter(Boolean).map((t) => ({ texto: t[0].toUpperCase() + t.slice(1) })) }); });
    return { cosas, sinLeer: otras.filter((x) => x.estado === 'sin leer').map((x) => x.que), completa: !!r, revisado: (r && r.revisado) || null, enlaces: (r && r.enlaces) || {} };
  }

  // ---------- salud (js/vistas/salud.js) ----------
  const horasMin = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };
  const miles = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
  // Lo normal en ti: entre qué valores se mueve, sin contar el último y sin los más raros de cada lado. Con menos de 5 anteriores no se dice.
  function rangoNormal(dias) {
    const xs = dias.slice(0, -1).map((x) => x.lpm).sort((a, b) => a - b), n = Math.floor(xs.length * 0.1);
    return xs.length < 5 ? null : [xs[n], xs[xs.length - 1 - n]];
  }
  // Los últimos n días hasta hoy, con null donde no hay dato: un hueco se ve como hueco.
  function ultimosDias(dias, hoy, n) {
    const [a, m, d] = hoy.split('-').map(Number), de = new Map(dias.map((x) => [x.fecha, x.lpm]));
    return Array.from({ length: n }, (_, i) => { const f = new Date(Date.UTC(a, m - 1, d - (n - 1 - i))).toISOString().slice(0, 10); return { fecha: f, lpm: de.has(f) ? de.get(f) : null }; });
  }

  const api = { horasMin, enLista: varios, miles, rangoNormal, ultimosDias, porDeporte, claveDeporte, nombreDeporte, distancia, tituloCorto, deporteDe, tiposDe, tipoElegido, porRevisar, semanaEntreno, puedeAnotarse, tipoDe, diaCorto, ultimoSaldo, division, claveDia, fechaCorta, textoPaso, fondos, cuentas, diasHasta, diasDe, textoDias, grupoProyecto, separarProyectos, plazos, plazosCercanos, proximos, pasosPasados, esEntreno, agenda, prioridades, nombreEntreno, nuevosPrimero, sinSentir, yaHecho, ritmo, signoMovimiento };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.OrbitaDatos = api;
})(typeof window !== 'undefined' ? window : globalThis);
