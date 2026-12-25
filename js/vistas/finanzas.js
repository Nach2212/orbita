// ÓRBITA · Finanzas: avisos del banco por revisar, cuánto hay en cada cuenta, el mes, cobros, últimos movimientos y la división en %.
// Tu plata (cuentas) y tu plan (la división) van separados: un tope no es plata que tengas.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos, A = window.OrbitaAcciones, G = window.OrbitaGraficos;

  // ---------- cuánto hay en cada cuenta ----------
  // Lo último que se movió solo, con un toque para corregir de qué parte salió.
  function ultimo(f) {
    const u = D.ultimoSaldo(f); if (!u) return '';
    return `<div class="ultimo-saldo"${U.atributosCambio(u)}><p>${U.esc(u.nombre)}: ${U.esc(u.texto)}</p>${u._guardando || u._error ? U.estadoCambio(u) : u.opciones.length ? `<span class="opciones">${u.opciones.map((o) => `<button class="enlace" data-a="repartir" data-parte="${U.esc(o.parte)}" data-de="${U.esc(u.cambio)}">${U.esc(o.texto)}</button>`).join('')}</span>` : ''}</div>`;
  }
  function cuentas(f, puede, solos) {
    const c = D.cuentas(f); if (!c.lista.length) return '';
    const nota = solos ? `Los anotaste el ${D.fechaCorta(c.fecha || Date.now())}. Desde ahí se mueven solos con lo que confirmas en la app. Lo que escribes a mano en el Excel no los mueve.` : c.fecha ? `Anotado el ${D.fechaCorta(c.fecha)}. No baja solo cuando gastas.` : 'Son los saldos que escribiste en tu planilla. No bajan solos cuando gastas.';
    return `<section class="sec cuentas"${U.atributosCambio(f).replace(' class="guardando"', '')}><h2>Cuánto tienes</h2><p class="cifra">${U.plata(c.total)}</p>
      <ul class="filas cortas">${c.lista.map((x) => `<li><span class="que">${U.esc(x.nombre)}${x.banco ? `<small>${U.esc(x.banco)}</small>` : ''}</span><b class="monto">${U.plata(x.saldo)}</b></li>`).join('')}</ul>
      ${U.estadoCambio(f)}${solos && !f._guardando ? ultimo(f) : ''}<p class="pie">${nota}${puede ? '' : ' Para corregirlos, cambia Saldo Actual en la hoja Dashboard.'}</p>
      ${puede && !f._guardando ? '<p><button class="enlace" data-a="saldos">Corregir saldos</button></p>' : ''}</section>`;
  }

  // ---------- presupuesto: cómo divide su plata, en % y pesos, y cuánto va gastado de cada parte ----------
  const n1 = (x) => String(x).replace('.', ',');
  function parte(p, i, conIngresos) {
    const u = p.usado, pasado = u - p.monto, dice = p.id === 'ahorro' ? 'Para guardar.' : !u ? 'Nada gastado.' : `Gastaste ${U.plata(u)}${conIngresos && pasado > 0 ? `, ${U.plata(pasado)} más que tu tope` : ''}.`;
    // sin ingresos anotados el tope no dice mucho: queda solo la frase, sin barra en rojo
    return `<li class="parte-${i}"><span class="cab"><b>${U.esc(p.nombre)}</b><span class="pct">${n1(p.parte)} %</span><b class="monto">${U.plata(p.monto)}</b></span>${conIngresos && u && p.monto ? G.medidor({ nombre: p.nombre, usado: u, tope: p.monto }) : ''}<p class="sub">${dice}</p></li>`;
  }
  const PARTE = { basico: 0, ocio: 1, lab: 2, ahorro: 3 };
  function presupuesto(f) {
    const d = D.division(f); if (!d) return '';
    const color = (p, i) => (p.id in PARTE ? PARTE[p.id] : 4 + (i % 2)), fuera = (f.grupos || []).filter((g) => g.usado && !d.partes.some((p) => p.id === g.id));
    return `<section class="sec p-lila"><h2>Presupuesto<span class="dato">${U.plata(d.base)} al mes</span></h2>
      <p class="sub">Así divides tu plata del mes.</p>
      <div class="division" role="img" aria-label="${U.esc(d.partes.map((p) => `${p.nombre} ${n1(p.parte)} %`).join(', '))}">${d.partes.map((p, i) => `<i class="parte-${color(p, i)}" style="flex-grow:${p.parte}"><span>${n1(p.parte)}%</span></i>`).join('')}</div>
      <ul class="grupos partes">${d.partes.map((p, i) => parte(p, color(p, i), f.ingresos > 0)).join('')}${fuera.map((g) => `<li><span class="cab"><b>${U.esc(g.nombre)}</b></span><p class="sub">Gastaste ${U.plata(g.usado)}. No tiene parte en tu división.</p></li>`).join('')}</ul>
      <p class="pie">Es tu plan para el mes, no la plata que tienes en cada cuenta.${d.suma !== 100 ? ` Tus partes suman ${d.suma} %.` : ''}${d.delExcel ? ' Los % se cambian en tu hoja Dashboard, columna Regla.' : ''}</p></section>`;
  }

  function mes(f, debes) {
    const nombre = String(f.mes || '').split(' ')[0].toLowerCase(), entro = f.ingresos > 0
      ? `Entraron ${U.plata(f.ingresos)}: ${f.saldo >= 0 ? 'te sobran ' + U.plata(f.saldo) : 'gastaste ' + U.plata(-f.saldo) + ' más de lo que entró'}.` : `No hay ingresos anotados en ${U.esc(nombre)}.`;
    return `<section class="sec saldo"><h2>Gastaste en ${U.esc(nombre)}</h2><p class="cifra">${U.plata(f.gastos)}</p><p class="sub">${entro}</p>
      ${debes ? `<p class="sub">Sacaste ${U.plata(debes)} de Mercado Pago hacia BICE y todavía no vuelven.</p>` : ''}${G.acumulado({ ...f, grupos: [] })}</section>`;
  }

  function movimiento(m) {
    const f = m.fecha ? new Date(m.fecha) : null, signo = D.signoMovimiento(m.tipo);
    return `<li${U.atributosCambio(m)}><span class="cuando">${f ? f.getDate() + '/' + (f.getMonth() + 1) : ''}</span>
      <span class="que">${U.esc(m.desc || m.categoria)}<small>${signo ? U.esc(m.categoria) : 'Entre tus cuentas'}</small>${U.estadoCambio(m)}</span>
      <b class="monto ${m.tipo === 'ingreso' ? 'lv-ok' : ''}">${signo}${U.plata(m.monto)}</b></li>`;
  }

  // ---------- bandeja: lo que avisó el banco y todavía no entra a tu planilla ----------
  const CUENTA = { mercado_pago: 'Mercado Pago', bice: 'BICE' };
  function porRevisar(m) {
    const f = new Date(m.fecha), interno = m.tipo === 'movimiento_interno', medias = m.estado === 'escribiendo';
    const que = interno ? 'De ' + CUENTA[m.cuenta_origen] + ' a ' + CUENTA[m.cuenta_destino] : m.comercio || (m.estado === 'sin_clasificar' ? 'Sin clasificar' : 'Sin detalle');
    const detalle = medias ? 'Quedó a medias: revisa si ya está en tu planilla' : m.estado === 'sin_clasificar' ? m.texto : interno ? 'Entre tus cuentas' : [CUENTA[m.cuenta], m.categoria].filter(Boolean).join(', ');
    const listo = !medias && m.monto && !A.pideParte(m) && (interno || (m.tipo && m.categoria));
    return `<li data-huella="${U.esc(m.huella)}"${U.atributosCambio(m)}><span class="cuando">${f.getDate()}/${f.getMonth() + 1}</span><span class="que">${U.esc(que)}<small>${U.esc(detalle)}</small></span>
      <b class="monto ${m.tipo === 'ingreso' ? 'lv-ok' : ''}">${m.monto ? D.signoMovimiento(m.tipo) + U.plata(m.monto) : ''}</b>
      ${m._guardando || m._error ? U.estadoCambio(m) : medias ? '' : `<span class="opciones">${listo ? '<button class="enlace" data-a="confirmar">Confirmar</button>' : ''}<button class="enlace" data-a="revisar">${listo ? 'Cambiar' : 'Completar'}</button><button class="enlace tenue" data-a="descartar">Descartar</button></span>`}</li>`;
  }
  function bandeja(b) {
    if (!b) return '';
    if (!b.ok) return U.falta('Avisos del banco', b.falta);
    const n = b.total || b.pendientes.length;
    return `<section class="sec p-ambar ${n ? 'revisar' : ''}"><h2>Por revisar${n ? `<span class="dato">${n} ${n === 1 ? 'aviso' : 'avisos'}</span>` : ''}</h2>${b.pendientes.length ? `<ul class="filas cortas">${b.pendientes.map(porRevisar).join('')}</ul>${b.total > b.pendientes.length ? `<p class="pie">Y ${b.total - b.pendientes.length} más.</p>` : ''}` : '<p class="vacio">No hay avisos del banco pendientes.</p>'}
      </section>`;
  }
  function cobros(c) {
    if (!c) return '';
    if (!c.ok) return U.falta('Cobros', c.falta);
    return `<section class="sec p-ambar"><h2>Te deben${c.total ? `<span class="dato">${U.plata(c.total)}</span>` : ''}</h2>${c.pendientes.length ? `<ul class="filas cortas">${c.pendientes.map((x) => { const dias = x.fecha ? -D.diasHasta(x.fecha) : 0;
      return `<li data-cobro="${U.esc(x.id)}"${U.atributosCambio(x)}><span class="que">${U.esc(x.quien || x.descripcion)}<small>${U.esc([x.quien && x.descripcion !== x.quien ? x.descripcion : '', x.proyecto].filter(Boolean).join(', '))}${dias > 0 ? `<span class="${dias > 30 ? 'lv-warn' : ''}"> hace ${dias} ${dias === 1 ? 'día' : 'días'}</span>` : ''}</small>
        ${x._guardando || x._error ? U.estadoCambio(x) : '<span class="opciones"><button class="enlace" data-a="pagado">Ya me pagó</button></span>'}</span><b class="monto">${U.plata(x.monto)}</b></li>`; }).join('')}</ul>` : '<p class="vacio">Nadie te debe nada.</p>'}
      <p><button class="enlace" data-a="cobro">Nuevo cobro</button></p></section>`;
  }
  function escuchar(v, d) {
    const b = d.movimientos || {}, cats = b.categorias || [];
    v.onclick = (e) => {
      if (A.tocarFalla(e)) return;
      const el = e.target.closest('[data-a]'); if (!el) return;
      const a = el.dataset.a, fila = el.closest('[data-huella]'), m = fila && b.pendientes.find((x) => x.huella === fila.dataset.huella);
      if (a === 'anotar') A.anotar(cats);
      if (a === 'cobro') A.cobroNuevo();
      if (a === 'saldos') A.saldos(D.cuentas(d.finanzas).lista);
      if (a === 'repartir') A.tocar('saldo_repartir', { cambio: el.dataset.de, parte: el.dataset.parte }, 'Saldos corregidos');
      if (a === 'revisar') A.revisar(m, cats);
      if (a === 'confirmar') A.tocar('mov_confirmar', { huella: m.huella }, 'Anotado en tu mes');
      if (a === 'descartar') A.tocar('mov_descartar', { huella: m.huella }, 'Descartado');
      if (a === 'pagado') A.tocar('cobro_pagado', { id: el.closest('[data-cobro]').dataset.cobro }, 'Cobro pagado');
    };
  }

  window.OrbitaVistas = window.OrbitaVistas || {};
  window.OrbitaVistas.finanzas = function (v, d) {
    const f = d.finanzas;
    escuchar(v, d);
    if (!f || !f.ok) { v.innerHTML = `<header class="titulo"><h1>Finanzas</h1></header>${bandeja(d.movimientos)}${U.falta('Tus finanzas necesitan algo', f && f.falta)}${cobros(d.cobros)}`; return; }
    const debes = d.movimientos && d.movimientos.debes;
    const total = f.gastos || 1, { ultimos = [], categorias = [], historia = [] } = f, puede = (d.puede || []).includes('cuentas_saldo'), solos = (d.puede || []).includes('saldos_solos');
    v.innerHTML = `<header class="titulo"><h1>Finanzas</h1><p>${U.esc(f.mes)}, día ${f.dia} de ${f.diasMes}</p></header>
      ${d.movimientos && (!d.movimientos.ok || d.movimientos.pendientes.length) ? bandeja(d.movimientos) : ''}
      <div class="dos">${cuentas(f, puede, solos)}${mes(f, debes)}</div>
      ${categorias.length ? `<section class="sec p-rosa"><h2>En qué se fue<span class="dato">${U.plata(f.gastos)}</span></h2>${G.barras(categorias.slice(0, 7), total)}</section>` : ''}
      <div class="dos">${cobros(d.cobros)}
        <section class="sec p-gris"><h2>Últimos movimientos</h2>${ultimos.length ? `<ul class="filas cortas">${ultimos.slice(0, 5).map(movimiento).join('')}</ul>` : '<p class="vacio">Sin movimientos este mes.</p>'}
          ${d.movimientos && d.movimientos.ok ? '<p><button class="enlace" data-a="anotar">Anotar un movimiento a mano</button></p>' : ''}</section>
      </div>
      ${presupuesto(f)}
      ${historia.length > 1 ? `<section class="sec angosta"><h2>Mes a mes</h2>${G.meses(historia)}</section>` : ''}`;
  };
})();
