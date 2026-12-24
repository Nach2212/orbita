# Actualizar el cerebro

Los archivos nuevos no reemplazan nada hasta el paso 5. Ojo: al pegar el código en tu proyecto, los activadores
(cada 10 minutos) ya lo usan, pero no escriben prioridades ni revisan fuentes hasta que corras `prepararPlanilla`.

1. En tu proyecto de Apps Script, **copia el `Code.gs` actual** a un lugar seguro. Después reemplázalo y crea `Base`, `Acciones`, `Dia`, `Proyectos` y `Preparar` con los `.gs` de esta carpeta.
2. En `Config.gs` agrega `REGISTRO_ID` y `FORM_ENTRENO` (ver `Config.ejemplo.gs`).
3. Ejecuta `respaldarPlanillas` (copia tus 4 planillas en Drive) y después `prepararPlanilla` (crea las pestañas que falten en "Órbita · datos").
4. Ejecuta `crearLlavePC` y `crearLlaveCelular`. Cada llave aparece **una sola vez** en el registro de ejecución. Si se pierde, se crea otra y la anterior deja de servir.
5. **Implementar → Nueva implementación → Aplicación web** da una dirección de prueba; la que usa Órbita sigue igual.
   Cuando todo esté bien: **Administrar implementaciones →** la de siempre **→ editar → Versión nueva**.

Volver atrás: en Administrar implementaciones, elige la versión anterior, y vuelve a pegar tu `Code.gs` guardado.

Opcional: `verDistanciasRotas` muestra las distancias de Registro que Sheets guardó o muestra como fecha; `repararDistancias` las corrige.

## Qué puede escribir

| Dónde | Qué | Cuándo |
| --- | --- | --- |
| Flujo de ingresos, mes | una fila nueva al final | solo al confirmar o anotar |
| Manejo de fondos, Proyectos | la columna Estado | solo al tocar Pausar, Terminar o Reactivar |
| Registro fisico | el formulario, o una fila si el entreno es de otro día | solo al decir cómo te sentiste |
| Órbita · datos | sus pestañas | siempre |

Nunca borra filas. Si falta una columna o hay dos filas iguales, no escribe y lo dice. Cada cambio queda en `Bitácora` y se deshace por 24 horas (los entrenos no: ya están en el formulario).
