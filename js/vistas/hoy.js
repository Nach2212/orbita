// ÓRBITA · Hoy: el entreno que falta anotar, lo que no calza, tu plata, tu semana por deporte y después agenda, plazos, entreno y prioridades.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  // cada sección con su color de punto (3.4): Agenda cian, Plazos ámbar, Entreno rosa, Prioridades lila
  const COLOR = { Plazos: 'p-ambar', Entreno: 'p-rosa', Prioridades: 'p-lila' };
  const seccion = (titulo, cuerpo, clase = '') => `<section class="sec ${COLOR[titulo] || ''} ${clase}"><h2>${titulo}</h2>${cuerpo}</section>`;
  const vacio = (t) => `<p class="vacio">${t}</p>`;
  const corto = (e) => (D.esEntreno(e) ? D.tituloCorto(e.titulo) : e.titulo);

  // El entreno agendado hoy, si hiciste otro deporte en su lugar.
  const cambioDeHoy = (d, ahora) => { const s = D.semanaEntreno(d.deporte, ahora); return s && s.entrenos.find((x) => x.cambio && D.diasHasta(x.inicio, ahora) === 0); };
  const enVez = (c) => `${c.nombre} en vez de ${c.por}`;

  function filaEvento(e, ahora, cambio, sem) {
    const enCurso = !e.todoElDia && e.inicio <= ahora, min = (e.inicio - ahora) / 60e3, listo = cambio && D.esEntreno(e) && e.inicio === cambio.inicio, hecho = !listo && D.esEntreno(e) && D.yaHecho(sem, e);
    const nota = e.todoElDia || listo || hecho ? '' : enCurso ? 'hasta las ' + U.hora(e.fin) : min < 180 ? U.dentroDe(e.inicio) : '';
    return `<li class="${enCurso ? 'ahora' : ''}"><span class="cuando">${e.todoElDia ? 'todo el día' : U.hora(e.inicio)}</span>
      <span class="que">${U.esc(corto(e))}${listo ? `<small class="lv-ok">Listo: hiciste ${cambio.cambio.nombre.toLowerCase()}</small>` : hecho ? '<small class="lv-ok">Listo: ya lo hiciste</small>' : ''}</span>${nota ? `<span class="nota-der ${min > 0 && min <= 30 ? 'lv-warn' : ''}">${nota}</span>` : ''}</li>`;
  }

  function agenda(d, ahora) {
    if (!d.eventos) return seccion('Agenda', vacio('No pude leer tu calendario.'));
    const a = D.agenda(d.eventos, ahora), cambio = cambioDeHoy(d, ahora), sem = D.semanaEntreno(d.deporte, ahora), lista = (evs) => `<ul class="filas">${evs.map((e) => filaEvento(e, ahora, cambio, sem)).join('')}</ul>`;
    return seccion('Agenda', `<h3>Hoy</h3>${a.hoy.length ? lista(a.hoy) : vacio('No te queda nada agendado.')}<h3>Mañana</h3>${a.manana.length ? lista(a.manana) : vacio('Nada agendado.')}`, 'principal');
  }

  function plazos(d, ahora) {
    const p = d.proyectos;
    if (!p) return '';
    if (!p.ok) return seccion('Plazos', vacio(U.esc(p.falta || 'No pude leer tus proyectos.')));
    const ps = D.proximos(p, ahora), pasados = D.pasosPasados(p, ahora);
    const cuerpo = !ps.length ? vacio('No hay plazos por venir.') : G.porMes(ps, ahora);
    return seccion('Plazos', cuerpo + (pasados.length ? `<a class="pasados" href="#proyectos">${pasados.length === 1 ? `${U.esc(pasados[0].detalle)} tiene un paso que era para el ${D.fechaCorta(pasados[0].fecha)}` : `${pasados.length} proyectos tienen un paso con fecha pasada`}</a>` : ''));
  }

  const kmMin = (c) => [c.km ? G.km(c.km) + ' km' : '', c.min ? c.min + ' min' : ''].filter(Boolean).join(', ');

  function entreno(d, ahora) {
    const sem = D.semanaEntreno(d.deporte, ahora), hoy = D.agenda(d.eventos, ahora).hoy.find((e) => D.esEntreno(e) && !D.yaHecho(sem, e)), u = d.deporte && d.deporte.ultimo, cambio = cambioDeHoy(d, ahora);
    const detalle = u ? [D.nombreEntreno(u), u.km ? String(u.km).replace('.', ',') + ' km' : '', u.rpe ? 'esfuerzo ' + u.rpe + ' de 10' : '', u.dolor ? 'dolor ' + u.dolor + (u.zona ? ' en ' + u.zona.toLowerCase() : '') : 'sin dolor'].filter(Boolean).join(', ') : '';
    const sig = sem && sem.siguiente;
    const cuandoUltimo = u && u.fecha ? -D.diasHasta(u.fecha, ahora) : null, lo = sig ? `<p class="sub">Lo siguiente: ${U.esc(D.tituloCorto(sig.titulo))}, ${D.diaCorto(sig.inicio)} a las ${U.hora(sig.inicio)}</p>` : '';
    return seccion('Entreno', (cambio ? `<p class="destacado">${enVez(cambio.cambio)}</p><p class="sub">${kmMin(cambio.cambio)}. Cuenta en tu semana.</p>${lo}`
      : hoy ? `<p class="destacado">${U.esc(corto(hoy))}</p>${hoy.todoElDia ? '' : `<p class="sub">${hoy.inicio <= ahora ? 'En curso' : 'A las ' + U.hora(hoy.inicio)}</p>`}`
      : vacio(sem && sem.listoHoy ? 'Entreno listo por hoy.' : 'Hoy no queda entreno en tu calendario.') + lo) +
      (u && !cambio ? `<p class="sub ${u.dolor >= 6 ? 'lv-crit' : ''}">Último${cuandoUltimo != null ? ', ' + (cuandoUltimo <= 0 ? 'hoy' : cuandoUltimo === 1 ? 'ayer' : 'hace ' + cuandoUltimo + ' días') : ''}: ${U.esc(detalle)}</p>` : ''));
  }

  function prioridades(d, ahora) {
    const p = D.prioridades(d, ahora), c = cambioDeHoy(d, ahora), esa = (x) => c && new RegExp(c.cambio.por, 'i').test(x.texto);
    return seccion('Prioridades', (p.lista.length ? `<ol class="prioridades">${p.lista.map((x) => `<li><b>${U.esc(x.texto)}</b>${esa(x) ? `<small class="lv-ok">Listo: hoy hiciste ${c.cambio.nombre.toLowerCase()}</small>` : x.motivo ? `<small>${U.esc(x.motivo)}</small>` : ''}</li>`).join('')}</ol>` : vacio('Nada urgente hoy.')) +
      (p.lista.length ? `<p class="pie">${p.planB ? 'Plan B: armadas con tu calendario y tus plazos.' : p.por ? 'Propuestas por ' + U.esc(p.por) + '.' : ''}</p>` : ''));
  }

  // ---------- de una mirada: tu plata con nombre y monto, y tu semana por deporte ----------
  const medida = (k, km) => { const [n, u] = D.distancia(k, km); return `${n}<i>${u}</i>`; };
  function plata(d) {
    const f = d.finanzas, c = f && f.ok ? D.cuentas(f) : null;
    if (c && c.lista.length) return `<a class="mirada" href="#finanzas"><span>Tu plata</span><b class="total">${U.plata(c.total)}</b><ul class="renglones">${c.lista.map((x) => `<li><span>${U.esc(x.nombre)}</span><b>${U.plata(x.saldo)}</b></li>`).join('')}</ul></a>`;
    return f && f.ok ? `<a class="mirada" href="#finanzas"><span>Gastaste en ${U.esc(String(f.mes || '').toLowerCase().split(' ')[0])}</span><b class="total">${U.plata(f.gastos)}</b></a>` : '';
  }
  function semana(d, ahora) {
    const p = d.deporte; if (!p || !p.ok) return '';
    const s = D.porDeporte(p, ahora), sem = D.semanaEntreno(p, ahora), otros = s.otros.map((x) => `${x.nombre} ${x.veces}`).join(', ');
    const cuenta = sem && sem.total ? `${sem.hechos} de ${sem.total}<i>entrenos</i>` : `${s.xs.length}<i>${s.xs.length === 1 ? 'entreno' : 'entrenos'}</i>`;
    return `<a class="mirada" href="#ejercicio"><span>Tu semana</span><b class="total">${cuenta}</b><ul class="renglones">${s.deportes.map((x) => `<li class="d-${x.clave} ${x.veces ? '' : 'nada'}"><span>${x.nombre}</span><b>${medida(x.clave, x.km)}</b></li>`).join('')}</ul>${otros ? `<small>${otros}</small>` : ''}</a>`;
  }
  function aire(d) {
    const a = (d.aparatos || []).find((x) => x.mide && x.mide.includes('co2')); if (!a) return '';
    const { u, off, nivel } = U.estadoAparato(a);
    return `<a class="aire-linea" href="#casa"><span>Aire</span><b class="${off ? '' : 'lv-' + nivel.id}">${off ? (u ? 'sin datos ' + U.hace(u.t) : 'esperando datos') : `${Math.round(u.co2)} ppm, ${nivel.nombre.toLowerCase()}`}</b></a>`;
  }

  // Un entreno sin esfuerzo ni dolor es lo primero de Hoy. Va el más nuevo; al anotarlo aparece el que sigue.
  function sentir(d, ahora) {
    const xs = D.sinSentir(d.deporte, ahora), x = xs[0]; if (!x) return '';
    const dia = -D.diasHasta(x.fecha, ahora), cuando = dia <= 0 ? 'de hoy' : dia === 1 ? 'de ayer' : 'del ' + D.fechaCorta(x.fecha), otros = xs.length - 1;
    return `<section class="sentir"${U.atributosCambio(x)}><p><b>¿Cómo te sentiste?</b>${U.esc(D.nombreEntreno(x))} ${cuando}${kmMin(x) ? ', ' + kmMin(x) : ''}.${otros ? ` Después ${otros === 1 ? 'queda 1 más' : `quedan ${otros} más`}.` : ''}</p>
      ${x._error ? U.estadoCambio(x) : `<button class="btn primario ancho" data-completar="${U.esc(x.huella)}">Anotar esfuerzo y dolor</button>`}</section>`;
  }

  // Lo que no calza va arriba, a la vista: al final de Hoy no se encontraba.
  const porRevisar = (d) => D.porRevisar(d).cosas.length;
  function alerta(d) {
    const n = porRevisar(d);
    return n ? `<a class="alerta" href="#revisar"><span><b>Por revisar</b>${n === 1 ? '1 cosa no calza en tus planillas' : n + ' cosas no calzan en tus planillas'}</span><i>Ver</i></a>` : '';
  }

  function resto(d) {
    const filas = [], m = d.movimientos;
    // sin nada pendiente también queda a mano: así se sabe dónde está (con algo pendiente va arriba, en alerta)
    if (d.proyectos && d.proyectos.ok && !porRevisar(d)) filas.push(['revisar', 'Por revisar', 'todo calza', '']);
    if (m && m.total) filas.push(['finanzas', 'Avisos del banco', m.total + ' por revisar', 'lv-warn']);
    (d.aparatos || []).filter((a) => a.calibrar).forEach((a) => filas.push(['casa', a.nombre, 'ventila fuerte esta semana', 'lv-warn']));
    if (d.finanzas && !d.finanzas.ok) filas.push(['finanzas', 'Finanzas', d.finanzas.falta || 'sin datos', '']);
    const malas = (d.salud || []).filter((s) => s.color !== 'verde').length;
    if ((d.salud || []).length) filas.push(['estado', 'Fuentes', malas ? malas + ' con problemas' : 'todas al día', malas ? 'lv-warn' : '']);
    return filas.length ? `<nav class="resto" aria-label="Pendientes">${filas.map(([ir, t, v, c]) => `<a href="#${ir}"><span>${U.esc(t)}</span><b class="${c}">${U.esc(v)}</b></a>`).join('')}</nav>` : '';
  }

  function clima(cl) {
    return cl ? `<p class="clima-linea">${U.iconoClima(cl.codigo)}<span><b>${Math.round(cl.temp)}°</b> ${Math.round(cl.min)}° a ${Math.round(cl.max)}°, lluvia ${cl.lluvia}%<br>${U.esc(U.consejoRopa(cl))}${cl.viento >= 30 ? ', viento fuerte' : ''}</span></p>` : '';
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.hoy = function (v, d) {
    const ahora = Date.now();
    v.innerHTML = `<header class="titulo con-clima"><h1>${U.fechaLarga()}</h1>${clima(d.clima)}</header>${sentir(d, ahora)}${alerta(d)}<nav class="miradas" aria-label="Un vistazo">${plata(d)}${semana(d, ahora)}${aire(d)}</nav>
      <div class="hoy">${agenda(d, ahora)}${plazos(d, ahora)}${entreno(d, ahora)}${prioridades(d, ahora)}</div>${resto(d)}`;
    v.onclick = (e) => { if (A.tocarFalla(e)) return; const b = e.target.closest('[data-completar]'); if (b) A.completarEntreno(d.deporte.ultimos.find((x) => x.huella === b.dataset.completar), d.deporte.zonas); };
  };
})();
