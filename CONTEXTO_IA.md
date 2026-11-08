# Órbita · contexto para asistentes de IA

> Léelo entero antes de tocar código. Resume cómo está armado el ecosistema, qué reglas no se rompen y dónde vive cada cosa.
> Dueño: Nacho (Ignacio Aguayo, GitHub `Nach2212`), Concepción, Chile. Habla en español chileno, prefiere respuestas cortas.

## 1. Qué es
App web personal (PWA) que junta en un solo lugar:
- **Hoy**: aire de la pieza, clima, próximo evento del calendario, plata de la semana, siguiente paso de proyectos.
- **Casa**: sensores del robot **K-PLER** (ESP32 + sensor SCD41: CO₂, temperatura, humedad), gráfico 24 h, reporte de la noche, órdenes al aparato.
- **Finanzas**: lee su planilla de Google Sheets (solo lectura), presupuesto por grupos, límite semanal, consejos.
- **Proyectos**: lee su planilla de proyectos y fondos concursables, muestra el siguiente paso de cada proyecto y fondos por vencer.
- **Deporte**: pendiente (etapa 3, no implementado).

App en vivo: https://nach2212.github.io/orbita/ · Demo sin login: `?demo=1`

## 2. Arquitectura
```
ESP32 (K-PLER) ──HTTP──> ThingSpeak (canal de datos + TalkBack de órdenes + canal "agenda")
                              ▲
App (GitHub Pages) ──POST──> Cerebro (Google Apps Script) ──> Google Sheets / Calendar / ntfy (alertas)
     login Google (GIS)          verifica el token y que sea el dueño
```
- **App**: HTML + CSS + JS vanilla, **sin build**, sin frameworks. Se publica sola al hacer push a `main` (GitHub Pages).
- **Cerebro**: Apps Script desplegado como aplicación web. La app le hace POST con `Content-Type: text/plain` (para evitar CORS) y body JSON `{accion, token, ...}`.
- **Login**: Google Identity Services → ID token → el cerebro lo valida con `tokeninfo` (aud == CLIENT_ID y email == DUENO). Nadie más entra.

## 3. Dónde está cada cosa
| Qué | Dónde |
|---|---|
| Código fuente (verdad única) | GitHub `Nach2212/orbita`, rama `main` |
| App | `index.html`, `js/`, `css/`, `icons/`, `manifest.webmanifest`, `sw.js` |
| Cerebro | `cerebro/Code.gs` (+ `Config.ejemplo.gs`, `appsscript.json`) — se pega a mano en script.google.com |
| Claves del cerebro | `cerebro/Config.gs` **solo en el PC de Nacho y en Apps Script. NUNCA se sube a GitHub** (está en `.gitignore`) |
| Firmware K-PLER | `Documents/Arduino/kpler_mini/` (Arduino IDE, ESP32 core 3.x). `config.h` tiene WiFi y claves: **no sobrescribir** |
| Firmware cortina (en desarrollo) | `Documents/Arduino/cortina_prueba/` (ESP32-C3 SuperMini + 28BYJ-48 + ULN2003) y modelos 3D en `3D/` |

### Archivos de la app
- `js/config.js` — `CEREBRO_URL`, `CLIENT_ID`, `NOMBRE`, `REFRESCO_SEG`. Públicos por diseño.
- `js/api.js` — token, `llamar(accion, datos)`, `todo()` con caché en localStorage (muestra lo guardado y luego refresca).
- `js/app.js` — módulos (`MODULOS = [{id, nombre, activo, pintar}]`), navegación por hash (`#hoy`, `#casa`…), cada módulo tiene su `pintarX()`.
- `js/ui.js` — helpers de interfaz: `kpler(nivel)` (cara SVG del robot, igual a la de la pantalla del ESP32), `grafico()`, íconos del clima, toast, confirmar.
- `js/demo.js` — datos de ejemplo para `?demo=1`. **Si agregas un campo nuevo al cerebro, agrégalo también aquí.**
- `css/orbita.css` — tema oscuro, acento cian (`#22D3EE`), marca de Nacho.
- `sw.js` — service worker. **Sube `VERSION` cada vez que cambies archivos de la app** (si no, el celular sigue con la versión vieja).

### Cerebro (`cerebro/Code.gs`)
- `doPost`: acciones `yo`, `todo` (devuelve `{aparatos, clima, eventos, finanzas, proyectos}`), `orden` (manda una orden al K-PLER por TalkBack).
- Planilla propia "Órbita · datos" (pestañas Aparatos, Historial, Horas), creada por `instalar()`.
- Activadores: `cadaDiezMinutos`, `resumirDiario` (3 AM), `finanzasDiario` (9 AM), `proyectosDiario` (10 AM).
- `finanzas_()`: lee la planilla de finanzas (`FINANZAS_ID`). Pestañas por mes "Octubre 2026" con encabezados Fecha/Tipo/Categoría/Descripción/Monto; pestaña `Presupuesto` (Categoría → Grupo: Básico/Ocio/Lab); topes fijos en `PRESUPUESTO_MES`; límite semanal = tope/4.
- `proyectos_()`: lee la planilla de proyectos (`PROYECTOS_ID`), pestañas Fondos y Proyectos; columnas "Siguiente paso" y "Fecha paso".
- Alertas al celular con **ntfy** (`avisar_`).

## 4. Reglas que no se rompen
1. **Nunca subir secretos**: `Config.gs`, `config.h`, claves de ThingSpeak, WiFi. Tampoco imprimirlos en logs.
2. **Planillas de Nacho = solo lectura.** Tiene automatizaciones con Gemini sobre ellas: no escribir, renombrar ni mover columnas. Buscar pestañas y columnas **por nombre**, nunca por posición.
3. **Sin build ni dependencias** en la app: debe seguir funcionando subiendo archivos a GitHub Pages tal cual.
4. Todo en hora `America/Santiago`. ThingSpeak viene en UTC; el cerebro convierte.
5. Las órdenes al aparato llevan hora (`orden|unix`) y vencen a los 2 min.
6. Mantener el modo demo funcionando.
7. Textos en español chileno, cortos y claros.

## 5. Cómo se publica un cambio
- **App**: commit + push a `main` → GitHub Pages actualiza en 1–2 min. Recuerda subir `VERSION` en `sw.js`.
- **Cerebro**: copiar `cerebro/Code.gs` a script.google.com → **Implementar → Administrar implementaciones → ✏️ → Nueva versión** (si no, la URL sigue sirviendo la versión anterior). Si se agregan constantes nuevas, añadirlas a `Config.gs` y `Config.ejemplo.gs`. Si se agregan activadores, correr `instalar()`.
- **Probar local**: `python -m http.server 8000` en la carpeta y abrir `http://localhost:8000/?demo=1`.

## 6. Pendientes conocidos
- Etapa 3 **Deporte**: planilla "Registro fisico" en Drive (aún no leída).
- Grupo **Lab** de finanzas sin categorías asignadas (idea: categoría "Lab / Proyectos").
- **Cortina**: ESP32-C3 a batería 18650 + panel solar; falta el firmware final (deep sleep, abrir/cerrar desde Órbita, amanecer según el calendario) y sumarla como aparato en Casa.
- K-PLER: LED RGB del clima y perilla de brillo en firmware 2.6; falta el condensador para el titileo.
