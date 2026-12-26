// ÓRBITA · Ejercicio: hoy, tu semana por deporte, sueño, últimos entrenos y después el resto. La pestaña Salud vive en salud.js.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos, S = window.OrbitaSalud;
  const km = (n) => String(Math.round(n * 10) / 10).replace('.', ',') + ' km';

  function cuando(ms, ahora) {
    const n = -D.diasHasta(ms, ahora);
    return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : new Date(ms).getDate() + '/' + (new Date(ms).getMonth() + 1);
  }
  // Últimos entrenos: arriba lo que falta anotar, con su botón; después los 3 más nuevos y el resto en "Ver más".
  const A_LA_VISTA = 3;
  function ultimos(xs, ahora) {
    const faltan = D.sinSentir({ ultimos: xs }, ahora, Infinity), listos = D.nuevosPrimero(xs).filter((x) => !faltan.includes(x)), mas = listos.slice(A_LA_VISTA);
    const lista = (ys) => `<ul class="filas cortas">${ys.map((x) => fila(x, ahora)).join('')}</ul>`;
    return `<section class="sec p-rosa"><h2>Últimos entrenos</h2>${faltan.length + listos.length ? '' : '<p class="vacio">Todavía no hay entrenos.</p>'}${faltan.length ? lista(faltan) : ''}${listos.length ? lista(listos.slice(0, A_LA_VISTA)) : ''}
      ${mas.length ? `<div class="plegables"><details data-plegable="entrenos"><summary>Ver más <span>${mas.length}</span></summary>${lista(mas)}</details></div>` : ''}</section>`;
  }
  function fila(x, ahora) {
    const datos = [x.km ? km(x.km) : '', x.min ? x.min + ' min' : '', D.ritmo(x)].filter(Boolean).join(', ');
    const sentido = x._guardando || x._error ? '' : x.falta ? ''
      : [x.rpe ? 'esfuerzo ' + x.rpe : '', x.dolor ? `dolor ${x.dolor}${x.zona ? ' en ' + U.esc(x.zona.toLowerCase()) : ''}` : ''].filter(Boolean).join(', ');
    return `<li${U.atributosCambio(x)}><span class="cuando">${cuando(x.fecha, ahora)}</span><span class="que">${U.esc(D.nombreEntreno(x))}${datos ? `<small>${datos}</small>` : ''}${sentido ? `<small class="${x.dolor >= 6 ? 'lv-crit' : ''}">${sentido}</small>` : ''}${U.estadoCambio(x)}${x.falta && !x._error ? `<button class="btn primario ancho" data-completar="${U.esc(x.huella)}">Anotar esfuerzo y dolor</button>` : ''}</span></li>`;
  }

  // Esta semana: lo que agendaste en Google Calendar y cómo va. Sin eso (cerebro anterior o calendario caído) la sección no sale.
  function semana(s, ahora, puede) {
    if (!s) return '';
    const detalle = (x) => (x.cambio ? `<small class="lv-ok">Hecho: ${[x.cambio.km ? km(x.cambio.km) : '', x.cambio.min ? x.cambio.min + ' min' : ''].filter(Boolean).join(', ')}. Cuenta en tu semana</small>` : x.estado === 'hecho' ? '<small class="lv-ok">Hecho</small>' : x.estado === 'falta' ? '<small>Sin registro del reloj</small>' : `<small>${x.estado === 'hoy' ? 'Hoy a las ' : 'A las '}${U.hora(x.inicio)}</small>`);
    const fila = (x) => `<li data-plan="${x.inicio}"${U.atributosCambio(x)}><span class="cuando">${D.diaCorto(x.inicio)}</span><span class="que">${x.cambio ? `${x.cambio.nombre} en vez de ${x.cambio.por}` : U.esc(D.tituloCorto(x.titulo))}${x._guardando || x._error ? U.estadoCambio(x) : detalle(x) + (puede && D.puedeAnotarse(x, ahora) ? '<span class="opciones"><button class="enlace" data-hecho>Lo hice igual</button></span>' : '')}</span></li>`;
    const prox = s.proxima == null ? '' : s.proxima === 0 ? 'La próxima semana está libre.' : `La próxima semana: ${s.proxima} ${s.proxima === 1 ? 'entreno' : 'entrenos'}.`;
    return `<section class="sec p-rosa"><h2>Esta semana${s.total ? `<span class="dato">${s.hechos} de ${s.total}</span>` : ''}</h2>${s.total ? `<ul class="filas cortas semana">${s.entrenos.map(fila).join('')}</ul>` : '<p class="vacio">Semana libre: no tienes entrenos agendados.</p>'}
      <p class="pie">${s.extra ? (s.extra === 1 ? 'Hiciste 1 entreno más, fuera del plan. ' : `Hiciste ${s.extra} entrenos más, fuera del plan. `) : ''}${prox} Para mover o borrar uno, hazlo en Google Calendar.</p></section>`;
  }

  const horas = (n) => String(Math.round(n * 10) / 10).replace('.', ',') + ' h';
  const diaMes = (f) => Number(f.slice(8, 10)) + '/' + Number(f.slice(5, 7));

  // Sueño del reloj: lo manda la app del celular y lo guarda el cerebro (Z_Plan + Z_Sueno). Sin datos, dice por qué.
  function sueno(s) {
    if (!s || !s.ok) return '';
    const a = s.anoche, poco = a && s.minimo && a.horas < s.minimo;
    const arriba = a ? `<p class="destacado ${poco ? 'lv-warn' : ''}">${horas(a.horas)} anoche</p>${poco ? `<p class="sub">Bajo tu mínimo de ${horas(s.minimo)}. Si hoy tienes un entreno fuerte, el plan te puede proponer moverlo.</p>` : ''}`
      : s.ultimo ? `<p class="vacio">Anoche todavía no llega. La última fue de ${horas(s.ultimo.horas)}, el ${diaMes(s.ultimo.fecha)}.</p>` : '<p class="vacio">Todavía no llega ninguna noche del reloj.</p>';
    const hay = (s.dias || []).some((x) => x.horas > 0);
    return `<section class="sec p-lila"><h2>Sueño</h2>${arriba}${hay ? G.sueno(s.dias, s.minimo) : ''}${s.promedio ? `<p class="sub">Promedio de 7 noches: ${horas(s.promedio)}</p>` : ''}</section>`;
  }

  // Cómo va este celular (solo dentro de la app): última lectura del reloj y qué falta si algo no llega.
  function celular() {
    const N = window.OrbitaNativo;
    if (!N || typeof N.salud !== 'function') return '';
    let e; try { e = JSON.parse(N.salud()); } catch (x) { return ''; }
    const hora = (iso) => (iso ? iso.slice(8, 10) + '/' + Number(iso.slice(5, 7)) + ' ' + iso.slice(11, 16) : '');
    const linea = (que, ok, error, nunca) => `<li><span class="que">${que}<small class="${error ? 'lv-warn' : ''}">${U.esc(error || (ok ? 'Leído del reloj: ' + hora(ok) : nunca))}</small></span></li>`;
    return `<section class="sec p-gris"><h2>Este celular</h2><ul class="filas cortas">${linea('Entrenos', e.ejercicio_ok, e.ejercicio_error, 'Todavía no se lee. Revisa los permisos en Ajustes.')}${linea('Sueño', e.sueno_ok, e.sueno_error, 'Se lee la próxima vez que el celular mande a Órbita.')}</ul>
      ${e.ejercicio_error || e.sueno_error ? '<button class="enlace" data-ajustes>Abrir ajustes</button>' : ''}</section>`;
  }

  // Opcional: para sacarla, borrar esta línea y su llamado más abajo.
  const camino = (p) => `<section class="sec p-lila"><h2>Camino al sprint</h2>${G.sprint(p)}</section>`;

  window.OrbitaVistas.ejercicio = function (v, d) {
    const p = d.deporte, ahora = Date.now(), cabeza = `<header class="titulo"><h1>Ejercicio</h1>${p && p.ok && p.meta ? `<p>Meta: ${U.esc(p.meta)}</p>` : ''}</header>`;
    if (S.abierta()) return S.pintar(v, cabeza);
    if (!p || !p.ok) { v.innerHTML = `${cabeza}${S.pestanas()}${U.falta('Tus entrenos necesitan algo', p && p.falta)}`; return; }
    const u = p.ultimo, sem = D.semanaEntreno(p, ahora), hoy = D.agenda(d.eventos, ahora).hoy.find((e) => D.esEntreno(e) && !D.yaHecho(sem, e));
    const sig = sem && sem.siguiente, cambio = ((sem && sem.entrenos.find((x) => x.cambio && D.diasHasta(x.inicio, ahora) === 0)) || {}).cambio;
    const dias = p.dias || p.ultimos || [], meta = Number((String(p.meta || '').match(/(\d{1,3})\s*k/i) || [])[1]) || 0, largo = Math.max(0, ...dias.filter((x) => x.fecha > ahora - 28 * 864e5).filter((x) => x.grupo === 'trote').map((x) => x.km || 0));
    v.innerHTML = `${cabeza}${S.pestanas()}
      ${u && u.dolor >= 6 ? `<p class="destacado lv-crit">Dolor ${u.dolor} de 10${u.zona ? ' en ' + U.esc(u.zona.toLowerCase()) : ''} en tu último registro. Hoy conviene descanso o movilidad.</p>` : ''}
      <div class="dos"><div>
        <section class="sec"><h2>Hoy</h2>${cambio ? `<p class="destacado">${cambio.nombre} en vez de ${cambio.por}</p><p class="sub">Listo por hoy.</p>` : hoy ? `<p class="destacado">${U.esc(D.tituloCorto(hoy.titulo))}</p>${hoy.todoElDia ? '' : `<p class="sub">A las ${U.hora(hoy.inicio)}</p>`}` : `<p class="vacio">${sem && sem.listoHoy ? 'Listo por hoy.' : 'No queda entreno en tu calendario.'}</p>${sig ? `<p class="sub">Lo siguiente: ${U.esc(D.tituloCorto(sig.titulo))}, ${D.diaCorto(sig.inicio)} a las ${U.hora(sig.inicio)}</p>` : ''}`}</section>
        <section class="sec"><h2>Tu semana por deporte</h2>${G.porDeporte(p, ahora)}<p class="pie">Cada barra es una semana. La última es esta.</p></section>
      </div><div>${sueno(p.sueno)}${ultimos(p.ultimos, ahora)}</div></div>
      <div class="dos"><div>${camino(p)}${semana(sem, ahora, !!d.cambios)}</div>
      <section class="sec"><h2>Tus últimas 4 semanas</h2>${G.mes(dias, ahora)}</section></div>
      ${meta && largo ? `<section class="sec">${G.ruta(largo, meta)}</section>` : ''}
      ${celular()}`;
    v.onclick = (e) => { if (A.tocarFalla(e)) return; if (e.target.closest('[data-ajustes]') && window.OrbitaNativo) { window.OrbitaNativo.ajustes(); return; } const h = e.target.closest('[data-hecho]'); if (h) { const i = Number(h.closest('[data-plan]').dataset.plan); return A.entrenoHecho(sem.entrenos.find((x) => x.inicio === i)); } const b = e.target.closest('[data-completar]'); if (b) A.completarEntreno(p.ultimos.find((x) => x.huella === b.dataset.completar), p.zonas); };
  };
})();
