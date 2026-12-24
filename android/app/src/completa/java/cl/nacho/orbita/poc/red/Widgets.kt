package cl.nacho.orbita.poc.red

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import cl.nacho.orbita.poc.R
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

/** Los widgets de inicio. Se agregan por separado, leen el último resumen guardado y al tocarlos abren su parte de Órbita. */
abstract class WidgetOrbita(private val pagina: String) : AppWidgetProvider() {

    /** Alto disponible del widget que se está dibujando, en dp. */
    protected var alto: Float = 120f

    /** [ancho] es el espacio para dibujar, en dp. */
    protected abstract fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float): RemoteViews

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        pintar(context)
        Nube.enviarPendientes(context)
    }

    /** Al cambiarle el tamaño se vuelve a dibujar a su medida. */
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, opciones: Bundle) = pintar(context)

    fun pintar(context: Context) {
        val con = Conexion(context)
        val r = runCatching { JSONObject(con.resumen) }.getOrNull()
        val manager = AppWidgetManager.getInstance(context)
        val abrir = PendingIntent.getActivity(context, 10 + pagina.hashCode(), OrbitaActivity.abrir(context, pagina), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        manager.getAppWidgetIds(ComponentName(context, javaClass)).forEach { id ->
            val ancho = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250)
            alto = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 120).toFloat().coerceIn(90f, 600f)
            val v = vista(context, r, con, (ancho - 28f).coerceIn(80f, 600f))
            v.setOnClickPendingIntent(android.R.id.background, abrir)
            manager.updateAppWidget(id, v)
        }
    }

    protected fun RemoteViews.poner(id: Int, texto: String) {
        setTextViewText(id, texto)
        setViewVisibility(id, if (texto.isBlank()) View.GONE else View.VISIBLE)
    }

    protected fun RemoteViews.dibujar(context: Context, ancho: Float, alto: Float, hay: Boolean, que: String, como: Dibujo.() -> Unit) {
        setViewVisibility(R.id.dibujo, if (hay) View.VISIBLE else View.GONE)
        if (!hay) return
        setImageViewBitmap(R.id.dibujo, Dibujo(ancho, alto, context.resources.displayMetrics.density).apply(como).imagen)
        setContentDescription(R.id.dibujo, que)
    }

    protected fun viejo(r: JSONObject?, con: Conexion): String? =
        if (r != null && System.currentTimeMillis() - con.ultimoEnvio > 3 * 3_600_000L) "Datos de las ${Widgets.hora(con.ultimoEnvio)}" else null
}

object Widgets {
    /** Píxeles máximos de una imagen de widget (~600 KB): una más grande puede no pasar al launcher y el widget queda en blanco. */
    const val MAX_PIXELES = 150_000f

    /** Escala de dibujo: la densidad de la pantalla, bajada lo justo para no pasar MAX_PIXELES. */
    fun escalaSegura(ancho: Float, alto: Float, densidad: Float): Float {
        if (ancho <= 0f || alto <= 0f) return densidad
        val tope = kotlin.math.sqrt(MAX_PIXELES / (ancho * alto))
        return minOf(densidad, tope).coerceAtLeast(0.5f)
    }

    const val SIN_CONECTAR = "Abre la app para conectar con Órbita."
    private val HORA = DateTimeFormatter.ofPattern("HH:mm").withZone(TiempoChile.ZONA_CHILE)

    fun hora(ms: Long): String = HORA.format(Instant.ofEpochMilli(ms))
    fun pintar(context: Context) {
        listOf(WidgetHoy(), WidgetAire(), WidgetPlazos()).forEach { it.pintar(context) }
        WidgetAtardecer.pintar(context)
        WidgetMarte.pintar(context)
    }
    fun JSONArray?.objetos(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).map { getJSONObject(it) }
}

/** Agenda y prioridades de hoy. */
class WidgetHoy : WidgetOrbita("hoy") {

    override fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float) = RemoteViews(context.packageName, R.layout.widget_hoy).apply {
        val hoy = LocalDate.now(TiempoChile.ZONA_CHILE)
        setTextViewText(R.id.fecha, FECHA.format(hoy).replaceFirstChar { it.uppercase() })
        setTextViewText(R.id.agenda, if (r == null) Widgets.SIN_CONECTAR else agenda(r, hoy))
        dibujar(context, ancho, 40f, r?.optJSONArray("eventos") != null, "Tu día") { dia(bloques(r!!, hoy), hoy.hora(System.currentTimeMillis())) }
        poner(R.id.prioridades, r?.let { prioridades(it, hoy) }.orEmpty())
        val bandeja = r?.optInt("porRevisar") ?: 0
        poner(R.id.pie, listOfNotNull(
            if (bandeja > 0) "$bandeja ${if (bandeja == 1) "aviso" else "avisos"} del banco por revisar" else null, viejo(r, con)
        ).joinToString(". "))
    }

    private fun LocalDate.hora(ms: Long) = (ms - atStartOfDay(TiempoChile.ZONA_CHILE).toInstant().toEpochMilli()) / 3_600_000f

    private fun bloques(r: JSONObject, hoy: LocalDate) = with(Widgets) { r.optJSONArray("eventos").objetos() }.filter { !it.optBoolean("todoElDia") }
        .map { Dibujo.Bloque(hoy.hora(it.optLong("inicio")), hoy.hora(it.optLong("fin")), ENTRENO.containsMatchIn(it.optString("titulo"))) }
        .filter { it.fin > 0f && it.inicio < 24f }

    private fun agenda(r: JSONObject, hoy: LocalDate): String {
        val evs = with(Widgets) { (r.optJSONArray("eventos") ?: return "No pude leer tu calendario.").objetos() }
        val finDelDia = hoy.plusDays(1).atStartOfDay(TiempoChile.ZONA_CHILE).toInstant().toEpochMilli()
        return evs.filter { it.optLong("fin") > System.currentTimeMillis() && it.optLong("inicio") < finDelDia }.take(3)
            .joinToString("\n") { (if (it.optBoolean("todoElDia")) "Hoy" else Widgets.hora(it.optLong("inicio"))) + "  " + it.optString("titulo") }
            .ifBlank { "No te queda nada agendado hoy." }
    }

    private fun prioridades(r: JSONObject, hoy: LocalDate): String {
        val p = r.optJSONObject("prioridades") ?: return ""
        if (p.optString("fecha") != hoy.toString()) return ""
        return with(Widgets) { p.optJSONArray("lista").objetos() }.take(3).mapIndexed { i, x -> "${i + 1}. " + x.optString("texto") }.joinToString("\n")
    }

    private companion object {
        /** La misma regla de la app para reconocer un entreno en el calendario. */
        val ENTRENO = Regex("\\bentren|\\btrot(e|ar)|\\brunning|\\bcorrer\\b|calisten|\\bgym\\b|gimnasio|\\bpesas\\b|handstand|\\bnataci|\\bciclismo", RegexOption.IGNORE_CASE)
        val FECHA: DateTimeFormatter = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", Locale.forLanguageTag("es-CL"))
    }
}

/** Lo que mide K-PLER. Al tocarlo abre Casa, que está en vivo. */
class WidgetAire : WidgetOrbita("casa") {

    override fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float) = RemoteViews(context.packageName, R.layout.widget_lienzo).apply {
        val a = with(Widgets) { r?.optJSONArray("aire").objetos() }.firstOrNull()
        val medido = a?.optLong("t") ?: 0L
        val lectura = if (r == null) Aire.Lectura("", Widgets.SIN_CONECTAR, "#94A3B8")
            else Aire.leer(if (a == null || a.isNull("co2")) null else a.optInt("co2"), System.currentTimeMillis() - medido)
        val temp = if (a == null || a.isNull("temp")) null else String.format(Locale.forLanguageTag("es-CL"), "%.1f°", a.optDouble("temp"))
        val hum = if (a == null || a.isNull("hum")) null else "${a.optInt("hum")}% hum."
        val detalle = listOfNotNull(temp, hum, if (medido > 0) Widgets.hora(medido) else null).joinToString("  ")
        val lugar = a?.optString("lugar").orEmpty().ifBlank { "Aire de la pieza" }
        setImageViewBitmap(R.id.lienzo, AirePlaneta.dibujar(context, ancho + 28f, alto, lugar, lectura, detalle))
        setContentDescription(R.id.lienzo, "$lugar: ${lectura.cifra} ${lectura.texto}")
    }
}

/** Mismos cortes que Órbita y K-PLER: 800, 1200 y 2000 ppm. */
object Aire {
    data class Lectura(val cifra: String, val texto: String, val color: String)

    fun leer(co2: Int?, edadMs: Long): Lectura = when {
        co2 == null -> Lectura("", "Sin datos del sensor", GRIS)
        edadMs > 2 * 3_600_000L -> Lectura("$co2 ppm", "Medición antigua", GRIS)
        co2 < 800 -> Lectura("$co2 ppm", "Aire bien", "#34D399")
        co2 < 1200 -> Lectura("$co2 ppm", "Abre un rato la ventana", "#FBBF24")
        co2 < 2000 -> Lectura("$co2 ppm", "Ventila", "#FB923C")
        else -> Lectura("$co2 ppm", "Ventila ahora", "#F87171")
    }

    private const val GRIS = "#94A3B8"
}

/** Lo que vence pronto y lo que te deben. */
class WidgetPlazos : WidgetOrbita("proyectos") {

    override fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float) = RemoteViews(context.packageName, R.layout.widget_hoy).apply {
        val hoy = LocalDate.now(TiempoChile.ZONA_CHILE)
        setTextViewText(R.id.fecha, "Plazos y cobros")
        val plazos = with(Widgets) { r?.optJSONArray("plazos").objetos() }
            .map { it to Plazo.dias(it.optLong("fecha"), hoy) }.filter { it.second >= 0 }.take(3)
            .joinToString("\n") { (x, d) -> Plazo.texto(d) + "  " + x.optString("texto") }
        val dias = with(Widgets) { r?.optJSONArray("plazos").objetos() }.map { Plazo.dias(it.optLong("fecha"), hoy) }.filter { it >= 0 }
        dibujar(context, ancho, 48f, dias.isNotEmpty(), "Plazos en el tiempo") { tiempo(dias) }
        setTextViewText(R.id.agenda, if (r == null) Widgets.SIN_CONECTAR else plazos.ifBlank { "No hay plazos con fecha." })
        val c = r?.optJSONObject("cobros")
        val total = c?.optLong("total") ?: 0
        val n = c?.optJSONArray("pendientes")?.length() ?: 0
        poner(R.id.prioridades, if (r == null) "" else if (n == 0) "No tienes cobros pendientes." else "Te deben $" + String.format(Locale.US, "%,d", total).replace(',', '.') + if (n == 1) ", 1 cobro" else ", $n cobros")
        poner(R.id.pie, viejo(r, con).orEmpty())
    }
}

object Plazo {
    fun dias(ms: Long, hoy: LocalDate): Long = Instant.ofEpochMilli(ms).atZone(TiempoChile.ZONA_CHILE).toLocalDate().toEpochDay() - hoy.toEpochDay()
    fun texto(dias: Long): String = when (dias) {
        0L -> "Hoy"
        1L -> "Mañana"
        else -> "En $dias días"
    }
}
