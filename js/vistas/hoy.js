// ÓRBITA · Hoy: agenda, plazos, entreno y prioridades, en ese orden. Lo demás va al final, en una línea.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos;

  const seccion = (titulo, cuerpo, clase = '') => `<section class="sec ${clase}"><h2>${titulo}</h2>${cuerpo}</section>`;
  const vacio = (t) => `<p class="vacio">${t}</p>`;

  function filaEvento(e, ahora) {
    const enCurso = !e.todoElDia && e.inicio <= ahora, min = (e.inicio - ahora) / 60e3;
    const nota = e.todoElDia ? '' : enCurso ? 'hasta las ' + U.hora(e.fin) : min < 180 ? U.dentroDe(e.inicio) : '';
    return `<li class="${enCurso ? 'ahora' : ''}"><span class="cuando">${e.todoElDia ? 'todo el día' : U.hora(e.inicio)}</span>
      <span class="que">${U.esc(e.titulo)}</span>${nota ? `<span class="nota-der ${min > 0 && min <= 30 ? 'lv-warn' : ''}">${nota}</span>` : ''}</li>`;
  }

  function agenda(d, ahora) {
    if (!d.eventos) return seccion('Agenda', vacio('No pude leer tu calendario.'));
    const a = D.agenda(d.eventos, ahora);
    const lista = (evs) => `<ul class="filas">${evs.map((e) => filaEvento(e, ahora)).join('')}</ul>`;
    return seccion('Agenda', (a.hoy.length ? lista(a.hoy) : vacio('No te queda nada agendado hoy.')) +
      (a.manana.length ? `<h3>Mañana</h3>${lista(a.manana)}` : ''), 'principal');
  }

  function plazos(d, ahora) {
    const p = d.proyectos;
    if (!p) return '';
    if (!p.ok) return seccion('Plazos', vacio(U.esc(p.falta || 'No pude leer tus proyectos.')));
    const ps = D.plazosCercanos(p, ahora);
    return seccion('Plazos', ps.length ? `<ul class="filas">${ps.map((x) => `<li>
      <span class="cuando ${U.urgencia(x.dias)}">${D.textoDias(x.dias)}</span>
      <span class="que">${U.enlace(x.enlace, x.texto)}${x.detalle ? `<small>${U.esc(x.detalle)}</small>` : ''}</span></li>`).join('')}</ul>` : vacio('No hay plazos con fecha.'));
  }

  function entreno(d, ahora) {
    const hoy = D.agenda(d.eventos, ahora).hoy.find(D.esEntreno), u = d.deporte && d.deporte.ultimo;
    const detalle = u ? [u.tipo, u.km ? String(u.km).replace('.', ',') + ' km' : '', u.rpe ? 'esfuerzo ' + u.rpe + ' de 10' : '', u.dolor ? 'dolor ' + u.dolor + (u.zona ? ' en ' + u.zona.toLowerCase() : '') : 'sin dolor'].filter(Boolean).join(', ') : '';
    const cuandoUltimo = u && u.fecha ? -D.diasHasta(u.fecha, ahora) : null;
    return seccion('Entreno', (hoy
      ? `<p class="destacado">${U.esc(hoy.titulo)}</p>${hoy.todoElDia ? '' : `<p class="sub">${hoy.inicio <= ahora ? 'En curso' : 'A las ' + U.hora(hoy.inicio)}</p>`}`
      : vacio('Hoy no queda entreno en tu calendario.')) +
      (u ? `<p class="sub ${u.dolor >= 6 ? 'lv-crit' : ''}">Último${cuandoUltimo != null ? ', ' + (cuandoUltimo <= 0 ? 'hoy' : cuandoUltimo === 1 ? 'ayer' : 'hace ' + cuandoUltimo + ' días') : ''}: ${U.esc(detalle)}</p>` : ''));
  }

  function prioridades(d, ahora) {
    const p = D.prioridades(d, ahora);
    return seccion('Prioridades', (p.lista.length ? `<ol class="prioridades">${p.lista.map((x) => `<li><b>${U.esc(x.texto)}</b>${x.motivo ? `<small>${U.esc(x.motivo)}</small>` : ''}</li>`).join('')}</ol>` : vacio('Nada urgente hoy.')) +
      (p.lista.length ? `<p class="pie">${p.planB ? 'Plan B: armadas con tu calendario y tus plazos.' : p.por ? 'Propuestas por ' + U.esc(p.por) + '.' : ''}</p>` : ''));
  }

  function resto(d) {
    const filas = [];
    (d.aparatos || []).filter((a) => a.mide && a.mide.length).forEach((a) => {
      const { u, off, nivel } = U.estadoAparato(a);
      const valor = off ? (u ? 'sin datos ' + U.hace(u.t) : 'esperando datos') : Math.round(u.co2) + ' ppm, ' + nivel.nombre.toLowerCase();
      filas.push(['casa', 'Aire en ' + (a.lugar || a.nombre).toLowerCase(), valor + (a.calibrar ? '. Ventila fuerte esta semana' : ''), off ? '' : nivel.id === 'ok' ? '' : 'lv-' + nivel.id]);
    });
    const f = d.finanzas;
    if (f && f.ok) {
      const ocio = (f.grupos || []).find((g) => g.id === 'ocio'), queda = ocio ? ocio.tope - ocio.usado : f.saldo;
      filas.push(['finanzas', ocio ? 'Ocio este mes' : 'Saldo del mes', queda < 0 ? 'te pasaste ' + U.plata(-queda) : 'quedan ' + U.plata(queda), queda < 0 ? 'lv-crit' : '']);
    } else if (f) filas.push(['finanzas', 'Finanzas', f.falta || 'sin datos', '']);
    return filas.length ? `<nav class="resto" aria-label="Casa y plata">${filas.map(([ir, t, v, c]) => `<a href="#${ir}"><span>${U.esc(t)}</span><b class="${c}">${U.esc(v)}</b></a>`).join('')}</nav>` : '';
  }

  function clima(cl) {
    return cl ? `<p class="clima-linea">${U.iconoClima(cl.codigo)}<span><b>${Math.round(cl.temp)}°</b> ${Math.round(cl.min)}° a ${Math.round(cl.max)}°, lluvia ${cl.lluvia}%<br>${U.esc(U.consejoRopa(cl))}${cl.viento >= 30 ? ', viento fuerte' : ''}</span></p>` : '';
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.hoy = function (v, d) {
    const ahora = Date.now();
    v.innerHTML = `<header class="titulo con-clima"><h1>${U.fechaLarga()}</h1>${clima(d.clima)}</header>
      <div class="hoy">${agenda(d, ahora)}${plazos(d, ahora)}${entreno(d, ahora)}${prioridades(d, ahora)}</div>${resto(d)}`;
  };
})();
