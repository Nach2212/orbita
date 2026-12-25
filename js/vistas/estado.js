// ÓRBITA · Estado: qué fuente entregó datos y cuándo, y los últimos cambios (se deshacen por 24 h).
(function () {
  const U = window.OrbitaUI, A = window.OrbitaAcciones;
  const NIVEL = { verde: ['', 'al día'], amarillo: ['lv-warn', 'atrasada'], rojo: ['lv-crit', 'sin datos'] };
  const QUIEN = { orbita: 'Órbita', pc: 'PC', celular: 'celular', celular2: 'celular', cerebro: 'cerebro' };

  window.OrbitaVistas.estado = function (v, d) {
    const s = d.salud || [], c = d.cambios || [];
    v.innerHTML = `<header class="titulo"><h1>Estado</h1></header><div class="dos">
      <section class="sec p-gris"><h2>Fuentes</h2>${s.length ? `<ul class="filas">${s.map((f) => { const [clase, texto] = NIVEL[f.color] || NIVEL.rojo;
        return `<li><span class="que">${U.esc(f.fuente[0].toUpperCase() + f.fuente.slice(1))}<small>${f.detalle ? U.esc(f.detalle) : f.ultima ? 'Última vez ' + U.hace(f.ultima) : 'Nunca ha entregado datos'}</small></span><span class="nota-der ${clase}">${texto}</span></li>`; }).join('')}</ul>` : '<p class="vacio">El cerebro todavía no revisa las fuentes.</p>'}</section>
      <section class="sec p-gris"><h2>Últimos cambios</h2>${c.length ? `<ul class="filas">${c.map((x) => `<li><span class="que">${U.esc([x.accion, x.detalle].filter(Boolean).join(': '))}<small>${U.esc(QUIEN[x.quien] || x.quien)}, ${U.hace(x.fecha)}</small></span>
        ${x.deshecho ? '<span class="nota-der">deshecho</span>' : x.sePuede ? `<button class="enlace" data-deshacer="${U.esc(x.id)}">Deshacer</button>` : ''}</li>`).join('')}</ul>` : '<p class="vacio">Sin cambios todavía.</p>'}</section></div>`;
    v.onclick = (e) => { const b = e.target.closest('[data-deshacer]'); if (b && !b.disabled) { b.disabled = true; b.textContent = 'Deshaciendo…'; A.deshacer(b.dataset.deshacer); } };
  };
})();
