// ÓRBITA · Proyectos: los activos con su siguiente paso, y los fondos para elegir a cuáles postular.
// En pausa, terminados e ideas quedan plegados al final.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  // tocar el nombre abre el cambio de estado (solo si el cerebro publicado sabe hacerlo)
  let puede = false, puedePaso = false, puedeFondo = false;
  const nombre = (x, g) => (puede ? `<button class="nombre" data-grupo="${g}" data-nombre="${U.esc(x.nombre)}">${U.esc(x.nombre)}</button>` : U.esc(x.nombre));
  const boton = (a, texto, tenue) => `<button class="enlace ${tenue ? 'tenue' : ''}" data-a="${a}">${texto}</button>`;

  // Un proyecto activo nunca "vence": lo que tiene fecha es su siguiente paso.
  function activo(x, ahora) {
    const p = x.paso, propio = p && p.origen !== 'fondo';
    const cuando = p ? (propio ? D.textoPaso(p, ahora) : D.diasDe(p, ahora) != null ? 'Cierra ' + D.textoDias(D.diasDe(p, ahora)) : '') : '';
    const botones = !puedePaso || x._guardando || x._error ? '' : `<span class="opciones">${propio ? boton('hecho', 'Ya lo hice') + boton('paso', D.diasDe(p, ahora) < 0 ? 'Cambiar fecha' : 'Cambiar', true) : boton('paso', p ? 'Anotar otro paso' : 'Anotar un paso')}</span>`;
    return `<li data-proyecto="${U.esc(x.nombre)}"${U.atributosCambio(x)}><span class="que"><b>${nombre(x, 'activos')}</b>${G.etapas(x.estado)}
      ${p ? `<span class="paso"><i>Siguiente paso</i>${U.enlace(p.enlace, p.texto)}${p.detalle ? '. ' + U.esc(p.detalle) : ''}${cuando ? `<small class="${propio ? '' : U.urgencia(D.diasDe(p, ahora))}">${cuando}</small>` : ''}</span>` : '<small>Sin paso anotado</small>'}
      ${U.estadoCambio(x)}${botones}</span></li>`;
  }
  const claveFondo = (f) => [f.organismo, f.linea || ''].join('|');
  function fondo(f, ahora, tipo) {
    const dias = D.diasDe(f, ahora), botones = !puedeFondo || f._guardando || f._error ? '' : `<span class="opciones">${tipo === 'fuera' ? boton('decidir', 'Volver a la lista') : tipo === 'elegido' ? boton('no', 'Ya no voy a postular', true) : boton('postular', 'Voy a postular') + boton('no', 'No voy a postular', true)}</span>`;
    return `<li data-fondo="${U.esc(claveFondo(f))}"${U.atributosCambio(f)}><span class="cuando ${tipo === 'fuera' ? '' : U.urgencia(dias)}">${dias == null || dias < 0 ? '' : D.textoDias(dias)}</span>
      <span class="que">${U.enlace(f.enlace, f.organismo)}<small>${U.esc([f.linea, f.proyecto].filter(Boolean).join(', '))}</small>${U.estadoCambio(f)}${botones}</span></li>`;
  }
  function fondos(p, ahora) {
    const f = D.fondos(p, ahora), lista = (xs, tipo) => `<ul class="filas">${xs.map((x) => fondo(x, ahora, tipo)).join('')}</ul>`;
    const abiertos = f.elegidos.concat(f.porDecidir);
    return `<section class="sec p-ambar" data-ancla="fondos"><h2>Fondos</h2>${abiertos.length ? G.tiempo(abiertos.map((x) => ({ dias: D.diasDe(x, ahora), texto: x.organismo })), ahora) : '<p class="vacio">No hay fondos abiertos con fecha.</p>'}
      ${f.elegidos.length ? `<h3>Vas a postular</h3>${lista(f.elegidos, 'elegido')}` : ''}
      ${f.cerca.length ? `${puedeFondo || f.elegidos.length ? '<h3>Los que cierran antes</h3>' : ''}${lista(f.cerca, '')}` : ''}
      ${f.resto.length || f.fuera.length ? `<div class="plegables">${f.resto.length ? `<details data-plegable="mas-fondos"><summary>Ver más <span>${f.resto.length}</span></summary>${lista(f.resto, '')}</details>` : ''}${f.fuera.length ? `<details data-plegable="fuera"><summary>No vas a postular <span>${f.fuera.length}</span></summary>${lista(f.fuera, 'fuera')}</details>` : ''}</div>` : ''}</section>`;
  }
  const grupo = (id, titulo, xs) => (xs.length ? `<details data-plegable="${id}"><summary>${titulo} <span>${xs.length}</span></summary>
      <ul class="filas">${xs.map((x) => `<li${U.atributosCambio(x)}><span class="que">${id === 'ideas' ? U.esc(x.nombre) : nombre(x, id)}${x.disciplina ? `<small>${U.esc(x.disciplina)}</small>` : ''}${U.estadoCambio(x)}</span></li>`).join('')}</ul></details>` : '');

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.proyectos = function (v, d) {
    const p = d.proyectos, ahora = Date.now();
    if (!p || !p.ok) { v.innerHTML = `<header class="titulo"><h1>Proyectos</h1></header>${U.falta('Tus proyectos necesitan algo', p && p.falta)}`; return; }
    const sabe = d.puede || [];
    puede = !!d.cambios; puedePaso = sabe.includes('proyecto_paso'); puedeFondo = sabe.includes('fondo_estado');
    const g = D.separarProyectos(p, ahora);
    v.onclick = (e) => {
      if (A.tocarFalla(e)) return;
      const n = e.target.closest('[data-nombre]'), b = e.target.closest('[data-a]');
      if (n) return A.proyecto({ nombre: n.dataset.nombre }, n.dataset.grupo);
      if (!b) return;
      const deProyecto = b.closest('[data-proyecto]'), deFondo = b.closest('[data-fondo]');
      if (deProyecto) { const x = g.activos.find((y) => y.nombre === deProyecto.dataset.proyecto); return b.dataset.a === 'hecho' ? A.pasoHecho(x) : A.paso(x.paso && x.paso.origen === 'fondo' ? { nombre: x.nombre } : x); }
      if (deFondo) A.fondo((p.fondosTodos || []).concat(p.fondosFuera || []).find((f) => claveFondo(f) === deFondo.dataset.fondo), b.dataset.a);
    };
    v.innerHTML = `<header class="titulo"><h1>Proyectos</h1><p>${g.activos.length} ${g.activos.length === 1 ? 'activo' : 'activos'}</p></header>
      <div class="dos">
        <section class="sec"><h2>Activos</h2>${g.activos.length ? `<ul class="filas proyectos">${g.activos.map((x) => activo(x, ahora)).join('')}</ul>` : '<p class="vacio">No tienes proyectos activos.</p>'}</section>
        ${fondos(p, ahora)}
      </div>
      <div class="plegables">${grupo('pausa', 'En pausa', g.pausa)}${grupo('terminados', 'Terminados', g.terminados)}${grupo('ideas', 'Ideas', g.ideas)}</div>`;
  };
})();
