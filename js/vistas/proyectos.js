// ÓRBITA · Proyectos: los activos con su siguiente paso y los fondos por cerrar.
// En pausa, terminados e ideas quedan plegados al final.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  // tocar el nombre abre el cambio de estado (solo si el cerebro publicado sabe hacerlo)
  let puede = false;
  const nombre = (x, g) => (puede ? `<button class="nombre" data-grupo="${g}" data-nombre="${U.esc(x.nombre)}">${U.esc(x.nombre)}</button>` : U.esc(x.nombre));

  function activo(x, ahora) {
    const p = x.paso, dias = p ? D.diasDe(p, ahora) : null;
    return `<li><span class="que"><span class="cab-paso"><b>${nombre(x, 'activos')}</b>${dias != null ? `<span class="nota-der ${U.urgencia(dias)}">${D.textoDias(dias)}</span>` : ''}</span>${G.etapas(x.estado)}<small>${U.enlace(p.enlace, p.texto)}${p.detalle ? '. ' + U.esc(p.detalle) : ''}</small></span></li>`;
  }
  const fondo = (f, ahora) => { const dias = D.diasDe(f, ahora); return `<li><span class="cuando ${U.urgencia(dias)}">${D.textoDias(dias)}</span>
      <span class="que">${U.enlace(f.enlace, f.organismo)}<small>${U.esc([f.linea, f.proyecto].filter(Boolean).join(', '))}</small></span></li>`; };
  const grupo = (id, titulo, xs) => (xs.length ? `<details data-plegable="${id}"><summary>${titulo} <span>${xs.length}</span></summary>
      <ul class="filas">${xs.map((x) => `<li><span class="que">${id === 'ideas' ? U.esc(x.nombre) : nombre(x, id)}${x.disciplina ? `<small>${U.esc(x.disciplina)}</small>` : ''}</span></li>`).join('')}</ul></details>` : '');

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.proyectos = function (v, d) {
    const p = d.proyectos, ahora = Date.now();
    if (!p || !p.ok) { v.innerHTML = `<header class="titulo"><h1>Proyectos</h1></header>${U.falta('Tus proyectos necesitan algo', p && p.falta)}`; return; }
    puede = !!d.cambios;
    v.onclick = (e) => { const b = e.target.closest('[data-nombre]'); if (b) A.proyecto({ nombre: b.dataset.nombre }, b.dataset.grupo); };
    const g = D.separarProyectos(p, ahora), con = g.activos.filter((x) => x.paso), sin = g.activos.filter((x) => !x.paso);
    const fondos = (p.fondos || []).filter((f) => { const n = D.diasDe(f, ahora); return n != null && n >= 0; });
    v.innerHTML = `<header class="titulo"><h1>Proyectos</h1><p>${g.activos.length} ${g.activos.length === 1 ? 'activo' : 'activos'}</p></header>
      <div class="dos">
        <section class="sec"><h2>Siguiente paso</h2>
          ${con.length ? `<ul class="filas">${con.map((x) => activo(x, ahora)).join('')}</ul>` : '<p class="vacio">Ningún proyecto activo tiene un paso anotado.</p>'}
          ${sin.length ? `<h3>Sin paso anotado</h3><ul class="filas">${sin.map((x) => `<li><span class="que"><b>${nombre(x, 'activos')}</b>${G.etapas(x.estado)}</span></li>`).join('')}</ul>` : ''}
        </section>
        <section class="sec p-ambar"><h2>Fondos por cerrar</h2>${fondos.length ? `${G.tiempo(fondos.map((f) => ({ dias: D.diasDe(f, ahora), texto: f.organismo })), ahora)}<ul class="filas">${fondos.map((f) => fondo(f, ahora)).join('')}</ul>` : '<p class="vacio">No hay fondos abiertos con fecha.</p>'}</section>
      </div>
      <div class="plegables">${grupo('pausa', 'En pausa', g.pausa)}${grupo('terminados', 'Terminados', g.terminados)}${grupo('ideas', 'Ideas', g.ideas)}</div>`;
  };
})();
