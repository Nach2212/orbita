// ÓRBITA · Proyectos (solo lectura): los activos con su siguiente paso y los fondos por cerrar.
// En pausa, terminados e ideas quedan plegados al final.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos;

  function activo(x, ahora) {
    const p = x.paso, dias = p ? D.diasDe(p, ahora) : null;
    return `<li><span class="que"><b>${U.esc(x.nombre)}</b><small>${U.enlace(p.enlace, p.texto)}${p.detalle ? '. ' + U.esc(p.detalle) : ''}</small></span>
      ${dias != null ? `<span class="nota-der ${U.urgencia(dias)}">${D.textoDias(dias)}</span>` : ''}</li>`;
  }
  const fondo = (f, ahora) => { const dias = D.diasDe(f, ahora); return `<li><span class="cuando ${U.urgencia(dias)}">${D.textoDias(dias)}</span>
      <span class="que">${U.enlace(f.enlace, f.organismo)}<small>${U.esc([f.linea, f.proyecto].filter(Boolean).join(', '))}</small></span></li>`; };
  const grupo = (id, titulo, xs) => (xs.length ? `<details data-plegable="${id}"><summary>${titulo} <span>${xs.length}</span></summary>
      <ul class="filas">${xs.map((x) => `<li><span class="que">${U.esc(x.nombre)}${x.disciplina ? `<small>${U.esc(x.disciplina)}</small>` : ''}</span></li>`).join('')}</ul></details>` : '');

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.proyectos = function (v, d) {
    const p = d.proyectos, ahora = Date.now();
    if (!p || !p.ok) { v.innerHTML = `<header class="titulo"><h1>Proyectos</h1></header>${U.falta('Tus proyectos necesitan algo', p && p.falta)}`; return; }
    const g = D.separarProyectos(p, ahora), con = g.activos.filter((x) => x.paso), sin = g.activos.filter((x) => !x.paso);
    const fondos = (p.fondos || []).filter((f) => { const n = D.diasDe(f, ahora); return n != null && n >= 0; });
    v.innerHTML = `<header class="titulo"><h1>Proyectos</h1><p>${g.activos.length} ${g.activos.length === 1 ? 'activo' : 'activos'}</p></header>
      <div class="dos">
        <section class="sec"><h2>Siguiente paso</h2>
          ${con.length ? `<ul class="filas">${con.map((x) => activo(x, ahora)).join('')}</ul>` : '<p class="vacio">Ningún proyecto activo tiene un paso anotado.</p>'}
          ${sin.length ? `<h3>Sin paso anotado</h3><p class="sub">${sin.map((x) => U.esc(x.nombre)).join(', ')}</p>` : ''}
        </section>
        <section class="sec"><h2>Fondos por cerrar</h2>${fondos.length ? `<ul class="filas">${fondos.map((f) => fondo(f, ahora)).join('')}</ul>` : '<p class="vacio">No hay fondos abiertos con fecha.</p>'}</section>
      </div>
      <div class="plegables">${grupo('pausa', 'En pausa', g.pausa)}${grupo('terminados', 'Terminados', g.terminados)}${grupo('ideas', 'Ideas', g.ideas)}</div>`;
  };
})();
