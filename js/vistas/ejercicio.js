// ÓRBITA · Ejercicio: entrenos del reloj, km por semana y cómo te sentiste.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;
  const km = (n) => String(Math.round(n * 10) / 10).replace('.', ',') + ' km';

  function cuando(ms, ahora) {
    const n = -D.diasHasta(ms, ahora);
    return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : new Date(ms).getDate() + '/' + (new Date(ms).getMonth() + 1);
  }
  function fila(x, ahora) {
    const datos = [x.km ? km(x.km) : '', x.min ? x.min + ' min' : '', D.ritmo(x)].filter(Boolean).join(', ');
    const sentido = x.falta ? `<button class="enlace" data-completar="${U.esc(x.huella)}">Anotar cómo te sentiste</button>`
      : [x.rpe ? 'esfuerzo ' + x.rpe : '', x.dolor ? `dolor ${x.dolor}${x.zona ? ' en ' + U.esc(x.zona.toLowerCase()) : ''}` : ''].filter(Boolean).join(', ');
    return `<li><span class="cuando">${cuando(x.fecha, ahora)}</span><span class="que">${U.esc(D.nombreEntreno(x))}${datos ? `<small>${datos}</small>` : ''}${sentido ? `<small class="${x.dolor >= 6 ? 'lv-crit' : ''}">${sentido}</small>` : ''}</span></li>`;
  }

  window.OrbitaVistas.ejercicio = function (v, d) {
    const p = d.deporte, ahora = Date.now();
    if (!p || !p.ok) { v.innerHTML = `<header class="titulo"><h1>Ejercicio</h1></header>${U.falta('Tus entrenos necesitan algo', p && p.falta)}`; return; }
    const u = p.ultimo, hoy = D.agenda(d.eventos, ahora).hoy.find(D.esEntreno), semanas = p.semanas || [];
    const dias = p.dias || p.ultimos || [], meta = Number((String(p.meta || '').match(/(\d{1,3})\s*k/i) || [])[1]) || 0, largo = Math.max(0, ...dias.filter((x) => x.fecha > ahora - 28 * 864e5).filter((x) => x.grupo === 'trote').map((x) => x.km || 0));
    v.innerHTML = `<header class="titulo"><h1>Ejercicio</h1>${p.meta ? `<p>${U.esc(p.meta)}</p>` : ''}</header>
      ${u && u.dolor >= 6 ? `<p class="destacado lv-crit">Dolor ${u.dolor} de 10${u.zona ? ' en ' + U.esc(u.zona.toLowerCase()) : ''} en tu último registro. Hoy conviene descanso o movilidad.</p>` : ''}
      ${meta && largo ? `<section class="sec">${G.ruta(largo, meta)}</section>` : ''}
      <div class="dos"><div>
        <section class="sec"><h2>Hoy</h2>${hoy ? `<p class="destacado">${U.esc(hoy.titulo)}</p>${hoy.todoElDia ? '' : `<p class="sub">A las ${U.hora(hoy.inicio)}</p>`}` : '<p class="vacio">No queda entreno en tu calendario.</p>'}</section>
        <section class="sec"><h2>Kilómetros por semana</h2>${G.semanas(semanas)}</section>
      </div>
      <section class="sec"><h2>Tus últimas 4 semanas</h2>${G.mes(dias, ahora)}</section></div>
      <section class="sec"><h2>Últimos entrenos</h2>${(p.ultimos || []).length ? `<ul class="filas cortas">${p.ultimos.slice(0, 8).map((x) => fila(x, ahora)).join('')}</ul>` : '<p class="vacio">Todavía no hay entrenos.</p>'}</section>`;
    v.onclick = (e) => { const b = e.target.closest('[data-completar]'); if (b) A.completarEntreno(p.ultimos.find((x) => x.huella === b.dataset.completar), p.zonas); };
  };
})();
