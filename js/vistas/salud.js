// ÓRBITA · Salud (pestaña dentro de Ejercicio): sueño por partes, pulso en reposo, pasos y ficha médica.
// Todo sale de este celular por el puente OrbitaNativo: nada de aquí pasa por el cerebro ni por la memoria de la app (js/api.js).
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, G = window.OrbitaGraficos, N = window.OrbitaNativo;
  const hay = !!(N && typeof N.leerSalud === 'function');
  const FRESCO = 5 * 60e3;
  let leido = null, leidoEn = 0, leyendo = 0, vista = null, cabeza = '', planilla = null;   // planilla: el sueño que guardó el cerebro (mínimo, y respaldo si el celular no puede leer)

  // ---------- lectura ----------
  function pedir() { if (Date.now() - leyendo < 20e3) return; leyendo = Date.now(); N.leerSalud(); }
  window.__orbitaSalud = (texto) => {
    leyendo = 0; leidoEn = Date.now();
    try { leido = JSON.parse(texto); } catch (e) { leido = { error: 'No pude leer Health Connect.' }; }
    repintar();
  };
  const abierta = () => /^#ejercicio\/salud$/.test(location.hash);
  function repintar() { if (vista && abierta()) pintar(vista, cabeza, planilla); }
  if (hay) {
    addEventListener('orbita-salud', () => { leyendo = 0; pedir(); });   // recién se dieron permisos
    document.addEventListener('visibilitychange', () => { if (!document.hidden && abierta()) pedir(); });
  }

  // ---------- partes ----------
  const SIN = 'Sin datos todavía.';
  const diaMes = (f) => Number(f.slice(8, 10)) + '/' + Number(f.slice(5, 7));
  const seccion = (color, titulo, valor, dentro) => `<section class="sec ${color}"><h2>${titulo}${valor ? `<span class="valor">${valor}</span>` : ''}</h2>${dentro}</section>`;
  const vacio = (t) => `<p class="vacio">${U.esc(t)}</p>`;
  const permiso = (que) => `<p class="vacio">Falta tu permiso para leer ${que}.</p><button class="enlace" data-permisos>Dar permiso</button><p class="pie">Si no se abre nada, actívalo en Health Connect, Permisos de apps, Órbita.</p>`;
  const falta = (d, que) => (d.falta || []).includes(que);
  const activar = (que) => `${SIN} En Samsung Health, Ajustes, Health Connect: deja ${que}.`;

  function sueno(d) {
    // sin lectura del celular se muestra lo que ya está en la planilla: siempre un solo total por noche
    if (falta(d, 'sueno')) return delCerebro_(permiso('el sueño')) || seccion('p-lila', 'Sueño', '', permiso('el sueño'));
    if (d.sueno_error) return delCerebro_() || seccion('p-lila', 'Sueño', '', vacio(d.sueno_error));
    const s = d.sueno; if (!s) return delCerebro_() || seccion('p-lila', 'Sueño', '', vacio(activar('Sueño activado')));
    const minimo = (planilla && planilla.minimo) || 0, con = (s.dias || []).filter((x) => x.horas > 0), poco = !!minimo && s.fecha === d.hoy && s.min < minimo * 60;
    const xs = s.partes, vieja = s.fecha !== d.hoy ? `Noche del ${diaMes(s.fecha)}. La de hoy todavía no llega.` : '';
    const partes = xs.length > 1 ? `En ${xs.length} partes: ${D.enLista(xs.map((x) => D.horasMin(x.min)))}` : '';
    return seccion('p-lila', 'Sueño', D.horasMin(s.min), `${vieja ? `<p class="sub">${vieja}</p>` : ''}${partes ? `<p class="sub">${partes}</p>` : ''}${G.noche(xs)}${poco ? bajo(minimo) : ''}
      ${con.length > 1 ? `<h3>Tus últimas 7 noches</h3>${G.sueno(s.dias, minimo)}<p class="sub">Promedio: ${horas(con.reduce((a, x) => a + x.horas, 0) / con.length)}</p>` : ''}${sinMandar()}`);
  }
  const horas = (n) => String(Math.round(n * 10) / 10).replace('.', ',') + ' h';
  const bajo = (m) => `<p class="sub lv-warn">Bajo tu mínimo de ${horas(m)}. Si hoy tienes un entreno fuerte, el plan te puede proponer moverlo.</p>`;
  // El sueño que guardó el cerebro. En el celular es solo el respaldo; en la web, que no lee el reloj, sale en Entreno.
  function delCerebro(s, abajo = '') {
    if (!s || !s.ok) return '';
    const a = s.anoche, poco = a && s.minimo && a.horas < s.minimo;
    const arriba = a ? `<p class="destacado">${horas(a.horas)} anoche</p>${poco ? bajo(s.minimo) : ''}`
      : s.ultimo ? vacio(`Anoche todavía no llega. La última fue de ${horas(s.ultimo.horas)}, el ${diaMes(s.ultimo.fecha)}.`) : vacio('Todavía no llega ninguna noche del reloj.');
    return seccion('p-lila', 'Sueño', '', `${arriba}${(s.dias || []).some((x) => x.horas > 0) ? G.sueno(s.dias, s.minimo) : ''}${s.promedio ? `<p class="sub">Promedio de 7 noches: ${horas(s.promedio)}</p>` : ''}${abajo}`);
  }
  const delCerebro_ = (abajo) => (planilla && planilla.ok && (planilla.dias || []).some((x) => x.horas > 0) ? delCerebro(planilla, abajo) : '');
  // Se lee bien, pero no llegó a la planilla: el plan de entreno no lo ve.
  function sinMandar() { let e = ''; try { e = JSON.parse(N.salud()).sueno_error || ''; } catch (x) { /* sin estado */ } return e ? `<p class="pie">${U.esc(e)}</p>` : ''; }
  function pulso(d) {
    if (falta(d, 'pulso')) return seccion('p-rosa', 'Pulso en reposo', '', permiso('el pulso'));
    if (d.pulso_error) return seccion('p-rosa', 'Pulso en reposo', '', vacio(d.pulso_error));
    const p = d.pulso; if (!p) return seccion('p-rosa', 'Pulso en reposo', '', vacio(activar('Frecuencia cardiaca activada')) + '<p class="pie">El reloj tiene que medir el pulso solo, también mientras duermes.</p>');
    const u = p.dias[p.dias.length - 1], r = D.rangoNormal(p.dias), noche = p.fuente === 'noche';
    return seccion('p-rosa', 'Pulso en reposo', `${u.lpm}<i>lpm</i>`, `${u.fecha !== d.hoy ? `<p class="sub">Del ${diaMes(u.fecha)}. El de hoy todavía no llega.</p>` : ''}
      <p class="sub">${r ? (r[0] === r[1] ? `Lo normal en ti: ${r[0]}` : `Lo normal en ti: ${r[0]} a ${r[1]}`) : 'Con 6 noches te digo cuál es tu normal.'}</p>${G.pulso(D.ultimosDias(p.dias, d.hoy, 7))}
      ${noche ? '<p class="pie">Es el promedio de tu pulso mientras dormías. Puede no ser igual al de Samsung Health, que no comparte el suyo.</p>' : ''}`);
  }
  function pasos(d) {
    if (falta(d, 'pasos')) return seccion('', 'Pasos', '', permiso('los pasos'));
    if (d.pasos_error) return seccion('', 'Pasos', '', vacio(d.pasos_error));
    if (!d.pasos) return seccion('', 'Pasos', '', vacio(activar('Pasos activado')));
    const h = d.pasos[d.pasos.length - 1].pasos;
    return seccion('', 'Pasos', h == null ? '' : `${D.miles(h)}<i>hoy</i>`, (h == null ? vacio('Los de hoy todavía no llegan.') : '') + G.pasos(d.pasos));
  }

  // ---------- ficha médica ----------
  const SANGRE = ['Sin confirmar', 'O positivo', 'O negativo', 'A positivo', 'A negativo', 'B positivo', 'B negativo', 'AB positivo', 'AB negativo'];
  const CAMPOS = [['sangre', 'Tipo de sangre', SANGRE], ['alergias', 'Alergias'], ['remedios', 'Remedios que tomas'], ['lesiones', 'Lesiones u operaciones'], ['contacto', 'Contacto de emergencia'], ['prevision', 'Fonasa o isapre', ['Fonasa', 'Isapre', 'Particular']]];
  function leerFicha() { try { return JSON.parse(N.ficha()); } catch (e) { return null; } }
  function ficha() {
    const f = leerFicha(), algo = f && CAMPOS.some(([k]) => f[k]);
    return `<section class="sec p-gris ficha"><details data-plegable="ficha"><summary><h2>Ficha médica<span class="abrir"></span></h2><p class="sub">Guardada solo en este celular</p></summary>
      ${f ? `<dl>${CAMPOS.map(([k, t]) => `<dt>${t}</dt><dd${f[k] ? '' : ' class="nada"'}>${U.esc(f[k] || 'Sin llenar')}</dd>`).join('')}</dl>${algo ? '<button class="btn ancho" data-ficha>Cambiar</button>' : '<button class="btn primario ancho" data-pegar>Pegar mi ficha</button><button class="btn ancho" data-ficha>Escribirla</button>'}
      <p class="pie">Si desinstalas Órbita o cambias de celular, hay que escribirla de nuevo.</p>` : vacio('No pude leer la ficha de este celular.')}</details></section>`;
  }
  const editar = (y, nota) => { const f = y || leerFicha() || {}; U.formulario({ titulo: 'Ficha médica', nota: nota || 'Queda guardada solo en este celular.', si: 'Guardar',
    campos: CAMPOS.map(([id, nombre, op]) => ({ id, nombre, valor: f[id], ...(op ? { opciones: [['', 'Sin llenar']].concat(op.map((x) => [x, x])) } : { largo: true }) })),
    enviar: (x) => { document.getElementById('dialogo').innerHTML = ''; const ok = N.guardarFicha(JSON.stringify(x)); U.toast(ok ? 'Ficha guardada en este celular' : 'No se guardó.', ok ? null : { texto: 'Reintentar', hacer: () => editar(x) }); repintar(); } }); };

  // La ficha escrita como texto en el chat ("Alergias: …", una por línea): la copia, la pega aquí, la revisa y recién ahí se guarda.
  const ETIQUETAS = [['sangre', 'tipo de sangre'], ['alergias', 'alergias?'], ['remedios', 'remedios?(?: que tomas)?'], ['lesiones', 'lesiones(?: u operaciones)?'], ['contacto', 'contacto(?: de emergencia)?'], ['prevision', 'fonasa o isapre|previsi[oó]n']];
  function deTexto(t) {
    const f = {}; let k = '';
    String(t || '').split(/\r?\n/).forEach((linea) => {
      const l = linea.replace(/\*\*/g, '').replace(/^\s*[-•]\s*/, '').trim(), e = ETIQUETAS.find(([, x]) => new RegExp('^(?:' + x + ')\\s*:', 'i').test(l));
      if (e) { k = e[0]; f[k] = l.slice(l.indexOf(':') + 1).trim(); } else if (!l || CAMPOS.find(([id]) => id === k)?.[2]) k = ''; else if (k) f[k] = (f[k] ? f[k] + '\n' : '') + l;
    });
    CAMPOS.forEach(([id, , op]) => { if (op && f[id]) { const y = f[id].toLowerCase().replace(/\./g, '') + ' '; f[id] = op.find((x) => y.startsWith(x.toLowerCase() + ' ')) || ''; } });
    return Object.values(f).some(Boolean) ? f : null;
  }
  function pegar() { const f = deTexto(N.copiado()); if (f) editar(f, 'Revisa que esté todo bien y toca Guardar. Queda solo en este celular.'); else U.toast('No encontré una ficha copiada. Copia el mensaje del chat y toca de nuevo.'); }

  // ---------- la pestaña ----------
  function pintar(v, arriba, delCerebro) {
    vista = v; cabeza = arriba; planilla = delCerebro;
    if (!leido || Date.now() - leidoEn > FRESCO) pedir();
    const estaba = v.querySelector('[data-plegable="ficha"]'), abiertaFicha = estaba && estaba.open, d = leido;
    v.innerHTML = `${arriba}${pestanas(true)}<div class="salud">
      ${!d ? '<p class="vacio">Leyendo del reloj…</p>' : d.error ? vacio(d.error) + delCerebro_() : sueno(d) + pulso(d) + pasos(d)}${ficha()}</div>`;
    if (abiertaFicha) v.querySelector('[data-plegable="ficha"]').open = true;
    v.onclick = (e) => { if (e.target.closest('[data-permisos]')) N.permisosSalud(); else if (e.target.closest('[data-pegar]')) pegar(); else if (e.target.closest('[data-ficha]')) editar(); };
  }
  // Las dos pestañas de Ejercicio. Son enlaces: "atrás" vuelve a Entreno. En la web, sin el celular, no hay pestaña Salud.
  const pestanas = (salud) => (hay ? `<nav class="pestanas dos-pestanas" aria-label="Ejercicio"><a href="#ejercicio"${salud ? '' : ' aria-current="page"'}>Entreno</a><a href="#ejercicio/salud"${salud ? ' aria-current="page"' : ''}>Salud</a></nav>` : '');

  window.OrbitaSalud = { hay, abierta: () => hay && abierta(), pintar, pestanas, delCerebro, deTexto };
})();
