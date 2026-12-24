// ÓRBITA · acciones de un toque: piden el cambio al cerebro, avisan y dejan deshacer.
(function () {
  const U = window.OrbitaUI, API = window.OrbitaAPI, D = window.OrbitaDatos;
  const CUENTAS = [['mercado_pago', 'Mercado Pago'], ['bice', 'BICE']], TIPOS = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['movimiento_interno', 'Entre mis cuentas']];
  let refrescar = () => {};

  async function hacer(accion, datos, listo) {
    const r = await API.accion(accion, datos);
    U.toast(r.detalle || listo, r.cambio ? { texto: 'Deshacer', hacer: () => deshacer(r.cambio) } : null);
    refrescar();
    return r;
  }
  // Para botones sueltos: el error se muestra y nada queda a medias en pantalla.
  const tocar = (accion, datos, listo) => hacer(accion, datos, listo).catch((e) => U.toast(e.message));
  const deshacer = (id) => tocar('deshacer', { id }, 'Deshecho');

  // ---------- movimientos ----------
  const camposMovimiento = (m, cats) => [
    { id: 'tipo', nombre: 'Qué es', opciones: TIPOS, valor: m.tipo || 'gasto' },
    { id: 'monto', nombre: 'Monto', valor: m.monto || '', numero: true },
    { id: 'categoria', nombre: 'Categoría', opciones: [['', 'Elige una']].concat(cats.map((c) => [c, c])), valor: m.categoria || '', si: (x) => x.tipo !== 'movimiento_interno' },
    { id: 'descripcion', nombre: 'Detalle', valor: m.comercio || '', si: (x) => x.tipo !== 'movimiento_interno' }];
  const deQueCuenta = (m) => [
    { id: 'cuenta_origen', nombre: 'Salió de', opciones: CUENTAS, valor: m.cuenta_origen || 'mercado_pago', si: (x) => x.tipo === 'movimiento_interno' },
    { id: 'cuenta_destino', nombre: 'Entró a', opciones: CUENTAS, valor: m.cuenta_destino || 'bice', si: (x) => x.tipo === 'movimiento_interno' }];

  const revisar = (m, cats) => U.formulario({ titulo: 'Revisar movimiento', nota: m.texto, campos: camposMovimiento(m, cats).concat(deQueCuenta(m)), si: 'Confirmar', otra: 'Descartar',
    enviar: (x) => hacer('mov_confirmar', { ...x, huella: m.huella }, 'Anotado en tu mes'), alOtra: () => hacer('mov_descartar', { huella: m.huella }, 'Descartado') });
  const anotar = (cats) => U.formulario({ titulo: 'Anotar movimiento', si: 'Anotar',
    campos: camposMovimiento({}, cats).concat([{ id: 'cuenta', nombre: 'Cuenta', opciones: CUENTAS, valor: 'mercado_pago', si: (x) => x.tipo !== 'movimiento_interno' }], deQueCuenta({}), [{ id: 'fecha', nombre: 'Fecha', tipo: 'date', valor: D.claveDia(Date.now()) }]),
    enviar: (x) => hacer('mov_manual', x, 'Anotado en tu mes') });

  // ---------- cobros ----------
  const cobroNuevo = () => U.formulario({ titulo: 'Nuevo cobro', si: 'Guardar', campos: [{ id: 'quien', nombre: 'Quién te debe' }, { id: 'descripcion', nombre: 'Por qué trabajo' }, { id: 'monto', nombre: 'Monto', numero: true },
    { id: 'fecha_esperada', nombre: 'Cuándo debería pagar (opcional)', tipo: 'date' }, { id: 'proyecto', nombre: 'Proyecto (opcional)' }], enviar: (x) => hacer('cobro_nuevo', x, 'Cobro guardado') });

  // ---------- proyectos ----------
  const proyecto = (p, grupo) => U.formulario({ titulo: p.nombre, nota: 'Cambia el Estado en tu planilla Manejo de fondos.', si: 'Guardar',
    campos: [{ id: 'estado', nombre: 'Estado', opciones: [['activo', 'Activo'], ['pausa', 'En pausa'], ['terminado', 'Terminado']], valor: { pausa: 'pausa', terminados: 'terminado' }[grupo] || 'activo' }],
    enviar: (x) => hacer('proyecto_estado', { nombre: p.nombre, estado: x.estado }, 'Proyecto actualizado') });

  // ---------- entrenos ----------
  const numeros = (a, b) => [['', '–']].concat(Array.from({ length: b - a + 1 }, (_, i) => [String(a + i), String(a + i)]));
  function completarEntreno(e, zonas) {
    if (!e) return;
    const grupos = [['trote', 'Trote'], ['fuerza', 'Calistenia o fuerza'], ['cerro', 'Cerro'], ['movilidad', 'Movilidad'], ['cardio', 'Natación o bici']], sabe = grupos.some((g) => g[0] === e.grupo);
    U.formulario({ titulo: '¿Cómo te sentiste?', nota: [D.nombreEntreno(e), e.km ? String(e.km).replace('.', ',') + ' km' : '', e.min ? e.min + ' min' : ''].filter(Boolean).join(', '), si: 'Registrar',
      campos: [{ id: 'grupo', nombre: 'Tipo', opciones: sabe ? grupos : [['', 'Elige uno']].concat(grupos), valor: sabe ? e.grupo : '' }, { id: 'rpe', nombre: 'Esfuerzo, de 1 a 10', opciones: numeros(1, 10), valor: '' }, { id: 'dolor', nombre: 'Dolor, de 0 a 10', opciones: numeros(0, 10), valor: '' },
        { id: 'zona', nombre: 'Dónde', opciones: (zonas || ['Ninguna']).map((z) => [z, z]), valor: 'Ninguna', si: (x) => Number(x.dolor) > 0 }, { id: 'notas', nombre: 'Notas (opcional)' }, { id: 'guardia', nombre: 'Semana de guardia', casilla: true }],
      enviar: (x) => hacer('entreno_completar', { ...x, huella: e.huella }, 'Entreno registrado') });
  }

  window.OrbitaAcciones = { alCambiar(fn) { refrescar = fn; }, tocar, deshacer, revisar, anotar, cobroNuevo, proyecto, completarEntreno };
})();
