# Propuestas para el cerebro

Nada de esto está publicado y `Code.gs` no cambió. Primero hay que comparar `Code.gs` con el desplegado.

**`proyectos.gs`**: separa Terminado y Pausa, y lee "⚡ Siguiente Paso (1 Acción)" y "📅 Fecha Paso", que hoy el cerebro no encuentra. Para probarlo: en una implementación de prueba aparte, reemplaza `proyectos_()` por este archivo.

**Campos que la vista Hoy ya sabe mostrar** (cuando `todo_()` los mande; ejemplo en `?demo=completo`):

```js
prioridades: { fecha: 'AAAA-MM-DD', estado: 'generado|revisado|corregido|plan_b', generado_por: '', lista: [{ texto, motivo }] }
deporte: { ultimo: { fecha /* ms */, tipo, km, rpe, dolor, zona } }
```

Mientras no lleguen, Hoy arma un plan B y no muestra el último entreno.
