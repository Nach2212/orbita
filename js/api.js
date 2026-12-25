// ÓRBITA · conexión con el cerebro + login con Google
(function () {
  const C = window.ORBITA_CONFIG;
  const params = new URLSearchParams(location.search);
  // Dentro de la app Android no hay login: el teléfono habla con el cerebro usando su propia llave, que esta página nunca ve.
  const NATIVO = window.OrbitaNativo || null;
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

  // ---------- por la app Android ----------
  const esperandoNativo = {}; let nPedido = 0;
  window.__orbitaRespuesta = (id, texto) => { const ok = esperandoNativo[id]; delete esperandoNativo[id]; if (ok) ok(texto); };
  async function pedirNativo(cuerpo) {
    const texto = await new Promise((ok) => { const id = ++nPedido; esperandoNativo[id] = ok; NATIVO.pedir(id, JSON.stringify(cuerpo)); });
    let j; try { j = JSON.parse(texto); } catch (e) { throw new Error('el cerebro respondió algo que no son datos'); }
    if (j.error === 'red') throw new Error(j.detalle);   // sin código: accion() lo reintenta una vez
    if (j.error === 'sin_acceso') throw Object.assign(new Error('la llave de este celular ya no sirve. Conéctalo de nuevo en Ajustes'), { codigo: 'llave' });
    if (!j.ok) throw Object.assign(new Error(j.detalle || j.error), { codigo: j.error });
    return j;
  }

  // ---------- llamada al cerebro ----------
  async function llamar(accion, extra) {
    if (DEMO) {
      const r = await window.OrbitaDemo.responder(accion, extra);
      if (!r.ok) throw Object.assign(new Error(r.detalle || r.error), { codigo: r.error });
      return r;
    }
    if (NATIVO) return pedirNativo({ accion, ...extra });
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

  // ---------- cambios: cada uno lleva su número, así un reintento por mala señal no lo repite ----------
  // El número se puede reusar en "Reintentar": si el primer intento sí alcanzó a guardarse, el cerebro responde lo mismo sin repetirlo.
  const nuevoPedido = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
  async function accion(nombre, datos, pedido = nuevoPedido()) {
    try { return await llamar(nombre, { datos, pedido }); }
    catch (e) {
      if (e.codigo === 'accion_desconocida') throw new Error('El cerebro publicado todavía no sabe hacer esto.');
      if (e.codigo) throw e;
      return llamar(nombre, { datos, pedido });
    }
  }

  // ---------- datos con memoria: abre al tiro con lo último guardado ----------
  // pedidoEn dice de cuándo son. Lo guardado se muestra solo al abrir: repintarlo después de cada cambio hacía ver datos viejos.
  function memoria() { const g = leer(K_CACHE + 'todo'); return g && g.ok ? { datos: g, pedidoEn: g._pedidoEn || g.ahora || 0 } : null; }
  function recordar(datos, pedidoEn) { guardar(K_CACHE + 'todo', { ...datos, _pedidoEn: pedidoEn }); }
  // partes: solo eso (el cerebro anterior no lo conoce y manda todo). fresco: que relea las planillas.
  async function todo({ partes, fresco } = {}) {
    const pedidoEn = Date.now(), extra = {};
    if (partes) extra.partes = partes;
    if (fresco) extra.fresco = true;
    return { datos: await llamar('todo', extra), pedidoEn };
  }

  window.OrbitaAPI = {
    DEMO,
    NATIVO,
    tokenVigente,
    prepararGoogle,
    alEntrar(fn) { avisarEntrada = fn; },
    hayMemoria: () => !!memoria(),
    memoria,
    recordar,
    olvidarMemoria: () => borrar(K_CACHE + 'todo'),
    llamar,
    accion,
    nuevoPedido,
    todo,
    revisados() { try { return NATIVO && NATIVO.revisados ? JSON.parse(NATIVO.revisados()) : []; } catch (e) { return []; } },
    salir() { borrar(K_TOKEN); Object.keys(localStorage).filter((k) => k.startsWith(K_CACHE)).forEach(borrar); if (window.google) google.accounts.id.disableAutoSelect(); },
    orden: (aparato, orden) => llamar('orden', { aparato, orden }),
  };
})();
