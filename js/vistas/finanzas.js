// ÓRBITA · Finanzas: avisos del banco por revisar, cuánto queda, presupuesto, cobros y últimos movimientos.
// Primero los gráficos del mes; las cuentas quedan plegadas.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  function grupo(g, avance) {
    const queda = g.tope - g.usado, semana = g.topeSemana ? Math.min(g.topeSemana - g.usadoSemana, Math.max(queda, 0)) : null;
    return `<li><div class="grupo-cab"><b>${U.esc(g.nombre)}</b><span class="${queda < 0 ? 'lv-crit' : ''}">${queda < 0 ? 'te pasaste ' + U.plata(-queda) : 'quedan <b>' + U.plata(queda) + '</b>'}</span></div>
      ${G.medidor(g, avance)}
      <p class="sub">${U.plata(g.usado)} de ${U.plata(g.tope)}${semana == null ? '' : semana < 0 ? `<span class="lv-warn">${U.plata(-semana)} sobre la semana</span>` : `<span>${U.plata(semana)} para esta semana</span>`}</p></li>`;
  }

  function movimiento(m) {
    const f = m.fecha ? new Date(m.fecha) : null, signo = D.signoMovimiento(m.tipo);
    return `<li><span class="cuando">${f ? f.getDate() + '/' + (f.getMonth() + 1) : ''}</span>
      <span class="que">${U.esc(m.desc || m.categoria)}<small>${signo ? U.esc(m.categoria) : 'Entre tus cuentas'}</small></span>
      <b class="monto ${m.tipo === 'ingreso' ? 'lv-ok' : ''}">${signo}${U.plata(m.monto)}</b></li>`;
  }

  // ---------- bandeja: lo que avisó el banco y todavía no entra a tu planilla ----------
  const CUENTA = { mercado_pago: 'Mercado Pago', bice: 'BICE' };
  function porRevisar(m) {
    const f = new Date(m.fecha), interno = m.tipo === 'movimiento_interno', medias = m.estado === 'escribiendo';
    const que = interno ? 'De ' + CUENTA[m.cuenta_origen] + ' a ' + CUENTA[m.cuenta_destino] : m.comercio || (m.estado === 'sin_clasificar' ? 'Sin clasificar' : 'Sin detalle');
    const detalle = medias ? 'Quedó a medias: revisa si ya está en tu planilla' : m.estado === 'sin_clasificar' ? m.texto : interno ? 'Entre tus cuentas' : [CUENTA[m.cuenta], m.categoria].filter(Boolean).join(', ');
    const listo = !medias && m.monto && (interno || (m.tipo && m.categoria));
    return `<li data-huella="${U.esc(m.huella)}"><span class="cuando">${f.getDate()}/${f.getMonth() + 1}</span><span class="que">${U.esc(que)}<small>${U.esc(detalle)}</small></span>
      <b class="monto ${m.tipo === 'ingreso' ? 'lv-ok' : ''}">${m.monto ? D.signoMovimiento(m.tipo) + U.plata(m.monto) : ''}</b>
      ${medias ? '' : `<span class="opciones">${listo ? '<button class="enlace" data-a="confirmar">Confirmar</button>' : ''}<button class="enlace" data-a="revisar">${listo ? 'Cambiar' : 'Completar'}</button><button class="enlace tenue" data-a="descartar">Descartar</button></span>`}</li>`;
  }
  function bandeja(b) {
    if (!b) return '';
    if (!b.ok) return U.falta('Avisos del banco', b.falta);
    const n = b.total || b.pendientes.length;
    return `<section class="sec p-ambar ${n ? 'revisar' : ''}"><h2>Por revisar${n ? `<span class="dato">${n} ${n === 1 ? 'aviso' : 'avisos'}</span>` : ''}</h2>${b.pendientes.length ? `<ul class="filas cortas">${b.pendientes.map(porRevisar).join('')}</ul>${b.total > b.pendientes.length ? `<p class="pie">Y ${b.total - b.pendientes.length} más.</p>` : ''}` : '<p class="vacio">No hay avisos del banco pendientes.</p>'}
      <p><button class="enlace" data-a="anotar">Anotar un movimiento a mano</button></p></section>`;
  }
  function cobros(c) {
    if (!c) return '';
    if (!c.ok) return U.falta('Cobros', c.falta);
    return `<section class="sec p-ambar"><h2>Te deben${c.total ? `<span class="dato">${U.plata(c.total)}</span>` : ''}</h2>${c.pendientes.length ? `<ul class="filas cortas">${c.pendientes.map((x) => { const dias = x.fecha ? -D.diasHasta(x.fecha) : 0;
      return `<li data-cobro="${U.esc(x.id)}"><span class="que">${U.esc(x.quien || x.descripcion)}<small>${U.esc([x.quien && x.descripcion !== x.quien ? x.descripcion : '', x.proyecto].filter(Boolean).join(', '))}${dias > 0 ? `<span class="${dias > 30 ? 'lv-warn' : ''}"> hace ${dias} ${dias === 1 ? 'día' : 'días'}</span>` : ''}</small>
        <span class="opciones"><button class="enlace" data-a="pagado">Ya me pagó</button></span></span><b class="monto">${U.plata(x.monto)}</b></li>`; }).join('')}</ul>` : '<p class="vacio">Nadie te debe nada.</p>'}
      <p><button class="enlace" data-a="cobro">Nuevo cobro</button></p></section>`;
  }
  function escuchar(v, d) {
    const b = d.movimientos || {}, cats = b.categorias || [];
    v.onclick = (e) => {
      const el = e.target.closest('[data-a]'); if (!el) return;
      const a = el.dataset.a, fila = el.closest('[data-huella]'), m = fila && b.pendientes.find((x) => x.huella === fila.dataset.huella);
      if (a === 'anotar') return A.anotar(cats);
      if (a === 'cobro') return A.cobroNuevo();
      if (a === 'revisar') return A.revisar(m, cats);
      el.disabled = true;
      const fin = () => { el.disabled = false; };
      if (a === 'confirmar') A.tocar('mov_confirmar', { huella: m.huella }, 'Anotado en tu mes').then(fin);
      if (a === 'descartar') A.tocar('mov_descartar', { huella: m.huella }, 'Descartado').then(fin);
      if (a === 'pagado') A.tocar('cobro_pagado', { id: el.closest('[data-cobro]').dataset.cobro }, 'Cobro pagado').then(fin);
    };
  }

  const plegable = (id, titulo, cuerpo) => `<details data-plegable="${id}"><summary>${titulo}</summary>${cuerpo}</details>`;

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.finanzas = function (v, d) {
    const f = d.finanzas;
    escuchar(v, d);
    if (!f || !f.ok) { v.innerHTML = `<header class="titulo"><h1>Finanzas</h1></header>${bandeja(d.movimientos)}${U.falta('Tus finanzas necesitan algo', f && f.falta)}${cobros(d.cobros)}`; return; }
    const debes = d.movimientos && d.movimientos.debes;
    const total = f.gastos || 1, { grupos = [], ultimos = [], categorias = [], historia = [], cuentas = [] } = f;
    v.innerHTML = `<header class="titulo"><h1>Finanzas</h1><p>${U.esc(f.mes)}, día ${f.dia} de ${f.diasMes}</p></header>
      ${bandeja(d.movimientos)}
      <div class="dos"><section class="sec saldo"><h2>Te queda del mes</h2><p class="cifra ${f.saldo < 0 ? 'lv-crit' : ''}">${U.plata(f.saldo)}</p>
        <p class="sub">Entró ${U.plata(f.ingresos)} y gastaste ${U.plata(f.gastos)}. ${f.ingresos > 0 ? `Ahorro ${Math.round(f.ahorro * 100)}%, meta 20%.` : ''}</p>${debes ? `<p class="sub lv-warn">Te debes ${U.plata(debes)}: lo sacaste del ahorro y aún no lo devuelves.</p>` : ''}
        ${G.acumulado(f)}</section>
      <section class="sec p-lila"><h2>Presupuesto</h2><ul class="grupos">${grupos.map((g) => grupo(g, f.dia / f.diasMes)).join('')}</ul><p class="pie">La raya blanca marca en qué parte del mes vas. Lo rojo es lo que te pasaste.</p></section></div>
      ${categorias.length ? `<section class="sec p-rosa"><h2>En qué se fue<span class="dato">${U.plata(f.gastos)}</span></h2>${G.barras(categorias.slice(0, 7), total)}</section>` : ''}
      <div class="dos">${cobros(d.cobros)}
        <section class="sec p-gris"><h2>Últimos movimientos</h2>${ultimos.length ? `<ul class="filas cortas">${ultimos.map(movimiento).join('')}</ul>` : '<p class="vacio">Sin movimientos este mes.</p>'}</section>
      </div>
      ${historia.length > 1 ? `<section class="sec angosta"><h2>Mes a mes</h2>${G.meses(historia)}</section>` : ''}
      <div class="plegables">
        ${cuentas.length ? plegable('cuentas', 'Cuentas', `<table class="tabla"><tbody>${cuentas.map((c) => `<tr><td>${U.esc(c.nombre)}</td><td>${U.plata(c.saldo)}</td></tr>`).join('')}</tbody></table>`) : ''}
      </div>`;
  };
})();
