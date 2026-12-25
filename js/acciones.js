// ÓRBITA · acciones de un toque: piden el cambio al cerebro, avisan y dejan deshacer.
(function () {
  const U = window.OrbitaUI, API = window.OrbitaAPI, D = window.OrbitaDatos;
  const CUENTAS = [['mercado_pago', 'Mercado Pago'], ['bice', 'BICE']], TIPOS = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['movimiento_interno', 'Entre mis cuentas']];
  const K = window.OrbitaCambios;
  let app = { datos: () => null, repintar() {}, guardado() {} };

  // Ya estaba hecho (por ejemplo, lo confirmaste desde la notificación): no es un error, se saca de la lista igual.
  const YA = ['ya_revisado', 'no_pendiente', 'ya_registrado', 'ya_deshecho'];

  // Se ve al tiro, se guarda por detrás y, si falla, vuelve atrás y lo dice en la misma fila.
  // op.abrir: vuelve a abrir el formulario con lo escrito. op.pedido: mismo número = nunca se guarda dos veces.
  async function hacer(accion, datos, listo, op = {}) {
    const x = K.crear(accion, datos, K.antesDe(app.datos(), accion, datos));
    if (!x) return;                                                  // eso mismo ya se está guardando
    const pedido = op.pedido || API.nuevoPedido();
    x.reintentar = () => { K.quitar(x.id); return hacer(accion, datos, listo, { ...op, pedido }); };
    app.repintar();
    try {
      if (op.despues) await op.despues;                              // varios seguidos: de a uno, para no chocar en el candado
      const r = await API.accion(accion, datos, pedido);
      K.ok(x, r); app.repintar();
      if (!op.callado) U.toast(r.detalle || listo, r.cambio ? { texto: 'Deshacer', hacer: () => deshacer(r.cambio) } : null);
    } catch (e) {
      if (YA.includes(e.codigo)) { K.ok(x, { yaEstaba: true }); U.toast('Eso ya estaba guardado.'); }
      else {
        const m = e.codigo ? e.message : 'No hubo señal. Si alcanzó a guardarse, Reintentar no lo repite.';
        // si el cerebro dijo que no, se abre lo escrito para corregirlo; sin señal, se repite con el mismo número
        x.otra = e.codigo && op.abrir ? () => { K.quitar(x.id); app.repintar(); op.abrir(datos); } : x.reintentar;
        K.falla(x, m); U.toast('No se guardó. ' + m, { texto: 'Reintentar', hacer: x.otra });
      }
      app.repintar();
    }
    app.guardado();
  }
  const tocar = hacer;

  async function deshacer(id) {
    const x = K.buscarCambio(id);
    if (x) { K.deshacer(x); app.repintar(); }
    try {
      const r = await API.accion('deshacer', { id });
      if (x) K.deshecho(x, r);
      U.toast('Deshecho');
    } catch (e) {
      if (e.codigo === 'ya_deshecho') { if (x) K.deshecho(x); } else if (x) K.noDeshecho(x);
      U.toast(e.codigo ? e.message : 'No hubo señal: no se pudo deshacer. Intenta de nuevo.');
    }
    app.repintar(); app.guardado();
  }

  // Los botones de una fila que no se guardó. Devuelve true si el toque era de uno de ellos.
  function tocarFalla(e) {
    const b = e.target.closest('[data-falla]'); if (!b) return false;
    const x = K.cambio(b.closest('[data-cambio]').dataset.cambio); if (!x) return true;
    if (b.dataset.falla === 'reintentar') x.otra();
    else { K.quitar(x.id); app.repintar(); }
    return true;
  }

  const monto = (x) => (Number(x.monto) > 0 ? '' : 'Escribe el monto.');
  // Mercado Pago guarda dos partes (Básico y Ahorro): cuando entra plata, él dice en cuál queda. Solo si el cerebro mueve los saldos.
  function partesMP() {
    const d = app.datos() || {}; if (!(d.puede || []).includes('saldos_solos')) return [];
    const xs = D.cuentas(d.finanzas).lista.filter((c) => c.banco === 'Mercado Pago').map((c) => c.nombre); return xs.length > 1 ? xs : [];
  }
  const entraMP = (x, cuenta) => (x.tipo === 'ingreso' ? (x.cuenta || cuenta) === 'mercado_pago' : x.tipo === 'movimiento_interno' && x.cuenta_destino === 'mercado_pago');
  const pideParte = (m) => partesMP().length > 1 && entraMP(m, m.cuenta);
  const dondeQueda = (v, cuenta) => { const xs = partesMP(); return xs.length ? [{ id: 'parte', nombre: '¿Dónde queda?', opciones: [['', 'Elige una']].concat(xs.map((n) => [n, n])), valor: v.parte || '', si: (x) => entraMP(x, cuenta) }] : []; };
  const conParte = (x, cuenta) => { const y = { ...x }; if (!entraMP(x, cuenta)) delete y.parte; return y; };
  const faltaParte = (x, cuenta) => ('parte' in x && !x.parte && entraMP(x, cuenta) ? 'Elige dónde queda la plata.' : '');
  const movimientoListo = (x) => monto(x) || (x.tipo !== 'movimiento_interno' && !x.categoria ? 'Elige una categoría.' : x.tipo === 'movimiento_interno' && x.cuenta_origen === x.cuenta_destino ? 'Elige dos cuentas distintas.' : '');

  // ---------- movimientos ----------
  const camposMovimiento = (m, cats) => [
    { id: 'tipo', nombre: 'Qué es', opciones: TIPOS, valor: m.tipo || 'gasto' },
    { id: 'monto', nombre: 'Monto', valor: m.monto || '', numero: true },
    { id: 'categoria', nombre: 'Categoría', opciones: [['', 'Elige una']].concat(cats.map((c) => [c, c])), valor: m.categoria || '', si: (x) => x.tipo !== 'movimiento_interno' },
    { id: 'descripcion', nombre: 'Detalle', valor: m.comercio || '', si: (x) => x.tipo !== 'movimiento_interno' }];
  const deQueCuenta = (m) => [
    { id: 'cuenta_origen', nombre: 'Salió de', opciones: CUENTAS, valor: m.cuenta_origen || 'mercado_pago', si: (x) => x.tipo === 'movimiento_interno' },
    { id: 'cuenta_destino', nombre: 'Entró a', opciones: CUENTAS, valor: m.cuenta_destino || 'bice', si: (x) => x.tipo === 'movimiento_interno' }];

  const revisar = (m, cats, y = {}) => { const v = { ...m, ...y, comercio: y.descripcion || m.comercio }; U.formulario({ titulo: 'Revisar movimiento', nota: m.texto, campos: camposMovimiento(v, cats).concat(deQueCuenta(v), dondeQueda(v, m.cuenta)), si: 'Confirmar', otra: 'Descartar', validar: (x) => movimientoListo(x) || faltaParte(x, m.cuenta),
    enviar: (x) => hacer('mov_confirmar', { ...conParte(x, m.cuenta), huella: m.huella }, 'Anotado en tu mes', { abrir: (z) => revisar(m, cats, z) }), alOtra: () => hacer('mov_descartar', { huella: m.huella }, 'Descartado') }); };
  const anotar = (cats, y = {}) => { const v = { ...y, comercio: y.descripcion }; U.formulario({ titulo: 'Anotar movimiento', si: 'Anotar', validar: (x) => movimientoListo(x) || faltaParte(x),
    campos: camposMovimiento(v, cats).concat([{ id: 'cuenta', nombre: 'Cuenta', opciones: CUENTAS, valor: y.cuenta || 'mercado_pago', si: (x) => x.tipo !== 'movimiento_interno' }], deQueCuenta(v), dondeQueda(v), [{ id: 'fecha', nombre: 'Fecha', tipo: 'date', valor: y.fecha || D.claveDia(Date.now()) }]),
    enviar: (x) => hacer('mov_manual', conParte(x), 'Anotado en tu mes', { abrir: (z) => anotar(cats, z) }) }); };

  // Los saldos se escriben a mano: aquí se corrigen todos de una vez.
  const saldos = (cuentas, y) => U.formulario({ titulo: 'Corregir saldos', nota: 'Mira cuánto hay hoy en cada cuenta y escríbelo. Se guarda en tu planilla.', si: 'Guardar',
    campos: cuentas.map((c, i) => ({ id: 'c' + i, nombre: c.nombre + (c.banco ? ', ' + c.banco : ''), valor: y ? y.saldos[c.nombre] : Math.round(c.saldo), numero: true })),
    validar: (x) => (cuentas.some((c, i) => x['c' + i] === '') ? 'Falta un saldo. Si no hay nada, escribe 0.' : ''),
    enviar: (x) => hacer('cuentas_saldo', { saldos: Object.fromEntries(cuentas.map((c, i) => [c.nombre, Number(x['c' + i])])) }, 'Saldos al día', { abrir: (z) => saldos(cuentas, z) }) });

  // ---------- cobros ----------
  const cobroNuevo = (y = {}) => U.formulario({ titulo: 'Nuevo cobro', si: 'Guardar', campos: [{ id: 'quien', nombre: 'Quién te debe', valor: y.quien }, { id: 'descripcion', nombre: 'Por qué trabajo', valor: y.descripcion }, { id: 'monto', nombre: 'Monto', numero: true, valor: y.monto },
    { id: 'fecha_esperada', nombre: 'Cuándo debería pagar (opcional)', tipo: 'date', valor: y.fecha_esperada }, { id: 'proyecto', nombre: 'Proyecto (opcional)', valor: y.proyecto }],
    validar: (x) => (!x.quien && !x.descripcion ? 'Escribe quién te debe o por qué trabajo.' : monto(x)), enviar: (x) => hacer('cobro_nuevo', x, 'Cobro guardado', { abrir: cobroNuevo }) });

  // ---------- proyectos ----------
  const proyecto = (p, grupo) => U.formulario({ titulo: p.nombre, nota: 'Cambia el Estado en tu planilla Manejo de fondos.', si: 'Guardar',
    campos: [{ id: 'estado', nombre: 'Estado', opciones: [['activo', 'Activo'], ['pausa', 'En pausa'], ['terminado', 'Terminado']], valor: { pausa: 'pausa', terminados: 'terminado' }[grupo] || 'activo' }],
    enviar: (x) => hacer('proyecto_estado', { nombre: p.nombre, estado: x.estado }, 'Proyecto actualizado') });
  // Lo que cambió en la hoja de interruptores: se ve todo al tiro y se guarda de a uno.
  function elegirProyectos(xs) {
    if (xs.length === 1) return hacer('proyecto_estado', xs[0], xs[0].estado === 'activo' ? 'Ahora trabajas en ' + xs[0].nombre : xs[0].nombre + ' quedó en pausa');
    let antes = null;
    xs.forEach((x, i) => { antes = hacer('proyecto_estado', x, 'Listo, tus proyectos quedaron al día', { despues: antes, callado: i < xs.length - 1 }); });
  }
  const proyectoNuevo = (y = {}) => U.formulario({ titulo: 'Agregar un proyecto', nota: 'Queda en tu planilla Manejo de fondos, hoja Proyectos.', si: 'Agregar',
    campos: [{ id: 'nombre', nombre: 'Nombre', valor: y.nombre }, { id: 'estado', nombre: '¿En qué está?', opciones: [['activo', 'Estoy trabajando en él'], ['pausa', 'En pausa'], ['idea', 'Es una idea']], valor: y.estado || 'activo' }, { id: 'disciplina', nombre: 'De qué se trata (opcional)', valor: y.disciplina },
      { id: 'paso', nombre: 'Siguiente paso (opcional)', valor: y.paso, si: (x) => x.estado === 'activo' }, { id: 'fecha', nombre: 'Para cuándo (opcional)', tipo: 'date', valor: y.fecha, si: (x) => x.estado === 'activo' && !!x.paso }],
    validar: (x) => (x.nombre ? '' : 'Escribe el nombre.'), enviar: (x) => hacer('proyecto_nuevo', x, 'Proyecto agregado', { abrir: proyectoNuevo }) });
  const diaDe = (ms) => (ms ? D.claveDia(ms) : '');
  const paso = (p, y) => { const a = y || { paso: p.paso ? p.paso.texto : '', fecha: p.paso ? diaDe(p.paso.fecha) : '' };
    U.formulario({ titulo: p.nombre, si: 'Guardar', campos: [{ id: 'paso', nombre: 'Siguiente paso', valor: a.paso }, { id: 'fecha', nombre: 'Para cuándo (opcional)', tipo: 'date', valor: a.fecha }],
      validar: (x) => (x.paso ? '' : 'Escribe cuál es el siguiente paso.'), enviar: (x) => hacer('proyecto_paso', { nombre: p.nombre, ...x }, 'Paso guardado', { abrir: (z) => paso(p, z) }) }); };
  const pasoHecho = (p, y = {}) => U.formulario({ titulo: '¡Bien! ¿Qué sigue?', nota: 'Hiciste: ' + p.paso.texto, si: 'Guardar', campos: [{ id: 'paso', nombre: 'Siguiente paso (puedes dejarlo vacío)', valor: y.paso }, { id: 'fecha', nombre: 'Para cuándo (opcional)', tipo: 'date', valor: y.fecha, si: (x) => !!x.paso }],
    enviar: (x) => hacer('proyecto_paso', { nombre: p.nombre, paso: x.paso, fecha: x.paso ? x.fecha : '', hecho: true }, 'Paso hecho', { abrir: (z) => pasoHecho(p, z) }) });
  const fondo = (f, estado) => hacer('fondo_estado', { organismo: f.organismo, linea: f.linea || '', estado }, { postular: 'Vas a postular', no: 'Fuera de tu lista', decidir: 'Volvió a la lista', enviado: 'Enviado. Ahora a esperar' }[estado]);

  // ---------- entrenos ----------
  const numeros = (a, b) => [['', '–']].concat(Array.from({ length: b - a + 1 }, (_, i) => [String(a + i), String(a + i)]));
  // Lo hizo y el reloj no lo registró. Se anota con la hora agendada, así no se repite si se toca dos veces.
  const entrenoHecho = (e, y = {}) => U.formulario({ titulo: '¿Lo hiciste?', nota: `${e.titulo}, ${D.diaCorto(e.inicio)}. El reloj no lo registró.`, si: 'Sí, anotarlo',
    campos: [{ id: 'min', nombre: 'Cuántos minutos', numero: true, valor: y.min || e.min || '' }].concat(/^(trote|bici|cerro)$/.test(e.deporte) ? [{ id: 'km', nombre: 'Kilómetros (opcional)', valor: y.km }] : []),
    validar: (x) => (Number(x.min) >= 5 && Number(x.min) <= 600 ? '' : 'Escribe los minutos, 5 o más.'),
    enviar: (x) => hacer('entreno_nuevo', { huella: 'app|' + e.inicio, inicio: new Date(e.inicio).toISOString(), tipo: D.tipoDe(e), min: Number(x.min), km: Number(String(x.km || 0).replace(',', '.')) || 0 }, 'Anotado. Abajo puedes decir cómo te sentiste', { abrir: (z) => entrenoHecho(e, z) }) });
  function completarEntreno(e, zonas) {
    if (!e) return;
    const tipos = D.tiposDe(e);
    U.formulario({ titulo: '¿Cómo te sentiste?', nota: [D.nombreEntreno(e), e.km ? String(e.km).replace('.', ',') + ' km' : '', e.min ? e.min + ' min' : ''].filter(Boolean).join(', '), si: 'Registrar',
      campos: [{ id: 'grupo', nombre: 'Tipo', opciones: tipos.opciones, valor: tipos.elegido }, { id: 'rpe', nombre: 'Esfuerzo, de 1 a 10', opciones: numeros(1, 10), valor: '' }, { id: 'dolor', nombre: 'Dolor, de 0 a 10', opciones: numeros(0, 10), valor: '' },
        { id: 'zona', nombre: 'Dónde', opciones: (zonas || ['Ninguna']).map((z) => [z, z]), valor: 'Ninguna', si: (x) => Number(x.dolor) > 0 }, { id: 'notas', nombre: 'Notas (opcional)' }, { id: 'guardia', nombre: 'Semana de guardia', casilla: true }],
      validar: (x) => (!x.grupo ? 'Elige qué tipo de entreno fue.' : !x.rpe ? 'Elige el esfuerzo.' : x.dolor === '' ? 'Elige el dolor (0 si no hubo).' : ''),
      enviar: (x) => hacer('entreno_completar', { ...x, ...D.tipoElegido(e, x.grupo, x.notas), huella: e.huella }, 'Entreno registrado') });
  }

  // El cerebro mira todo de nuevo. No cambia nada tuyo.
  async function revisarDatos() {
    try { const r = await API.accion('revisar_datos', {}); U.toast(r.detalle || 'Revisado'); } catch (e) { U.toast(e.codigo ? e.message : 'No hubo señal. Intenta de nuevo.'); }
    app.guardado();
  }

  window.OrbitaAcciones = { revisarDatos, alCambiar(x) { app = x; }, tocar, deshacer, tocarFalla, pideParte, revisar, anotar, saldos, cobroNuevo, proyecto, elegirProyectos, proyectoNuevo, paso, pasoHecho, fondo, completarEntreno, entrenoHecho };
})();
