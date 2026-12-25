// ÓRBITA · Proyectos: en qué estás trabajando, elegir otros de los que tienes en pausa o como idea, y los fondos para decidir.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  let puede = false, puedePaso = false, puedeFondo = false, puedeNuevo = false, puedeEnviado = false;
  let cuales = 'decidir', turno = 0;   // lo elegido en cada grupo de pestañas sigue elegido al repintar
  const nombre = (x, g) => (puede ? `<button class="nombre" data-grupo="${g}" data-nombre="${U.esc(x.nombre)}">${U.esc(x.nombre)}</button>` : U.esc(x.nombre));
  const boton = (a, texto, tenue) => `<button class="enlace ${tenue ? 'tenue' : ''}" data-a="${a}">${texto}</button>`;
  const pestanas = (cual, xs, elegida) => `<div class="pestanas" role="tablist">${xs.filter((x) => x[2] != null).map(([id, t, n]) => `<button role="tab" aria-selected="${id === elegida}" data-${cual}="${id}">${t}<span>${n}</span></button>`).join('')}</div>`;

  // ---------- en qué estoy trabajando ----------
  function activo(x, ahora) {
    const p = x.paso, propio = p && p.origen !== 'fondo', dias = p ? D.diasDe(p, ahora) : null;
    const cuando = p ? (propio ? D.textoPaso(p, ahora) : dias != null ? 'Cierra ' + D.textoDias(dias) : '') : '', quieto = x._guardando || x._error;
    return `<li data-proyecto="${U.esc(x.nombre)}"${U.atributosCambio(x)}><span class="que"><span class="cab-proy"><b>${nombre(x, 'activos')}</b>${puede && !quieto ? '<button class="chico" data-a="pausar">Pausar</button>' : ''}</span>
      ${p ? `<span class="paso"><i>Siguiente paso</i>${U.enlace(p.enlace, p.texto)}${cuando ? `<small class="${propio ? '' : U.urgencia(dias)}">${cuando}</small>` : ''}</span>` : '<small>Todavía no tiene siguiente paso.</small>'}
      ${U.estadoCambio(x)}${puedePaso && !quieto ? `<span class="opciones">${propio ? boton('hecho', 'Ya lo hice') + boton('paso', 'Cambiar', true) : boton('paso', 'Ponerle un paso y una fecha')}</span>` : ''}</span></li>`;
  }
  const fila = (x, id) => `<li data-proyecto="${U.esc(x.nombre)}"${U.atributosCambio(x)}><span class="que">${id === 'ideas' ? U.esc(x.nombre) : nombre(x, id)}${x.disciplina ? `<small>${U.esc(x.disciplina)}</small>` : ''}${U.estadoCambio(x)}</span>${puede && id === 'terminados' && !x._guardando && !x._error ? '<button class="chico" data-a="activar">Retomar</button>' : ''}</li>`;
  const guardados = (g) => `<div class="plegables">${[['pausa', 'En pausa'], ['ideas', 'Ideas'], ['terminados', 'Terminados']].filter(([k]) => g[k].length).map(([k, t]) => `<details data-plegable="${k}"><summary>${t} <span>${g[k].length}</span></summary><ul class="filas compactas">${g[k].map((x) => fila(x, k)).join('')}</ul></details>`).join('')}</div>`;

  // Una hoja con todos y un interruptor por proyecto. Se guarda al cerrarla, solo lo que cambió.
  function hoja(g) {
    const dl = document.getElementById('dialogo'), grupos = [['Activos', g.activos, true], ['En pausa', g.pausa, false], ['Ideas', g.ideas, false]].filter((x) => x[1].length);
    let n = 0; const uno = (x, on) => `<li><label class="que" for="sw-${++n}">${U.esc(x.nombre)}${x.disciplina ? `<small>${U.esc(x.disciplina)}</small>` : ''}</label><button class="switch" id="sw-${n}" role="switch" aria-checked="${on}" aria-label="${U.esc(x.nombre)}" data-switch="${U.esc(x.nombre)}" data-era="${on}"></button></li>`;
    dl.innerHTML = `<h2>¿En qué estás trabajando?</h2><p>Enciende los proyectos en los que trabajas ahora. Los que apagues quedan en pausa.</p>
      <div class="lista-switch">${grupos.map(([t, xs, on]) => `<h3>${t}</h3><ul class="filas">${xs.map((x) => uno(x, on)).join('')}</ul>`).join('')}</div>
      ${puedeNuevo ? '<p><button class="enlace" data-nuevo>Agregar un proyecto</button></p>' : ''}<div class="botones"><button class="btn primario" data-cerrar>Listo</button></div>`;
    let hecho = false;
    const guardar = () => {
      if (hecho) return; hecho = true; dl.onclick = null;
      A.elegirProyectos([...dl.querySelectorAll('[data-switch]')].filter((s) => s.getAttribute('aria-checked') !== s.dataset.era).map((s) => ({ nombre: s.dataset.switch, estado: s.dataset.era === 'true' ? 'pausa' : 'activo' })));
    };
    dl.onclick = (e) => {
      const s = e.target.closest('[data-switch]');
      if (s) s.setAttribute('aria-checked', s.getAttribute('aria-checked') !== 'true');
      else if (e.target.closest('[data-cerrar]')) dl.close();
      else if (e.target.closest('[data-nuevo]')) { guardar(); dl.close(); A.proyectoNuevo(); }
    };
    dl.onclose = guardar;
    dl.showModal();
  }

  // ---------- fondos ----------
  const claveFondo = (f) => [f.organismo, f.linea || ''].join('|');
  // gratis: true, false o null (la planilla no lo dice). Sin el dato (cerebro anterior) no se muestra nada.
  const inscripcion = (f) => (f.gratis === undefined ? '' : f.gratis === true ? '<small class="lv-ok">Inscripción gratis</small>' : f.gratis === false ? '<small class="lv-warn">Cobra inscripción</small>' : '<small class="lv-off">Por confirmar si cobra inscripción</small>');
  const mio = (f) => U.esc([f.proyecto ? 'Con ' + f.proyecto : '', f.premio].filter(Boolean).join('. '));
  function fondo(f, ahora, tipo) {
    const dias = D.diasDe(f, ahora), quieto = f._guardando || f._error, [dia, mes] = f.fecha ? D.fechaCorta(f.fecha).split(' ') : ['', ''];
    const botones = !puedeFondo || quieto || tipo === 'enviados' ? '' : `<span class="opciones">${tipo === 'fuera' ? boton('decidir', 'Volver a pensarlo') : tipo === 'elegido' ? (puedeEnviado ? boton('enviado', 'Ya lo envié') : '') + boton('no', 'Ya no voy', true) : boton('postular', 'Voy a postular') + boton('no', 'No voy', true)}</span>`;
    return `<li data-fondo="${U.esc(claveFondo(f))}"${U.atributosCambio(f)}>${dia ? `<span class="tile ${tipo === 'fuera' ? '' : U.urgencia(dias)}"><b>${dia}</b>${mes}</span>` : ''}
      <span class="que">${U.enlace(f.enlace, f.organismo)}<small>${U.esc(f.linea || '')}</small><small>${mio(f)}</small>${tipo === 'enviados' ? `<small class="lv-ok">${U.esc(f.estado)}</small>` : tipo === 'fuera' ? '' : inscripcion(f)}${U.estadoCambio(f)}${botones}</span></li>`;
  }
  function tarjeta(xs, ahora) {
    turno = Math.max(0, Math.min(turno, xs.length - 1)); const f = xs[turno]; if (!f) return '<p class="vacio">Ya decidiste todos.</p>';
    return `<div class="decidir" data-fondo="${U.esc(claveFondo(f))}"${U.atributosCambio(f)}><p class="pie">${turno + 1} de ${xs.length} por decidir</p><h3>${U.enlace(f.enlace, f.organismo)}</h3><p class="sub">${U.esc(f.linea || '')}</p>
      <dl><dt>Cierra</dt><dd>${D.fechaCorta(f.fecha)}, ${D.textoDias(D.diasDe(f, ahora))}</dd>${f.proyecto ? `<dt>Con</dt><dd>${U.esc(f.proyecto)}</dd>` : ''}${f.premio ? `<dt>Ganas</dt><dd>${U.esc(f.premio)}</dd>` : ''}${f.gratis === undefined ? '' : `<dt>Inscripción</dt><dd>${f.gratis === true ? 'Gratis' : f.gratis === false ? 'Cobra' : 'Por confirmar si cobra'}</dd>`}</dl>${f.porque ? `<p>${U.esc(f.porque)}</p>` : ''}
      ${U.estadoCambio(f)}${puedeFondo && !f._guardando && !f._error ? '<div class="botones"><button class="btn primario" data-a="postular">Voy a postular</button><button class="btn" data-a="no">No voy</button></div>' : ''}${xs.length > 1 ? `<p class="pasar">${boton('pasar', 'Ver el siguiente', true)}</p>` : ''}</div>`;
  }
  function fondos(p, ahora) {
    const f = D.fondos(p, ahora), env = p.fondosEnviados || [], li = (xs, tipo) => `<ul class="filas fondos">${xs.map((x) => fondo(x, ahora, tipo)).join('')}</ul>`;
    const grupos = { decidir: f.porDecidir, elegido: f.elegidos, enviados: env, fuera: f.fuera };
    const nada = { decidir: 'Ya decidiste todos.', elegido: 'Todavía no eliges ninguno. Los que marques "Voy a postular" quedan aquí, con lo que falta para enviarlos.', enviados: 'Nada enviado.', fuera: 'No has descartado ninguno.' };
    if (cuales === 'enviados' && !p.fondosEnviados) cuales = 'decidir';
    const xs = grupos[cuales];
    const cuerpo = !xs.length ? `<p class="vacio">${nada[cuales]}</p>` : cuales === 'decidir' ? tarjeta(xs, ahora) : li(xs, cuales);
    return `<section class="sec p-ambar" data-ancla="fondos"><h2>Fondos</h2>${pestanas('fondos', [['decidir', 'Por decidir', f.porDecidir.length], ['elegido', 'Voy', f.elegidos.length], ['enviados', 'Enviados', p.fondosEnviados ? env.length : null], ['fuera', 'No voy', f.fuera.length]], cuales)}${cuerpo}</section>`;
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.proyectos = function (v, d) {
    const p = d.proyectos, ahora = Date.now();
    if (!p || !p.ok) { v.innerHTML = `<header class="titulo"><h1>Proyectos</h1></header>${U.falta('Tus proyectos necesitan algo', p && p.falta)}`; return; }
    const sabe = d.puede || [];
    puede = !!d.cambios; puedePaso = sabe.includes('proyecto_paso'); puedeFondo = sabe.includes('fondo_estado'); puedeNuevo = sabe.includes('proyecto_nuevo'); puedeEnviado = sabe.includes('fondo_enviado');
    const g = D.separarProyectos(p, ahora), repintar = () => window.OrbitaVistas.proyectos(v, d);
    v.onclick = (e) => {
      if (A.tocarFalla(e)) return;
      const u = e.target.closest('[data-fondos]'), n = e.target.closest('[data-nombre]'), b = e.target.closest('[data-a]');
      if (u) { cuales = u.dataset.fondos; return repintar(); }
      if (n) return A.proyecto({ nombre: n.dataset.nombre }, n.dataset.grupo);
      if (!b) return;
      if (b.dataset.a === 'elegir') return hoja(g);
      if (b.dataset.a === 'nuevo') return A.proyectoNuevo();
      if (b.dataset.a === 'pasar') { turno = (turno + 1) % Math.max(1, D.fondos(p, ahora).porDecidir.length); return repintar(); }
      const deProyecto = b.closest('[data-proyecto]'), deFondo = b.closest('[data-fondo]');
      if (deProyecto) {
        const nom = deProyecto.dataset.proyecto, x = g.activos.find((y) => y.nombre === nom);
        if (b.dataset.a === 'activar' || b.dataset.a === 'pausar') return A.tocar('proyecto_estado', { nombre: nom, estado: b.dataset.a === 'activar' ? 'activo' : 'pausa' }, b.dataset.a === 'activar' ? 'Ahora trabajas en ' + nom : nom + ' quedó en pausa');
        return b.dataset.a === 'hecho' ? A.pasoHecho(x) : A.paso(x.paso && x.paso.origen === 'fondo' ? { nombre: x.nombre } : x);
      }
      if (deFondo) A.fondo((p.fondosTodos || []).concat(p.fondosFuera || []).find((f) => claveFondo(f) === deFondo.dataset.fondo), b.dataset.a);
    };
    const hay = g.activos.length + g.pausa.length + g.ideas.length;
    v.innerHTML = `<header class="titulo"><h1>Proyectos</h1></header>
      <div class="dos"><section class="sec"><h2>Estoy trabajando en<span class="dato">${g.activos.length}</span></h2>${g.activos.length ? `<ul class="filas proyectos">${g.activos.map((x) => activo(x, ahora)).join('')}</ul>` : '<p class="vacio">Nada por ahora. Elige en qué estás trabajando.</p>'}
        ${puede && hay ? '<button class="btn ancho" data-a="elegir">Elegir en qué trabajo</button>' : puedeNuevo ? '<button class="enlace" data-a="nuevo">Agregar un proyecto</button>' : ''}
        ${guardados(g)}</section>
        ${fondos(p, ahora)}
      </div>`;
  };
})();
