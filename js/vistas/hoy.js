// ÓRBITA · Hoy: lo que no calza, un vistazo (aire, plata, km) y después agenda, plazos, entreno y prioridades.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  // cada sección con su color de punto (3.4): Agenda cian, Plazos ámbar, Entreno rosa, Prioridades lila
  const COLOR = { Plazos: 'p-ambar', Entreno: 'p-rosa', Prioridades: 'p-lila' };
  const seccion = (titulo, cuerpo, clase = '') => `<section class="sec ${COLOR[titulo] || ''} ${clase}"><h2>${titulo}</h2>${cuerpo}</section>`;
  const vacio = (t) => `<p class="vacio">${t}</p>`;

  function filaEvento(e, ahora) {
    const enCurso = !e.todoElDia && e.inicio <= ahora, min = (e.inicio - ahora) / 60e3;
    const nota = e.todoElDia ? '' : enCurso ? 'hasta las ' + U.hora(e.fin) : min < 180 ? U.dentroDe(e.inicio) : '';
    return `<li class="${enCurso ? 'ahora' : ''}"><span class="cuando">${e.todoElDia ? 'todo el día' : U.hora(e.inicio)}</span>
      <span class="que ${e.todoElDia ? '' : D.esEntreno(e) ? 'evento entreno' : 'evento'}">${U.esc(e.titulo)}</span>${nota ? `<span class="nota-der ${min > 0 && min <= 30 ? 'lv-warn' : ''}">${nota}</span>` : ''}</li>`;
  }

  function agenda(d, ahora) {
    if (!d.eventos) return seccion('Agenda', vacio('No pude leer tu calendario.'));
    const a = D.agenda(d.eventos, ahora);
    const lista = (evs) => `<ul class="filas">${evs.map((e) => filaEvento(e, ahora)).join('')}</ul>`;
    return seccion('Agenda', G.dia(d.eventos, ahora) + (a.hoy.length ? lista(a.hoy) : vacio('No te queda nada agendado hoy.')) +
      (a.manana.length ? `<h3>Mañana</h3>${lista(a.manana)}` : ''), 'principal');
  }

  function plazos(d, ahora) {
    const p = d.proyectos;
    if (!p) return '';
    if (!p.ok) return seccion('Plazos', vacio(U.esc(p.falta || 'No pude leer tus proyectos.')));
    const ps = D.proximos(p, ahora), pasados = D.pasosPasados(p, ahora);
    const fila = (x) => `<li><span class="cuando ${U.urgencia(x.dias)}">${D.textoDias(x.dias)}</span>
      <span class="que">${U.enlace(x.enlace, x.texto)}${x.detalle ? `<small>${U.esc(x.detalle)}</small>` : ''}</span></li>`;
    return seccion('Plazos', (ps.length ? G.tiempo(ps, ahora) + `<ul class="filas">${ps.slice(0, 3).map(fila).join('')}</ul>` : vacio('No hay plazos por venir.')) +
      (pasados.length ? `<a class="pasados" href="#proyectos">${pasados.length === 1 ? `${U.esc(pasados[0].detalle)} tiene un paso que era para el ${D.fechaCorta(pasados[0].fecha)}` : `${pasados.length} proyectos tienen un paso con fecha pasada`}</a>` : ''));
  }

  const porCompletar = (d) => ((d.deporte && d.deporte.ultimos) || []).find((x) => x.falta);

  function entreno(d, ahora) {
    const hoy = D.agenda(d.eventos, ahora).hoy.find(D.esEntreno), u = d.deporte && d.deporte.ultimo;
    const detalle = u ? [u.tipo, u.km ? String(u.km).replace('.', ',') + ' km' : '', u.rpe ? 'esfuerzo ' + u.rpe + ' de 10' : '', u.dolor ? 'dolor ' + u.dolor + (u.zona ? ' en ' + u.zona.toLowerCase() : '') : 'sin dolor'].filter(Boolean).join(', ') : '';
    const sem = D.semanaEntreno(d.deporte, ahora), sig = sem && sem.siguiente;
    const cuandoUltimo = u && u.fecha ? -D.diasHasta(u.fecha, ahora) : null;
    return seccion('Entreno', (hoy
      ? `<p class="destacado">${U.esc(hoy.titulo)}</p>${hoy.todoElDia ? '' : `<p class="sub">${hoy.inicio <= ahora ? 'En curso' : 'A las ' + U.hora(hoy.inicio)}</p>`}`
      : vacio(sem && sem.listoHoy ? 'Entreno listo por hoy.' : 'Hoy no queda entreno en tu calendario.') + (sig ? `<p class="sub">Lo siguiente: ${U.esc(sig.titulo)}, ${D.diaCorto(sig.inicio)} a las ${U.hora(sig.inicio)}</p>` : '')) +
      (u ? `<p class="sub ${u.dolor >= 6 ? 'lv-crit' : ''}">Último${cuandoUltimo != null ? ', ' + (cuandoUltimo <= 0 ? 'hoy' : cuandoUltimo === 1 ? 'ayer' : 'hace ' + cuandoUltimo + ' días') : ''}: ${U.esc(detalle)}</p>` : '') +
      (porCompletar(d) ? `<p class="sub">El reloj registró ${U.esc(D.nombreEntreno(porCompletar(d)).toLowerCase())}. <button class="enlace" data-completar>Anotar cómo te sentiste</button></p>` : ''));
  }

  function prioridades(d, ahora) {
    const p = D.prioridades(d, ahora);
    return seccion('Prioridades', (p.lista.length ? `<ol class="prioridades">${p.lista.map((x) => `<li><b>${U.esc(x.texto)}</b>${x.motivo ? `<small>${U.esc(x.motivo)}</small>` : ''}</li>`).join('')}</ol>` : vacio('Nada urgente hoy.')) +
      (p.lista.length ? `<p class="pie">${p.planB ? 'Plan B: armadas con tu calendario y tus plazos.' : p.por ? 'Propuestas por ' + U.esc(p.por) + '.' : ''}</p>` : ''));
  }

  // Aire, plata y kilómetros de una mirada. Cada uno abre su sección.
  function vistazo(d) {
    const xs = [], uno = (ir, nombre, dibujo, cifra, nivel, estado) => xs.push(`<a href="#${ir}"><span>${nombre}</span>${dibujo}<b>${cifra}</b><small class="${nivel}">${U.esc(estado)}</small></a>`);
    (d.aparatos || []).filter((a) => a.mide && a.mide.includes('co2')).slice(0, 1).forEach((a) => {
      const { u, off, nivel } = U.estadoAparato(a), serie = (a.serie || []).filter((p) => p.co2 != null), salto = Math.max(1, Math.floor(serie.length / 40));
      uno('casa', 'Aire', G.chispa(serie.filter((p, i) => i % salto === 0 || i === serie.length - 1).map((p) => p.co2), 400, 1200), u && u.co2 != null ? Math.round(u.co2) + '<i>ppm</i>' : '—', off ? '' : 'punto lv-' + nivel.id, off ? (u ? 'sin datos ' + U.hace(u.t) : 'esperando datos') : nivel.nombre);
    });
    const f = d.finanzas;
    // plata que hay, no el presupuesto: un tope no es plata
    const c = f && f.ok ? D.cuentas(f) : null;
    if (c && c.lista.length) uno('finanzas', 'Tu plata', `<div class="mini-g medidores">${c.lista.map((x) => G.medidor({ nombre: x.nombre, usado: x.saldo, tope: c.total }, null, true)).join('')}</div>`, U.plata(c.total), '', c.fecha ? 'anotado el ' + D.fechaCorta(c.fecha) : 'según tu planilla');
    else if (f && f.ok) uno('finanzas', 'Gastaste', '', U.plata(f.gastos), '', String(f.mes || '').toLowerCase());
    const s = d.deporte && d.deporte.ok && d.deporte.semanas;
    if (s && s.length) uno('ejercicio', 'Semana', G.columnitas(s.slice(0, 6).reverse().map((x) => x.km)), G.km(s[0].km) + '<i>km</i>', '', s[1] ? 'la pasada, ' + G.km(s[1].km) : '');
    return xs.length ? `<nav class="vistazo" aria-label="Un vistazo">${xs.join('')}</nav>` : '';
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
    v.innerHTML = `<header class="titulo con-clima"><h1>${U.fechaLarga()}</h1>${clima(d.clima)}</header>${alerta(d)}${vistazo(d)}
      <div class="hoy">${agenda(d, ahora)}${plazos(d, ahora)}${entreno(d, ahora)}${prioridades(d, ahora)}</div>${resto(d)}`;
    v.onclick = (e) => { if (!A.tocarFalla(e) && e.target.closest('[data-completar]')) A.completarEntreno(porCompletar(d), d.deporte.zonas); };
  };
})();
