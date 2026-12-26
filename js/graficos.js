// ÓRBITA · gráficos (SVG propio, sin librerías). Reciben datos y devuelven HTML; no inventan lo que falta.
// Tocar o recorrer una marca con [data-lee] escribe su valor en la línea de lectura del gráfico.
(function () {
  const U = window.OrbitaUI, D = window.OrbitaDatos;
  const DIA = 864e5, W = 340;
  const n1 = (x) => x.toFixed(1);
  const km = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  const fechaCorta = (ms) => new Date(ms).getDate() + '/' + (new Date(ms).getMonth() + 1);
  const marca = (lee, dentro) => `<g data-lee="${U.esc(lee)}" tabindex="0" role="img" aria-label="${U.esc(lee)}">${dentro}</g>`;
  const caja = (alto, nombre, dentro, lee) => `<figure class="viz"><svg viewBox="0 0 ${W} ${alto}" aria-label="${U.esc(nombre)}" role="group">${dentro}</svg>` +
    `<figcaption class="lectura" aria-live="polite" data-base="${U.esc(lee || '')}">${U.esc(lee || '')}</figcaption></figure>`;
  const zona = (x, w, h) => `<rect class="toque" x="${n1(x)}" y="0" width="${n1(w)}" height="${h}"/>`;

  function leer(e) {
    const m = e.target.closest && e.target.closest('[data-lee]'), fig = e.target.closest && e.target.closest('.viz');
    document.querySelectorAll('.viz .elegida').forEach((x) => { if (x !== m) x.classList.remove('elegida'); });
    document.querySelectorAll('.viz .lectura').forEach((c) => { const t = m && fig && fig.contains(c) ? m.dataset.lee : c.dataset.base; if (c.textContent !== t) c.textContent = t; });
    if (m) m.classList.add('elegida');
  }
  ['pointerdown', 'pointerover', 'focusin'].forEach((t) => document.addEventListener(t, leer));

  // ---------- el día: bloques de la agenda y dónde vas ahora ----------
  function dia(eventos, ahora) {
    const cero = new Date(ahora); cero.setHours(0, 0, 0, 0);
    const h = (ms) => (ms - cero.getTime()) / 36e5, evs = eventos.filter((e) => !e.todoElDia && h(e.fin) > 0 && h(e.inicio) < 24);
    const desde = Math.floor(Math.max(0, Math.min(7, h(ahora), ...evs.map((e) => h(e.inicio))))), X = (x) => 6 + (Math.max(desde, Math.min(24, x)) - desde) / (24 - desde) * (W - 12);
    const pistas = [];   // lo que se topa va en otra fila
    const bloques = evs.slice().sort((a, b) => a.inicio - b.inicio).map((e) => {
      let p = pistas.findIndex((fin) => fin <= e.inicio); if (p < 0) p = pistas.length; pistas[p] = e.fin;
      const x = X(h(e.inicio)), w = Math.max(6, X(h(e.fin)) - x - 2);
      return marca(`${U.hora(e.inicio)} a ${U.hora(e.fin)}, ${e.titulo}`, `<rect class="toque" x="${n1(x - 6)}" y="${p * 20}" width="${n1(w + 12)}" height="30"/><rect class="bloque crece ${D.esEntreno(e) ? 'entreno' : ''}" x="${n1(x)}" y="${8 + p * 20}" width="${n1(w)}" height="16" rx="4"/>`);
    }).join('');
    const base = 12 + Math.max(1, pistas.length) * 20, horas = [];
    for (let t = Math.ceil(desde / 4) * 4; t <= 24; t += 4) if (Math.abs(X(t) - X(h(ahora))) > 26) horas.push(t);
    return caja(base + 20, 'Tu día', `<line class="eje-linea" x1="6" x2="${W - 6}" y1="${base}" y2="${base}"/><line class="pasado" x1="6" x2="${n1(X(h(ahora)))}" y1="${base}" y2="${base}"/>${bloques}
      ${horas.map((t) => `<text class="eje" x="${n1(X(t))}" y="${base + 15}" text-anchor="${t === 24 ? 'end' : X(t) < 12 ? 'start' : 'middle'}">${t}</text>`).join('')}
      <line class="ahora-linea" x1="${n1(X(h(ahora)))}" x2="${n1(X(h(ahora)))}" y1="2" y2="${base}"/><circle class="ahora-punto" cx="${n1(X(h(ahora)))}" cy="${base}" r="4"/><text class="eje fuerte" x="${n1(Math.max(16, Math.min(W - 18, X(h(ahora)))))}" y="${base + 15}" text-anchor="middle">${U.hora(ahora)}</text>`);
  }

  // ---------- línea de tiempo: qué vence y cuán lejos está ----------
  function tiempo(items, ahora) {
    if (!items.length) return '';
    const lejos = Math.max(...items.map((x) => x.dias)), fin = [14, 30, 60, 90, 180, 365].find((n) => n >= lejos) || lejos, X = (d) => 10 + d / fin * (W - 24);
    const grupos = [];
    items.forEach((x) => { const g = grupos.find((y) => y.dias === x.dias); if (g) g.xs.push(x); else grupos.push({ dias: x.dias, xs: [x] }); });
    const alto = 12 + Math.max(...grupos.map((g) => Math.min(4, g.xs.length))) * 13, cortes = [0, fin / 2, fin];
    return caja(alto + 26, 'Plazos en el tiempo', `<line class="eje-linea" x1="10" x2="${W - 14}" y1="${alto}" y2="${alto}"/>
      ${cortes.map((d, i) => `<text class="eje" x="${n1(X(d))}" y="${alto + 18}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${d ? fechaCorta(ahora + d * DIA) : 'hoy'}</text>`).join('')}
      ${grupos.map((g) => marca(`${D.textoDias(g.dias)}: ${g.xs.map((x) => x.texto).join(', ')}`, zona(X(g.dias) - 9, 18, alto + 8) + g.xs.slice(0, 4).map((x, i) => `<circle class="plazo ${U.urgencia(g.dias)}" cx="${n1(X(g.dias))}" cy="${alto - i * 13}" r="5"/>`).join(''))).join('')}`,
    'Toca un punto para ver qué es.');
  }

  // ---------- plazos por mes: el más cercano abierto, los que siguen plegados ----------
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function porMes(xs, ahora) {
    const g = []; xs.forEach((x) => { const f = x.fecha || ahora + x.dias * DIA, t = new Date(f), id = t.getFullYear() + '-' + t.getMonth(), y = g.find((z) => z.id === id); if (y) y.xs.push({ ...x, f }); else g.push({ id, m: MESES[t.getMonth()], xs: [{ ...x, f }] }); });
    const filas = (xs) => `<ul class="filas cortas">${xs.map((x) => `<li><span class="cuando ${U.urgencia(x.dias)}">${new Date(x.f).getDate()}</span><span class="que">${U.enlace(x.enlace, x.texto)}<small>${U.esc(x.detalle || '')}</small></span></li>`).join('')}</ul>`, may = (m) => m[0].toUpperCase() + m.slice(1);
    const [y, ...resto] = g, TOPE = 5;
    return `<h3 class="mes-t">${may(y.m)}<span>${y.xs.length}</span></h3>${filas(y.xs.slice(0, TOPE))}${y.xs.length > TOPE || resto.length ? `<div class="plegables meses">${y.xs.length > TOPE ? `<details data-plegable="mes-mas"><summary>Más de ${y.m} <span>${y.xs.length - TOPE}</span></summary>${filas(y.xs.slice(TOPE))}</details>` : ''}${resto.map((z) => `<details data-plegable="mes-${z.id}"><summary>${may(z.m)} <span>${z.xs.length}</span></summary>${filas(z.xs)}</details>`).join('')}</div>` : ''}`;
  }

  // ---------- un deporte por fila, cada uno con sus semanas ----------
  function porDeporte(p, ahora) {
    const n = 4, sem = Array.from({ length: n }, (_, i) => D.porDeporte(p, ahora, n - 1 - i));
    return `<ul class="deportes">${sem[n - 1].deportes.map((x, j) => { const vs = sem.map((s) => s.deportes[j].km), max = Math.max(0.1, ...vs), [v, u] = D.distancia(x.clave, x.km), [a, ua] = D.distancia(x.clave, vs[n - 2]);
      return `<li class="d-${x.clave}"><span class="nom">${x.nombre}<small>la pasada: ${a} ${ua}</small></span><span class="cols">${vs.map((y, i) => `<i class="${i === n - 1 ? 'act' : ''}" style="height:${y ? Math.max(4, y / max * 36) : 2}px"></i>`).join('')}</span><b>${v}<i>${u}</i></b></li>`; }).join('')}</ul>`;
  }
  // ---------- camino al sprint: tu más largo de cada deporte contra la carrera ----------
  const SPRINT = { bici: 20, trote: 5, nado: 0.75 };
  function sprint(p) {
    const xs = p.dias || p.ultimos || [];
    return `<ul class="grupos camino">${Object.keys(SPRINT).map((k) => { const m = Math.max(0, ...xs.filter((x) => D.claveDeporte(x) === k).map((x) => x.km || 0)), t = D.distancia(k, m).join(' '), r = D.distancia(k, SPRINT[k]).join(' ');
      return `<li class="d-${k}"><b>${D.nombreDeporte(k)}</b><div class="medidor"><i style="width:${Math.min(100, m / SPRINT[k] * 100)}%"></i></div><p class="sub"><span>${m >= SPRINT[k] ? 'Ya la haces: ' + t : m ? 'Tu más largo: ' + t : 'Todavía sin registro'}</span><span>carrera: ${r}</span></p></li>`; }).join('')}</ul>`;
  }

  // ---------- columnas: la última es la actual ----------
  function semanas(xs) {
    const s = xs.slice().reverse(), tope = Math.max(1, ...s.map((x) => x.km)), H = 96, paso = (W - 8) / s.length, ancho = Math.min(24, paso - 8), may = s.reduce((a, x, i) => (x.km > s[a].km ? i : a), 0);
    return caja(H + 34, 'Kilómetros por semana', `<line class="eje-linea" x1="4" x2="${W - 4}" y1="${H + 14}" y2="${H + 14}"/>` + s.map((x, i) => {
      const c = 4 + paso * (i + 0.5), h = x.km / tope * (H - 6), y = H + 14 - h, act = i === s.length - 1;
      return marca(`${act ? 'Esta semana' : 'Semana del ' + fechaCorta(x.desde)}: ${km(x.km)} km`, zona(c - paso / 2, paso, H + 30) + (h > 0 ? `<path class="col crece-y ${act ? 'actual' : ''}" d="M${n1(c - ancho / 2)} ${H + 14}V${n1(y + Math.min(4, h))}q0 -${Math.min(4, h)} 4 -${Math.min(4, h)}h${n1(ancho - 8)}q4 0 4 ${Math.min(4, h)}V${H + 14}Z"/>` : '') +
        (act || i === may ? `<text class="eje fuerte" x="${n1(c)}" y="${n1(y - 5)}" text-anchor="middle">${km(x.km)}</text>` : '') + `<text class="eje" x="${n1(c)}" y="${H + 29}" text-anchor="middle">${act ? 'ahora' : fechaCorta(x.desde)}</text>`);
    }).join(''));
  }

  // ---------- horas de sueño, una columna por noche (la de hoy es la de anoche) ----------
  function sueno(dias, minimo) {
    const H = 90, tope = Math.max(9, minimo || 0, ...dias.map((x) => x.horas || 0)), paso = (W - 8) / dias.length, ancho = Math.min(26, paso - 8), Y = (h) => H + 14 - h / tope * (H - 6);
    const letra = (f) => 'DLMMJVS'[new Date(f + 'T12:00:00').getDay()];
    const raya = minimo ? `<line class="referencia" x1="4" x2="${W - 4}" y1="${n1(Y(minimo))}" y2="${n1(Y(minimo))}"/>` : '';
    return caja(H + 34, 'Horas de sueño por noche', `<line class="eje-linea" x1="4" x2="${W - 4}" y1="${H + 14}" y2="${H + 14}"/>` + raya + dias.map((x, i) => {
      const c = 4 + paso * (i + 0.5), h = x.horas || 0, y = Y(h), act = i === dias.length - 1, bajo = h > 0 && minimo && h < minimo;
      const lee = (act ? 'Anoche' : 'Noche al ' + Number(x.fecha.slice(8, 10)) + '/' + Number(x.fecha.slice(5, 7))) + ': ' + (h ? km(h) + ' h' : 'sin dato');
      return marca(lee, zona(c - paso / 2, paso, H + 30) + (h > 0 ? `<rect class="col crece-y ${act ? 'actual' : ''} ${bajo ? 'poco' : ''}" x="${n1(c - ancho / 2)}" y="${n1(y)}" width="${n1(ancho)}" height="${n1(H + 14 - y)}" rx="4"/>` : '') +
        (h > 0 && (act || bajo) ? `<text class="eje fuerte" x="${n1(c)}" y="${n1(y - 5)}" text-anchor="middle">${km(h)}</text>` : '') + `<text class="eje" x="${n1(c)}" y="${H + 29}" text-anchor="middle">${act ? 'hoy' : letra(x.fecha)}</text>`);
    }).join(''), minimo ? 'La raya es tu mínimo: ' + km(minimo) + ' h.' : '');
  }

  // ---------- Salud: la noche en partes, el pulso y los pasos de 7 días ----------
  const letraDe = (f) => 'DLMMJVS'[new Date(f + 'T12:00:00').getDay()], fechaDe = (f) => Number(f.slice(8, 10)) + '/' + Number(f.slice(5, 7));
  // Cada parte dormida a escala; el rato despierto entre medio queda apagado.
  function noche(partes) {
    if (!partes.length) return '';
    const t = [];
    partes.forEach((x, i) => { if (i) t.push(['despierto', x.inicio - partes[i - 1].fin]); t.push(['', x.fin - x.inicio]); });
    return `<div class="noche-partes" role="img" aria-label="${U.esc(partes.map((x) => 'de ' + U.hora(x.inicio) + ' a ' + U.hora(x.fin)).join(' y '))}">${t.map(([c, ms]) => `<i class="${c}" style="flex:${Math.max(1, Math.round(ms / 6e4))}"></i>`).join('')}</div>
      <p class="extremos"><span>${U.hora(partes[0].inicio)}</span><span>${U.hora(partes[partes.length - 1].fin)}</span></p>`;
  }
  function pulso(dias) {
    const hay = dias.filter((x) => x.lpm != null); if (hay.length < 2) return '';
    const vs = hay.map((x) => x.lpm), medio = (Math.min(...vs) + Math.max(...vs)) / 2, rango = Math.max(12, Math.max(...vs) - Math.min(...vs) + 4);   // 2 latidos de diferencia no se ven como un salto
    const H = 64, paso = (W - 8) / dias.length, X = (i) => 4 + paso * (i + 0.5), Y = (v) => 14 + (1 - (v - medio + rango / 2) / rango) * (H - 14);
    let d = '', sigue = false; dias.forEach((x, i) => { if (x.lpm == null) { sigue = false; return; } d += `${sigue ? 'L' : 'M'}${n1(X(i))} ${n1(Y(x.lpm))}`; sigue = true; });
    const ult = dias.reduce((a, x, i) => (x.lpm != null ? i : a), 0);
    return caja(H + 24, 'Pulso en reposo de los últimos 7 días', `<path class="linea-pulso traza" d="${d}"/>` + dias.map((x, i) => {
      const act = i === dias.length - 1;
      return marca((act ? 'Hoy' : fechaDe(x.fecha)) + ': ' + (x.lpm == null ? 'sin dato' : x.lpm + ' latidos por minuto'), zona(X(i) - paso / 2, paso, H + 20) + (x.lpm == null ? '' : `<circle class="punto-pulso ${i === ult ? 'ultimo' : ''}" cx="${n1(X(i))}" cy="${n1(Y(x.lpm))}" r="${i === ult ? 5 : 3}"/>`) +
        `<text class="eje" x="${n1(X(i))}" y="${H + 19}" text-anchor="middle">${act ? 'hoy' : letraDe(x.fecha)}</text>`);
    }).join(''));
  }
  function pasos(dias) {
    const H = 70, tope = Math.max(1, ...dias.map((x) => x.pasos || 0)), paso = (W - 8) / dias.length, ancho = Math.min(26, paso - 8);
    return caja(H + 28, 'Pasos de los últimos 7 días', `<line class="eje-linea" x1="4" x2="${W - 4}" y1="${H + 8}" y2="${H + 8}"/>` + dias.map((x, i) => {
      const c = 4 + paso * (i + 0.5), h = (x.pasos || 0) / tope * H, act = i === dias.length - 1;
      return marca((act ? 'Hoy' : fechaDe(x.fecha)) + ': ' + (x.pasos == null ? 'sin dato' : D.miles(x.pasos) + ' pasos'), zona(c - paso / 2, paso, H + 26) + (h > 0 ? `<rect class="col crece-y ${act ? 'actual' : ''}" x="${n1(c - ancho / 2)}" y="${n1(H + 8 - h)}" width="${n1(ancho)}" height="${n1(h)}" rx="${n1(Math.min(4, h / 2))}"/>` : '') +
        `<text class="eje" x="${n1(c)}" y="${H + 23}" text-anchor="middle">${act ? 'hoy' : letraDe(x.fecha)}</text>`);
    }).join(''));
  }

  function meses(xs) {
    const tope = Math.max(1, ...xs.flatMap((m) => [m.ingresos, m.gastos])), H = 100, paso = (W - 8) / xs.length, a = Math.min(22, paso / 2 - 8);
    const col = (clase, x, v) => { const h = v / tope * H, r = Math.min(4, h); return h > 0 ? `<path class="crece-y ${clase}" d="M${n1(x)} ${H + 6}V${n1(H + 6 - h + r)}q0 -${r} 4 -${r}h${n1(a - 8)}q4 0 4 ${r}V${H + 6}Z"/>` : ''; };
    return `<p class="leyenda"><span><i class="entra-plata"></i>Entró</span><span><i class="sale-plata"></i>Gastaste</span></p>` + caja(H + 26, 'Entró y gastaste por mes', `<line class="eje-linea" x1="4" x2="${W - 4}" y1="${H + 6}" y2="${H + 6}"/>` + xs.map((m, i) => {
      const c = 4 + paso * (i + 0.5);
      return marca(`${m.mes}: entró ${U.plata(m.ingresos)}, gastaste ${U.plata(m.gastos)}, quedó ${U.plata(m.ingresos - m.gastos)}`, zona(c - paso / 2, paso, H + 24) + col('entra-plata', c - a - 1, m.ingresos) + col('sale-plata', c + 1, m.gastos) + `<text class="eje" x="${n1(c)}" y="${H + 21}" text-anchor="middle">${U.esc(m.mes)}</text>`);
    }).join(''), 'Toca un mes para ver los montos.');
  }

  // ---------- gasto acumulado del mes contra el presupuesto ----------
  function acumulado(f) {
    if (!f.porDia || !f.gastos) return '';
    const tope = (f.grupos || []).reduce((a, g) => a + g.tope, 0), max = Math.max(f.gastos, tope) * 1.12, H = 118, X = (d) => 6 + d / f.diasMes * (W - 12), Y = (v) => 8 + (1 - v / max) * (H - 8);
    const gasto = {}; f.porDia.forEach((x) => { gasto[x.dia] = x.gasto; });
    let van = f.gastos - f.porDia.reduce((a, x) => a + x.gasto, 0), d = `M${n1(X(0))} ${n1(Y(van))}`, toques = '';   // lo que no tiene fecha parte sumado
    for (let i = 1; i <= f.dia; i++) {
      van += gasto[i] || 0; d += `H${n1(X(i - 0.5))}V${n1(Y(van))}`;
      toques += marca(`Día ${i}: ${gasto[i] ? 'gastaste ' + U.plata(gasto[i]) : 'sin gastos'}, llevas ${U.plata(van)}`, zona(X(i - 1), X(1) - X(0), H) + `<circle class="punto-dia" cx="${n1(X(i - 0.5))}" cy="${n1(Y(van))}" r="4"/>`);
    }
    d += `H${n1(X(f.dia))}`;
    return caja(H + 20, 'Gasto acumulado del mes', `<line class="eje-linea" x1="6" x2="${W - 6}" y1="${H}" y2="${H}"/>
      <path class="area-plata" d="${d}V${H}H${n1(X(0))}Z"/><path class="linea-plata traza" pathLength="1" d="${d}"/>
      <circle class="fin-plata" cx="${n1(X(f.dia))}" cy="${n1(Y(f.gastos))}" r="5"/>
      ${[1, Math.round(f.diasMes / 2), f.diasMes].map((x, i) => `<text class="eje" x="${n1(X(x - 0.5))}" y="${H + 15}" text-anchor="${['start', 'middle', 'end'][i]}">${x}</text>`).join('')}${tope ? `<line class="referencia" x1="6" x2="${W - 6}" y1="${n1(Y(tope))}" y2="${n1(Y(tope))}"/><text class="eje fuerte" x="8" y="${n1(Y(tope) - 5)}">Presupuesto ${U.plata(tope)}</text>` : ''}${toques}`,
    `Llevas ${U.plata(f.gastos)} al día ${f.dia}.`);
  }

  // Usado contra el tope. Si te pasas, la escala crece y el exceso se ve aparte.
  function medidor(g, avance, neutro) {
    const max = Math.max(g.tope, g.usado) || 1, dentro = Math.min(g.usado, g.tope), exceso = Math.max(0, g.usado - g.tope), alta = !neutro && !exceso && g.tope > 0 && g.usado / g.tope >= 0.8;
    return `<div class="medidor ${alta ? 'alta' : ''}" role="img" aria-label="${U.esc(g.nombre)}: ${U.plata(g.usado)} de ${U.plata(g.tope)}">
      <i class="crece" style="width:${dentro / max * 100}%"></i>${exceso ? `<i class="exceso crece" style="width:${exceso / max * 100}%"></i>` : ''}${avance == null ? '' : `<span style="left:${avance * g.tope / max * 100}%"></span>`}</div>`;
  }

  const barras = (xs, total) => { const max = Math.max(1, ...xs.map((x) => x.monto)); return `<ul class="barras">${xs.map((x) => `<li><span>${U.esc(x.nombre)}</span><div><i class="crece" style="width:${x.monto / max * 100}%"></i></div><b>${U.plata(x.monto)}</b><small>${Math.round(x.monto / (total || 1) * 100)}%</small></li>`).join('')}</ul>`; };

  // ---------- ejercicio ----------
  function ruta(hecho, meta) {
    const X = (k) => 8 + Math.min(1, k / meta) * (W - 16), y = 30, cx = X(hecho);
    return caja(54, `Tu trote más largo contra ${meta} km`, `<line class="ruta-pista" x1="8" x2="${W - 8}" y1="${y}" y2="${y}"/><line class="ruta-hecha traza" pathLength="1" x1="8" x2="${n1(cx)}" y1="${y}" y2="${y}"/>
      ${[10, 21, 30].filter((k) => k < meta).map((k) => `<circle class="ruta-hito ${hecho >= k ? 'paso' : ''}" cx="${n1(X(k))}" cy="${y}" r="2.5"/><text class="eje" x="${n1(X(k))}" y="${y + 19}" text-anchor="middle">${k}</text>`).join('')}
      <circle class="ruta-punto" cx="${n1(cx)}" cy="${y}" r="7"/><text class="eje fuerte" x="${n1(Math.max(22, Math.min(W - 22, cx)))}" y="${y - 13}" text-anchor="middle">${km(hecho)} km</text><text class="eje fuerte" x="${W - 8}" y="${y + 19}" text-anchor="end">${meta} km</text>`,
    `Tu trote más largo de las últimas 4 semanas: ${Math.round(hecho / meta * 100)}% de la distancia.`);
  }
  function mes(entrenos, ahora) {
    const lunes = new Date(ahora); lunes.setHours(12, 0, 0, 0); lunes.setDate(lunes.getDate() - (lunes.getDay() + 6) % 7 - 21);
    const paso = (W - 8) / 7; let s = 'LMXJVSD'.split('').map((l, i) => `<text class="eje" x="${n1(4 + paso * (i + 0.5))}" y="11" text-anchor="middle">${l}</text>`).join('');
    for (let i = 0; i < 28; i++) {
      const f = new Date(lunes); f.setDate(f.getDate() + i);
      const n = D.diasHasta(f.getTime(), ahora), xs = entrenos.filter((e) => D.claveDia(e.fecha) === D.claveDia(f.getTime())), x = 4 + paso * (i % 7 + 0.5), y = 32 + Math.floor(i / 7) * 28;
      if (n > 0) continue;
      const ks = [...new Set(xs.map(D.claveDeporte))];
      s += marca(`${n === 0 ? 'Hoy' : fechaCorta(f.getTime())}: ${xs.length ? xs.map((e) => D.nombreEntreno(e) + (e.km ? ' ' + km(e.km) + ' km' : '') + (e.min ? ' ' + e.min + ' min' : '')).join(', ') : 'sin entreno'}`,
        `<rect class="toque" x="${n1(x - paso / 2)}" y="${y - 14}" width="${n1(paso)}" height="28"/>${ks.length ? ks.slice(0, 2).map((k, j) => `<circle class="dia-e d d-${k}" cx="${n1(x + (ks.length > 1 ? j * 9 - 4.5 : 0))}" cy="${y}" r="8"/>`).join('') : `<circle class="dia-e" cx="${n1(x)}" cy="${y}" r="3"/>`}${n === 0 ? `<circle class="dia-hoy" cx="${n1(x)}" cy="${y}" r="12"/>` : ''}`);
    }
    return `<p class="leyenda">${['bici', 'trote', 'nado', 'fuerza'].map((k) => `<span><i class="redondo d-${k}"></i>${D.nombreDeporte(k)}</span>`).join('')}</p>` + caja(132, 'Tus últimas 4 semanas', s, 'Toca un día para ver el entreno.');
  }

  // ---------- proyectos: la etapa sale de la columna Estado ----------
  const ETAPAS = ['Idea', 'Desarrollo', 'Producción', 'Postproducción', 'Terminado'];
  function etapas(estado) {
    const e = String(estado || '').toLowerCase(), i = /^\W*post/.test(e) ? 3 : /^\W*pre|desarroll/.test(e) ? 1 : /producci/.test(e) ? 2 : /idea/.test(e) ? 0 : /termin/.test(e) ? 4 : -1;
    return i < 0 ? '' : `<div class="etapas" role="img" aria-label="${ETAPAS[i]}, etapa ${i + 1} de 5">${ETAPAS.map((x, j) => `<i class="${j <= i ? 'lista crece' : ''}"></i>`).join('')}<span>${ETAPAS[i]}</span></div>`;
  }

  // ---------- miniaturas ----------
  function chispa(vals, piso, techo) {
    if (vals.length < 2) return '';
    const lo = Math.min(piso, ...vals), hi = Math.max(techo, ...vals), p = vals.map((v, i) => `${n1(2 + i / (vals.length - 1) * 92)} ${n1(4 + (1 - (v - lo) / (hi - lo)) * 32)}`), fin = p[p.length - 1].split(' ');
    return `<svg class="mini-g" viewBox="0 0 100 40" aria-hidden="true"><path class="area-plata" d="M${p.join('L')}V40H2Z"/><path class="linea-plata traza" pathLength="1" d="M${p.join('L')}"/><circle class="fin-plata" cx="${fin[0]}" cy="${fin[1]}" r="3.5"/></svg>`;
  }
  function columnitas(vals) {
    const max = Math.max(1, ...vals), paso = 100 / vals.length, a = Math.min(12, paso - 4);
    return `<svg class="mini-g" viewBox="0 0 100 40" aria-hidden="true">${vals.map((v, i) => `<rect class="col crece-y ${i === vals.length - 1 ? 'actual' : ''}" x="${n1(paso * (i + 0.5) - a / 2)}" y="${n1(39 - Math.max(1.5, v / max * 35))}" width="${n1(a)}" height="${n1(Math.max(1.5, v / max * 35))}" rx="2"/>`).join('')}</svg>`;
  }

  window.OrbitaGraficos = { noche, pulso, pasos, porMes, porDeporte, sprint, dia, tiempo, semanas, sueno, meses, acumulado, medidor, barras, ruta, mes, etapas, chispa, columnitas, km };
})();
