// ÓRBITA · Mantención de equipo, dentro de Ejercicio: cuánto llevan tu bici y tus zapatillas, qué toca y el botón para decir que ya lo hiciste.
// Los números salen del cerebro (Equipo.gs) y de la pestaña Equipo de Órbita · datos. Si el cerebro todavía no los manda, la sección no sale.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones;
  const entero = (n) => String(Math.floor(n)), minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const dia = (ms) => new Date(ms).getDate() + '/' + (new Date(ms).getMonth() + 1), espera = (c) => !!c.aplazado && c.aplazado > Date.now();
  const avance = (c) => (c.lleva == null ? 'Sin partir' : `${entero(c.lleva)} de ${entero(c.cada)} ${c.unidad}`);
  const barra = (c) => `<div class="medidor${c.toca ? ' alta' : ''}"><i style="width:${Math.min(100, (c.lleva || 0) / c.cada * 100)}%"></i></div>`;

  // La fila muestra el primer cuidado (en la bici, el aceite). Lo que ya toca aparece debajo, con su botón.
  function fila(e) {
    const c = e.cuidados[0], tocan = e.cuidados.filter((x) => x.toca && !espera(x)), esperan = e.cuidados.filter((x) => x.toca && espera(x)), cambio = e.cuidados.find((x) => x._guardando || x._error), partir = c.lleva == null;
    return `<li class="d-${U.esc(e.deporte || 'otro')}"><button class="equipo-fila" data-equipo="${U.esc(e.equipo)}"><span class="nom">${U.esc(e.equipo)}</span><span class="van">${partir ? '' : avance(c)}</span>${partir ? '' : barra(c)}<small>${partir ? 'Dime cuántos km llevan y desde ahí cuento yo.' : U.esc(c.cuidado)}</small></button>
      ${cambio ? `<div${U.atributosCambio(cambio)}>${U.estadoCambio(cambio)}</div>` : partir ? `<button class="toca" data-ajustar="${U.esc(c.id)}">Partir la cuenta</button>` : tocan.map((x) => `<button class="toca" data-equipo="${U.esc(e.equipo)}">Ya toca: ${U.esc(minuscula(x.cuidado))}</button>`).join('') + esperan.map((x) => `<small class="espera">Ya toca ${U.esc(minuscula(x.cuidado))}. Te lo recuerdo el ${dia(x.aplazado)}.</small>`).join('')}</li>`;
  }
  const tarjeta = (xs) => (xs && xs.length ? `<section class="sec p-lila"><h2>Mantención de equipo</h2><ul class="equipo">${xs.map(fila).join('')}</ul></section>` : '');

  // El submenú: cada cuidado con lo que lleva; lo que toca viene abierto.
  function abrir(e) {
    const d = document.getElementById('dialogo');
    const cuando = (c) => (c.hecho && c.lleva != null ? (D.diasHasta(c.hecho, Date.now()) === 0 ? 'Última vez: hoy.' : 'Última vez: ' + dia(c.hecho) + '.') : '');
    d.innerHTML = `<h2>${U.esc(e.equipo)}</h2>${e.km != null ? `<p>${entero(e.km)} km ${e.deporte === 'trote' ? 'de trote anotados' : 'en total'}</p>` : ''}
      <div class="cuidados d-${U.esc(e.deporte || 'otro')}">${e.cuidados.map((c) => `<details ${c.toca || e.cuidados.length === 1 ? 'open' : ''}><summary><span class="nom">${U.esc(c.cuidado)}</span><span class="van${c.toca ? ' lv-warn' : ''}">${avance(c)}</span>${barra(c)}</summary>
        <p>${U.esc(c.como)} ${cuando(c)}${c.toca && espera(c) ? ` Te lo recuerdo el ${dia(c.aplazado)}.` : ''}</p><div class="botones"><button class="btn listo${c.toca ? ' primario' : ''}" data-listo="${U.esc(c.id)}">${U.esc(c.boton || 'Listo, ya lo hice')}</button>${c.toca && !espera(c) ? `<button class="btn" data-aplazar="${U.esc(c.id)}">Aún no puedo</button>` : ''}<button class="btn" data-ajustar="${U.esc(c.id)}">Ajustar</button></div></details>`).join('')}</div>
      <div class="botones"><button class="btn" data-cerrar>Cerrar</button></div>`;
    d.onclose = null;
    d.onclick = (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const c = e.cuidados.find((x) => x.id === (b.dataset.listo || b.dataset.aplazar || b.dataset.ajustar)); d.onclick = null; d.close();
      if (b.dataset.listo) A.tocar('equipo_hecho', { id: c.id }, 'Listo. La cuenta parte de cero.'); else if (b.dataset.aplazar) A.tocar('equipo_aplazar', { id: c.id }, `Dale, sin apuro. Te lo recuerdo en ${c.dias} días.`); else if (b.dataset.ajustar) ajustar(e, c);
    };
    d.showModal();
  }
  function ajustar(e, c, y = {}) {
    const dias = c.unidad === 'días', trote = c.lleva == null && e.km ? entero(e.km) : '';
    U.formulario({ titulo: `${e.equipo}: ${minuscula(c.cuidado)}`, nota: trote ? `Una idea basta. Tienes ${trote} km de trote anotados en Órbita.` : 'Corrige la cuenta si falta algo.', si: 'Guardar',
      campos: [{ id: 'lleva', nombre: dias ? 'Hace cuántos días lo hiciste' : `Cuánto lleva desde la última vez, en ${c.unidad}`, numero: true, valor: y.lleva != null ? y.lleva : c.lleva == null ? trote : entero(c.lleva) }, { id: 'cada', nombre: `Cada cuánto toca, en ${c.unidad}`, numero: true, valor: y.cada || entero(c.cada) }],
      validar: (x) => (x.lleva === '' ? 'Escribe cuánto lleva. Puede ser 0.' : !(Number(x.cada) > 0) ? 'Escribe cada cuánto toca.' : ''),
      // si no tocó lo que lleva, no se manda: así no pierde los decimales
      enviar: (x) => A.tocar('equipo_ajustar', { id: c.id, cada: x.cada, ...(c.lleva != null && x.lleva === entero(c.lleva) ? {} : { lleva: x.lleva }) }, 'Cuenta al día', { abrir: (z) => ajustar(e, c, z) }) });
  }
  // Devuelve true si el toque era de esta sección.
  function tocar(ev, xs) {
    const a = ev.target.closest('[data-ajustar]'), b = ev.target.closest('[data-equipo]'); if (!a && !b) return false;
    if (a) { const e = xs.find((x) => x.cuidados.some((c) => c.id === a.dataset.ajustar)); ajustar(e, e.cuidados.find((c) => c.id === a.dataset.ajustar)); }
    else abrir(xs.find((x) => x.equipo === b.dataset.equipo));
    return true;
  }
  window.OrbitaEquipo = { tarjeta, tocar };
})();
