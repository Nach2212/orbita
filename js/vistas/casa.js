// ÓRBITA · Casa: aire en vivo, últimas 24 h, reporte de la noche y órdenes a los aparatos.
(function () {
  const U = window.OrbitaUI, API = window.OrbitaAPI;
  const campoGrafico = {};   // qué curva estaba mirando en cada aparato

  function tarjetaAire(a) {
    const { u, off, nivel } = U.estadoAparato(a);
    const cifra = u && u.co2 != null ? Math.round(u.co2) : '—';
    return `<article class="card ancha" aria-label="Aire en ${U.esc(a.lugar || a.nombre)}">
      <div class="card-cab"><h2 class="card-titulo">${U.esc(a.lugar || a.nombre)} · ${U.esc(a.nombre)}</h2>
        <span class="card-meta">${u ? (off ? 'desconectado · ' : '') + U.hace(u.t) : 'esperando datos'}</span></div>
      <div class="aire">
        ${U.kpler(nivel.id)}
        <div>
          <div class="cifra">${cifra}<small>ppm CO₂</small></div>
          <div class="estado lv-${nivel.id}">${off && u ? 'Último dato: ' + U.nivelDe(u.co2).nombre.toLowerCase() : nivel.nombre}</div>
        </div>
      </div>
      ${u ? `<div class="mini"><span><b>${u.temp != null ? u.temp.toFixed(1).replace('.', ',') : '—'}°</b> temp</span><span><b>${u.hum != null ? Math.round(u.hum) : '—'}%</b> humedad</span></div>` : ''}
      ${off ? `<p class="consejo">${u ? 'K-PLER no manda datos hace rato. ¿Está enchufado y con WiFi?' : 'Cuando K-PLER mande su primer dato, aparece aquí.'}</p>`
            : `<p class="consejo">${U.esc(nivel.consejo)}</p>`}
    </article>`;
  }

  function avisoCalibrar(a) {
    return a.calibrar ? `<article class="card aviso ancha"><h3>Ventila fuerte una vez esta semana</h3>
      <p>En 7 días el aire de ${U.esc((a.lugar || 'la pieza').toLowerCase())} nunca bajó de 550 ppm. El sensor se autocalibra con aire fresco; sin eso, con las semanas empieza a medir mal. Abre la ventana 10 minutos, o usa "Calibrar CO2" en Casa.</p></article>` : '';
  }

  function casa(v, datos) {
    const d = { ...datos, aparatos: datos.aparatos || [] };
    v.innerHTML = `<header class="titulo"><h1>Casa</h1><p>${d.aparatos.length} ${d.aparatos.length === 1 ? 'aparato' : 'aparatos'}</p></header>` +
      d.aparatos.map((a) => `<section class="grid" style="margin-bottom:24px" data-aparato="${U.esc(a.id)}">
        ${a.mide && a.mide.length ? tarjetaAire(a) : `<article class="card ancha"><h2 class="card-titulo">${U.esc(a.nombre)}</h2></article>`}
        ${avisoCalibrar(a)}
        ${a.mide && a.mide.length ? `<article class="card ancha"><div class="card-cab"><h2 class="card-titulo">Últimas 24 h</h2>
          <div class="segmentado" role="group" aria-label="Qué mostrar">
            <button data-campo="co2">CO₂</button><button data-campo="temp">Temp</button><button data-campo="hum">Humedad</button></div></div>
          <div class="g"></div><div class="grafico-info"></div></article>` : ''}
        ${a.noche ? tarjetaNoche(a.noche) : ''}
        ${a.acciones && a.acciones.length ? `<article class="card ${a.noche ? '' : 'ancha'}"><div class="card-cab"><h2 class="card-titulo">Controlar ${U.esc(a.nombre)}</h2></div>
          <div class="acciones">${a.acciones.map((x) => `<button class="btn" data-orden="${U.esc(x.id)}">${U.esc(x.nombre)}</button>`).join('')}</div>
          <p class="consejo">Funciona desde cualquier lugar. ${U.esc(a.nombre)} lo hace en unos 20 segundos.</p></article>` : ''}
      </section>`).join('');

    v.querySelectorAll('[data-aparato]').forEach((sec) => {
      const a = d.aparatos.find((x) => x.id === sec.dataset.aparato);
      const g = sec.querySelector('.g');
      if (g) {
        const elegir = (campo) => {
          campoGrafico[a.id] = campo;
          sec.querySelectorAll('[data-campo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.campo === campo));
          U.grafico(g, sec.querySelector('.grafico-info'), a.serie || [], campo);
        };
        sec.querySelectorAll('[data-campo]').forEach((b) => b.onclick = () => elegir(b.dataset.campo));
        elegir(campoGrafico[a.id] || 'co2');
      }
      sec.querySelectorAll('[data-orden]').forEach((b) => b.onclick = () => mandarOrden(a, b));
    });
  }

  function tarjetaNoche(n) {
    const color = n.nota >= 6 ? 'lv-ok' : n.nota >= 4 ? 'lv-warn' : n.nota >= 3 ? 'lv-bad' : 'lv-crit';
    const frase = n.nota >= 6 ? 'Dormiste con buen aire.' : n.nota >= 4 ? 'Aire cargado en la noche: deja la puerta o la ventana un poco abierta.' : 'Dormiste con aire pesado: eso afecta cómo descansas. Ventila antes de dormir.';
    const h = Math.floor(n.minutosSobre1000 / 60), m = n.minutosSobre1000 % 60;
    return `<article class="card"><div class="card-cab"><h2 class="card-titulo">Tu noche</h2><span class="card-meta">${n.enCurso ? 'en curso' : '0 a 8 h'}</span></div>
      <div class="noche"><div class="nota ${color}" role="img" aria-label="Nota ${n.nota} de 7"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="35"/><circle class="arco traza" pathLength="7" stroke-dasharray="${n.nota} 7" cx="40" cy="40" r="35"/></svg><b>${n.nota}</b></div>
      <dl><dt>Promedio</dt><dd>${n.prom} ppm</dd><dt>Peak</dt><dd>${Math.round(n.max)} ppm</dd><dt>Sobre 1000</dt><dd>${h ? h + ' h ' : ''}${m} min</dd></dl></div>
      <p class="consejo">${frase}</p></article>`;
  }

  async function mandarOrden(a, boton) {
    const orden = boton.dataset.orden;
    if (orden === 'calibrar_co2') {
      const ok = await U.confirmar('Calibrar el CO₂', `<p>Esto le dice al sensor que el aire actual es aire de afuera (~420 ppm). Hazlo solo así:</p>
        <ol><li>Pon a ${U.esc(a.nombre)} en la ventana abierta, o afuera.</li><li>Espera 3 minutos sin respirarle encima.</li><li>Recién ahí aprieta Calibrar.</li></ol>`, 'Calibrar', 'Todavía no');
      if (!ok) return;
    }
    boton.disabled = true; boton.classList.add('enviando');
    const texto = boton.textContent; boton.textContent = 'Enviando…';
    try {
      await API.orden(a.id, orden);
      U.toast(`Listo. ${a.nombre} lo hace en unos 20 s.`);
    } catch (e) {
      U.toast(e.codigo === 'aparato_sin_cola' ? `${a.nombre} todavía no tiene cola de órdenes configurada.` : 'No se pudo enviar. Revisa tu internet.');
    } finally {
      boton.disabled = false; boton.classList.remove('enviando'); boton.textContent = texto;
    }
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.casa = casa;
})();
