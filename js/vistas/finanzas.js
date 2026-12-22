// ÓRBITA · Finanzas (solo lectura): cuánto queda, presupuesto por grupo y últimos movimientos.
// El detalle (categorías, meses, cuentas) queda plegado.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos;

  function barra(usado, tope, avance) {
    const pct = tope > 0 ? usado / tope : 0;
    return `<div class="barra ${pct >= 1 ? 'pasada' : pct >= 0.8 ? 'alta' : ''}" role="img" aria-label="${Math.round(pct * 100)}% usado, va ${Math.round(avance * 100)}% del mes">
      <i style="width:${Math.min(100, pct * 100)}%"></i><span style="left:${avance * 100}%"></span></div>`;
  }

  function grupo(g, avance) {
    const queda = g.tope - g.usado, semana = g.topeSemana ? Math.min(g.topeSemana - g.usadoSemana, Math.max(queda, 0)) : null;
    return `<li><div class="grupo-cab"><b>${U.esc(g.nombre)}</b><span class="${queda < 0 ? 'lv-crit' : ''}">${queda < 0 ? 'te pasaste ' + U.plata(-queda) : 'quedan <b>' + U.plata(queda) + '</b>'}</span></div>
      ${barra(g.usado, g.tope, avance)}
      <p class="sub">${U.plata(g.usado)} de ${U.plata(g.tope)}${semana == null ? '' : semana < 0 ? `<span class="lv-warn">${U.plata(-semana)} sobre la semana</span>` : `<span>${U.plata(semana)} para esta semana</span>`}</p></li>`;
  }

  function movimiento(m) {
    const f = m.fecha ? new Date(m.fecha) : null, signo = D.signoMovimiento(m.tipo);
    return `<li><span class="cuando">${f ? f.getDate() + '/' + (f.getMonth() + 1) : ''}</span>
      <span class="que">${U.esc(m.desc || m.categoria)}<small>${signo ? U.esc(m.categoria) : 'Entre tus cuentas'}</small></span>
      <b class="monto ${m.tipo === 'ingreso' ? 'lv-ok' : ''}">${signo}${U.plata(m.monto)}</b></li>`;
  }

  const plegable = (id, titulo, cuerpo) => `<details data-plegable="${id}"><summary>${titulo}</summary>${cuerpo}</details>`;

  function meses(h) {
    return `<table class="tabla"><thead><tr><th>Mes</th><th>Entró</th><th>Gastaste</th><th>Quedó</th></tr></thead><tbody>${h.slice().reverse().map((m) =>
      `<tr><td>${U.esc(m.mes)}</td><td>${U.plata(m.ingresos)}</td><td>${U.plata(m.gastos)}</td><td class="${m.ingresos < m.gastos ? 'lv-crit' : ''}">${U.plata(m.ingresos - m.gastos)}</td></tr>`).join('')}</tbody></table>`;
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.finanzas = function (v, d) {
    const f = d.finanzas;
    if (!f || !f.ok) { v.innerHTML = `<header class="titulo"><h1>Finanzas</h1></header>${U.falta('Tus finanzas necesitan algo', f && f.falta)}`; return; }
    const total = f.gastos || 1, { grupos = [], ultimos = [], categorias = [], historia = [], cuentas = [] } = f;
    v.innerHTML = `<header class="titulo"><h1>Finanzas</h1><p>${U.esc(f.mes)}, día ${f.dia} de ${f.diasMes}</p></header>
      <section class="sec saldo"><p class="sub">Te queda del mes</p><p class="cifra ${f.saldo < 0 ? 'lv-crit' : ''}">${U.plata(f.saldo)}</p>
        <p class="sub">Entró ${U.plata(f.ingresos)} y gastaste ${U.plata(f.gastos)}. ${f.ingresos > 0 ? `Ahorro ${Math.round(f.ahorro * 100)}%, meta 20%.` : ''}</p></section>
      <div class="dos">
        <section class="sec"><h2>Presupuesto</h2><ul class="grupos">${grupos.map((g) => grupo(g, f.dia / f.diasMes)).join('')}</ul><p class="pie">La raya marca en qué parte del mes vas.</p></section>
        <section class="sec"><h2>Últimos movimientos</h2>${ultimos.length ? `<ul class="filas">${ultimos.map(movimiento).join('')}</ul>` : '<p class="vacio">Sin movimientos este mes.</p>'}</section>
      </div>
      <div class="plegables">
        ${categorias.length ? plegable('categorias', 'En qué se fue', `<table class="tabla"><tbody>${categorias.map((c) => `<tr><td>${U.esc(c.nombre)}</td><td>${Math.round(c.monto / total * 100)}%</td><td>${U.plata(c.monto)}</td></tr>`).join('')}</tbody></table>`) : ''}
        ${historia.length > 1 ? plegable('meses', 'Meses anteriores', meses(historia)) : ''}
        ${cuentas.length ? plegable('cuentas', 'Cuentas', `<table class="tabla"><tbody>${cuentas.map((c) => `<tr><td>${U.esc(c.nombre)}</td><td>${U.plata(c.saldo)}</td></tr>`).join('')}</tbody></table>`) : ''}
      </div>`;
  };
})();
