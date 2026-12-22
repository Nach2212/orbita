// ÓRBITA · conexión con el cerebro + login con Google
(function () {
  const C = window.ORBITA_CONFIG;
  const params = new URLSearchParams(location.search);
  const DEMO = params.has('demo') || C.CEREBRO_URL.startsWith('PEGA_');
  const K_TOKEN = 'orbita.token', K_CACHE = 'orbita.cache.';

  // ---------- almacenamiento seguro (puede fallar en modo incógnito) ----------
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const borrar = (k) => { try { localStorage.removeItem(k); } catch (e) {} };

  // ---------- token de Google ----------
  function expDe(jwt) {
    try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; }
    catch (e) { return 0; }
  }
  function tokenVigente() {
    const t = leer(K_TOKEN);
    return t && expDe(t) > Date.now() + 60000 ? t : null;
  }

  const ESPERA_LOGIN_MS = 20e3, ESPERA_CEREBRO_MS = 60e3;
  let esperandoToken = [], relojToken = null, listoGoogle = null, avisarEntrada = () => {};

  // Pide un token nuevo en silencio (auto_select). Entrega null si hace falta apretar el botón,
  // y falla si no hay conexión con Google. Nunca queda esperando: el aviso de Google se puede ignorar
  // sin que avise, así que hay un límite de tiempo.
  function pedirToken() {
    return new Promise((ok, mal) => {
      esperandoToken.push({ ok, mal });
      if (esperandoToken.length > 1) return;
      prepararGoogle().then(() => {
        relojToken = setTimeout(() => { google.accounts.id.cancel(); entregar(null); }, ESPERA_LOGIN_MS);
        google.accounts.id.prompt((n) => {
          const cerrado = n.isDismissedMoment && n.isDismissedMoment() && n.getDismissedReason() !== 'credential_returned';
          if (cerrado || (n.isNotDisplayed && n.isNotDisplayed()) || (n.isSkippedMoment && n.isSkippedMoment())) entregar(null);
        });
      }).catch((e) => entregar(null, e));
    });
  }
  function entregar(token, error) {
    clearTimeout(relojToken);
    const e = esperandoToken; esperandoToken = [];
    e.forEach((x) => (error ? x.mal(error) : x.ok(token)));
  }

  // Carga y configura el login una sola vez; si falla (sin internet), el próximo intento parte de nuevo.
  function prepararGoogle() {
    if (!listoGoogle) {
      listoGoogle = cargarScriptGoogle().then(() => google.accounts.id.initialize({
        client_id: C.CLIENT_ID,
        auto_select: true,
        use_fedcm_for_prompt: true,
        cancel_on_tap_outside: false,
        callback: (r) => { guardar(K_TOKEN, r.credential); entregar(r.credential); avisarEntrada(); },
      }));
      listoGoogle.catch(() => { listoGoogle = null; });
    }
    return listoGoogle;
  }

  function cargarScriptGoogle() {
    return new Promise((ok, mal) => {
      if (window.google && google.accounts) return ok();
      const s = document.createElement('script');
      const falla = () => { clearTimeout(reloj); s.remove(); mal(new Error('No hay conexión con el login de Google')); };
      const reloj = setTimeout(falla, 15e3);
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => { clearTimeout(reloj); ok(); }; s.onerror = falla;
      document.head.appendChild(s);
    });
  }

  async function pedirAlCerebro(cuerpo) {
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), ESPERA_CEREBRO_MS);
    try {
      // text/plain = pedido "simple": Apps Script lo acepta sin bloqueo CORS
      const r = await fetch(C.CEREBRO_URL, { method: 'POST', body: JSON.stringify(cuerpo), redirect: 'follow', signal: corte.signal });
      if (!r.ok) throw new Error('respondió ' + r.status);
      const texto = await r.text();
      try { return JSON.parse(texto); } catch (e) { throw new Error('respondió algo que no son datos'); }
    } catch (e) {
      throw corte.signal.aborted ? new Error('no respondió en un minuto') : e;
    } finally { clearTimeout(reloj); }
  }

  // ---------- llamada al cerebro ----------
  async function llamar(accion, extra) {
    if (DEMO) return window.OrbitaDemo.responder(accion, extra);
    let token = tokenVigente() || await pedirToken();
    if (!token) throw Object.assign(new Error('Necesitas entrar'), { codigo: 'sin_login' });
    const j = await pedirAlCerebro({ token, accion, ...extra });
    if (!j.ok && j.error === 'sin_acceso') {
      borrar(K_TOKEN);
      throw Object.assign(new Error('Esta cuenta no tiene acceso a Órbita'), { codigo: 'sin_acceso' });
    }
    if (!j.ok) throw Object.assign(new Error(j.detalle || j.error), { codigo: j.error });
    return j;
  }

  // ---------- datos con memoria: abre al tiro con lo último guardado ----------
  async function todo(alLlegar) {
    const guardado = leer(K_CACHE + 'todo');
    // lo guardado puede ser de una versión anterior: si no se puede mostrar, igual se piden los datos nuevos
    if (guardado) try { alLlegar(guardado, { desdeMemoria: true }); } catch (e) { borrar(K_CACHE + 'todo'); console.error(e); }
    const nuevo = await llamar('todo');
    guardar(K_CACHE + 'todo', nuevo);
    alLlegar(nuevo, { desdeMemoria: false });
    return nuevo;
  }

  window.OrbitaAPI = {
    DEMO,
    tokenVigente,
    prepararGoogle,
    alEntrar(fn) { avisarEntrada = fn; },
    hayMemoria: () => !!leer(K_CACHE + 'todo'),
    llamar,
    todo,
    salir() { borrar(K_TOKEN); Object.keys(localStorage).filter((k) => k.startsWith(K_CACHE)).forEach(borrar); if (window.google) google.accounts.id.disableAutoSelect(); },
    orden: (aparato, orden) => llamar('orden', { aparato, orden }),
  };
})();
