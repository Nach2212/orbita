// ÓRBITA · la app: arranque, navegación y refresco. Cada pantalla vive en js/vistas/.
(function () {
  const C = window.ORBITA_CONFIG, API = window.OrbitaAPI, U = window.OrbitaUI, V = window.OrbitaVistas, A = window.OrbitaAcciones, K = window.OrbitaCambios;
  const $ = (s, el = document) => el.querySelector(s);
  const params = new URLSearchParams(location.search);
  const desdeNfc = params.get('nfc');

  // ---------- módulos: para sumar uno nuevo, se agrega aquí y se activa ----------
  const ICONOS = {
    hoy: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    casa: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    finanzas: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M7 15h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    ejercicio: '<svg viewBox="0 0 24 24"><path d="M13 4a2 2 0 1 0 0 .1M9 21l2-6 3 2v4M7 12l3-4 4 1 2 3 3 1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    proyectos: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const MODULOS = [
    { id: 'hoy', nombre: 'Hoy', activo: true, pintar: V.hoy },
    { id: 'casa', nombre: 'Casa', activo: true, pintar: V.casa },
    { id: 'finanzas', nombre: 'Finanzas', activo: true, pintar: V.finanzas },
    { id: 'ejercicio', nombre: 'Ejercicio', activo: () => !!(datos && datos.deporte), pintar: V.ejercicio },   // aparece cuando el cerebro nuevo está publicado
    { id: 'proyectos', nombre: 'Proyectos', activo: true, pintar: V.proyectos },
    { id: 'estado', nombre: 'Estado', activo: true, oculto: true, pintar: V.estado },   // se llega desde Hoy
    { id: 'revisar', nombre: 'Por revisar', activo: true, oculto: true, pintar: V.revisar },   // se llega desde Hoy y desde el aviso
  ];
  const activos = () => MODULOS.filter((m) => (typeof m.activo === 'function' ? m.activo() : m.activo));

  // crudo = lo último que mandó el cerebro; datos = eso más los cambios que todavía no trae (js/cambios.js)
  let crudo = null, datos = null, pedidoEn = 0, ultimaOk = 0, cargando = false, otraVez = null, ultimoError = '';
  const LO_QUE_CAMBIA = ['finanzas', 'movimientos', 'cobros', 'proyectos', 'deporte', 'cambios', 'revision'];
  const armar = () => { datos = crudo && K.aplicar(K.sinRevisados(crudo, API.revisados(), pedidoEn)); };
  function repintar() { armar(); pintar(); pintarSync(); }

  // ---------- arranque ----------
  async function iniciar() {
    if (API.NATIVO) {   // la app Android trae sus archivos adentro
      $('#telefono').hidden = false; $('#telefono').onclick = () => API.NATIVO.ajustes();
      return entrarApp();
    }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (API.DEMO) return entrarApp();
    API.alEntrar(entrarApp);
    const google = API.prepararGoogle();
    if (API.tokenVigente()) { google.catch(() => {}); return entrarApp(); }   // no espera a Google para abrir
    try { await google; } catch (e) {
      // sin internet: si este equipo ya tiene datos guardados, se muestran igual
      return API.hayMemoria() ? entrarApp() : mostrarLogin('Sin internet: no se pudo cargar el login de Google.');
    }
    mostrarLogin();
  }

  function mostrarLogin(error) {
    $('#app').hidden = true; $('#login').hidden = false;
    $('#login-error').textContent = error || '';
    if (window.google && google.accounts) {
      google.accounts.id.renderButton($('#google-btn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'es' });
      google.accounts.id.prompt();
    } else {
      $('#google-btn').innerHTML = '<button class="btn">Reintentar</button>';
      $('#google-btn button').onclick = () => location.reload();
    }
  }

  let yaDentro = false;
  function entrarApp() {
    $('#login').hidden = true; $('#app').hidden = false;
    if (yaDentro) { refrescar(); return; }   // al volver a entrar no se duplican los relojes ni los eventos
    yaDentro = true;
    pintarNav();
    window.addEventListener('hashchange', () => { pintarNav(); entrar(); $('#vista').focus({ preventScroll: true }); window.scrollTo(0, 0); alAncla(); });
    $('#refrescar').onclick = () => refrescar(true);
    A.alCambiar({ datos: () => datos, repintar, guardado: () => { if (crudo) API.recordar(K.aplicar(crudo, { soloFirmes: true }), pedidoEn); refrescar(false, true); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && datos) repintar(); if (Date.now() - ultimaOk > 30e3) refrescarSolo(); });
    setInterval(refrescarSolo, C.REFRESCO_SEG * 1000);
    setInterval(pintarSync, 30e3);
    const m = API.memoria();
    if (m) {   // lo guardado puede ser de una versión anterior: si no se puede mostrar, igual se piden los datos nuevos
      try { crudo = m.datos; pedidoEn = m.pedidoEn; armar(); pintarNav(); entrar(); alAncla(); } catch (e) { API.olvidarMemoria(); crudo = datos = null; console.error(e); }
    }
    if (!datos) pintar();
    refrescar();
  }

  // "#proyectos/fondos" abre Proyectos en la parte de Fondos (así llega un aviso de plazo)
  const [seccion, ancla] = [() => location.hash.slice(1).split('/')[0], () => location.hash.split('/')[1]];
  const moduloActual = () => activos().find((m) => m.id === seccion()) || activos()[0];
  function alAncla() { const id = ancla(), x = id && $(`[data-ancla="${CSS.escape(id)}"]`); if (x) x.scrollIntoView(); }

  function pintarNav() {
    const actual = moduloActual();
    $('#nav').innerHTML = activos().filter((m) => !m.oculto).map((m) =>
      `<a href="#${m.id}" ${m === actual ? 'aria-current="page"' : ''}>${ICONOS[m.id]}<span>${m.nombre}</span></a>`).join('');
  }

  // los gráficos se dibujan al abrir una sección; el refresco de cada minuto no vuelve a animar
  let tEntrar;
  function entrar() {
    const v = $('#vista'); v.classList.add('entra'); pintar();
    clearTimeout(tEntrar); tEntrar = setTimeout(() => v.classList.remove('entra'), 900);
  }

  function pintar() {
    const v = $('#vista');
    if (!datos) {
      v.innerHTML = ultimoError ? U.falta('No pude traer tus datos', ultimoError)
        : '<div class="esqueleto" aria-label="Cargando"><i></i><i></i><i></i><i></i></div>';
      return;
    }
    // se repinta cada minuto: lo que estaba desplegado sigue desplegado
    const abiertos = [...v.querySelectorAll('details[open][data-plegable]')].map((x) => x.dataset.plegable);
    const m = moduloActual();
    v.onclick = null;
    m.pintar(v, datos);
    if (m.id === 'hoy' && desdeNfc === 'buenosdias' && !nfcVisto()) v.insertAdjacentHTML('afterbegin', `<p class="buenosdias">Buenos días, ${U.esc(C.NOMBRE)}.</p>`);
    abiertos.forEach((id) => { const x = v.querySelector(`[data-plegable="${id}"]`); if (x) x.open = true; });
  }
  let primeraNfc = true;
  function nfcVisto() {   // el saludo del NFC sale una vez por sesión, pero no desaparece al repintar
    try { if (primeraNfc && sessionStorage.getItem('nfcVisto')) return true; sessionStorage.setItem('nfcVisto', '1'); } catch (e) {}
    primeraNfc = false; return false;
  }

  // refresco automático: solo con la app a la vista (ni en segundo plano ni en la pantalla de login)
  function refrescarSolo() { if (!document.hidden && !$('#app').hidden) refrescar(); }

  // porCambio: después de guardar algo se piden solo las partes que pudieron cambiar.
  async function refrescar(manual, porCambio) {
    if (cargando) { otraVez = { porCambio: !!porCambio && (!otraVez || otraVez.porCambio) }; return; }
    cargando = true; $('#refrescar').classList.add('girando'); pintarSync();
    try {
      const r = await API.todo({ partes: porCambio && crudo ? LO_QUE_CAMBIA : null, fresco: manual });
      if (crudo && K.solapa(r.pedidoEn)) { if (!K.guardando() && !otraVez) otraVez = { porCambio: true }; }
      else {
        const primera = !datos;
        crudo = { ...(crudo || {}), ...r.datos }; pedidoEn = r.pedidoEn;
        K.llego(crudo, pedidoEn); armar(); API.recordar(K.aplicar(crudo, { soloFirmes: true }), pedidoEn);
        pintarNav(); if (primera) { entrar(); alAncla(); } else pintar();
        ultimaOk = Date.now();
      }
      ultimoError = '';
      if (manual) U.toast('Actualizado');
    } catch (e) {
      if (e.codigo === 'sin_login' || e.codigo === 'sin_acceso') { return mostrarLogin(e.codigo === 'sin_acceso' ? e.message : ''); }
      // el refresco solo corre cada minuto: el mismo problema se avisa una vez
      if (manual || !ultimoError) U.toast(!navigator.onLine ? 'Sin internet. Muestro lo último guardado.' : 'Cerebro: ' + (e.message || 'no responde'));
      ultimoError = e.message || String(e);
      if (!datos) pintar();
      console.error(e);
    } finally {
      cargando = false; $('#refrescar').classList.remove('girando'); pintarSync();
      if (otraVez) { const o = otraVez; otraVez = null; refrescar(false, o.porCambio); }   // hubo un cambio mientras llegaban datos viejos
    }
  }

  function pintarSync() {
    const el = $('#sync');
    if (API.DEMO) { el.innerHTML = '<span class="demo-tag">DEMO</span>'; return; }
    if (K.guardando()) { el.classList.remove('offline'); el.textContent = 'Guardando…'; el.onclick = null; return; }
    if (!ultimaOk && cargando) { el.classList.remove('offline'); el.textContent = pedidoEn ? 'Actualizando, datos de ' + U.hace(pedidoEn) : ''; el.onclick = null; return; }
    const viejo = !ultimaOk || Date.now() - ultimaOk > 3 * 60e3;
    el.classList.toggle('offline', viejo);
    el.textContent = !ultimaOk ? (datos || ultimoError ? 'sin conexión' : '') : viejo ? 'sin conexión · ' + U.hace(ultimaOk) : '';
    el.title = ultimoError; el.onclick = ultimoError ? () => U.toast('Cerebro: ' + ultimoError) : null;
  }

  iniciar();
})();
