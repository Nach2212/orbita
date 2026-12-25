// ÓRBITA · Por revisar: lo que no calza entre tus planillas, qué significa y qué hacer. Aquí llega el aviso de la revisión diaria.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones;
  let mirando = false;
  const boton = (a, texto, tenue) => `<button class="enlace ${tenue ? 'tenue' : ''}" data-a="${a}">${texto}</button>`;

  function parte(x, i, j, sabe) {
    const p = x.proyecto || {}, quieto = p._guardando || p._error;
    const botones = quieto ? '' : x.tipo === 'paso' ? (sabe.paso ? boton('hecho', 'Ya lo hice') + boton('paso', 'Cambiar fecha', true) : '<a class="enlace" href="#proyectos">Ver el proyecto</a>') : x.tipo === 'terminado' && sabe.estado ? boton('estado', 'Cambiar su estado') : '';
    return `<li data-parte="${i}|${j}"${U.atributosCambio(p)}><span class="que"><b>${U.esc(x.texto)}</b>${x.detalle ? `<small>${U.esc(x.detalle)}</small>` : ''}${U.estadoCambio(p)}${botones ? `<span class="opciones">${botones}</span>` : ''}</span></li>`;
  }
  function cosa(x, i, sabe, enlaces) {
    const ir = [enlaces[x.abre] ? U.enlace(enlaces[x.abre], 'Abrir la planilla') : '', x.ir ? `<a href="${x.ir}">${x.irTexto}</a>` : ''].filter(Boolean);
    return `<section class="sec p-ambar"><h2>${U.esc(x.titulo)}</h2>${x.significa ? `<p class="sub">${U.esc(x.significa)}</p>` : ''}<ul class="filas">${x.partes.map((y, j) => parte(y, i, j, sabe)).join('')}</ul>
      <p class="que-hacer"><b>Qué hacer</b> ${U.esc(x.hacer)}</p>${ir.length ? `<p class="ir">${ir.join('')}</p>` : ''}</section>`;
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.revisar = function (v, d) {
    const r = D.porRevisar(d), n = r.cosas.length, puede = d.puede || [], sabe = { paso: puede.includes('proyecto_paso'), estado: !!d.cambios }, deNuevo = puede.includes('revisar_datos');
    const pie = r.completa ? (r.revisado ? 'Tus planillas se revisan solas cada mañana. Última vez ' + U.hace(r.revisado) + '.' : 'Tus planillas se revisan solas cada mañana.')
      : 'Por ahora aquí salen tus pasos, fondos y prioridades. El mes nuevo, las categorías, los gastos repetidos y los choques de entrenos todavía no llegan a esta lista.';
    v.innerHTML = `<header class="titulo"><h1>Por revisar</h1><p>${n ? (n === 1 ? '1 cosa no calza' : n + ' cosas no calzan') : !d.proyectos || !d.proyectos.ok ? 'No pude leer tus proyectos' : r.completa ? 'Todo calza' : 'Tus pasos, fondos y prioridades calzan'}</p></header>
      ${r.cosas.map((x, i) => cosa(x, i, sabe, r.enlaces)).join('')}
      ${r.sinLeer.length ? `<p class="sub">No pude revisar: ${U.esc(r.sinLeer.join(', '))}.</p>` : ''}
      ${deNuevo ? `<p><button class="btn" data-a="mirar"${mirando ? ' disabled' : ''}>${mirando ? 'Revisando…' : 'Revisar de nuevo'}</button></p>` : ''}<p class="pie">${pie}</p>`;
    v.onclick = async (e) => {
      if (A.tocarFalla(e)) return;
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'mirar') { if (mirando) return; mirando = true; b.disabled = true; b.textContent = 'Revisando…'; try { await A.revisarDatos(); } finally { mirando = false; const q = v.querySelector('[data-a="mirar"]'); if (q) { q.disabled = false; q.textContent = 'Revisar de nuevo'; } } return; }
      const [i, j] = b.closest('[data-parte]').dataset.parte.split('|'), x = r.cosas[i].partes[j].proyecto;
      if (b.dataset.a === 'hecho') A.pasoHecho(x);
      if (b.dataset.a === 'paso') A.paso(x);
      if (b.dataset.a === 'estado') A.proyecto({ nombre: x.nombre }, 'terminados');
    };
  };
})();
