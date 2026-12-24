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

    /** Alto y ancho completos del widget que se está dibujando, en dp. */
    protected var alto: Float = 120f
    protected var anchoTotal: Float = 250f

    /** [ancho] es el espacio para dibujar, en dp. */
    protected abstract fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float): RemoteViews

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        pintar(context)
        Nube.enviarPendientes(context)
        if (this is WidgetHoy) PintarWorker.programar(context)
    }

    /** Al cambiarle el tamaño se vuelve a dibujar a su medida. */
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, opciones: Bundle) = pintar(context)

    fun pintar(context: Context) {
        val con = Conexion(context)
        val r = runCatching { JSONObject(con.resumen) }.getOrNull()
        val manager = AppWidgetManager.getInstance(context)
        val abrir = PendingIntent.getActivity(context, 10 + pagina.hashCode(), OrbitaActivity.abrir(context, pagina), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        manager.getAppWidgetIds(ComponentName(context, javaClass)).forEach { id ->
            val (w, h) = tamano(manager, id, 250, 120)
            alto = h; anchoTotal = w
            val v = vista(context, r, con, (w - 28f).coerceIn(52f, 600f))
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
    /**
     * Píxeles máximos de una imagen de widget. Android deja que las imágenes de un widget sumen hasta lo que llena
     * la pantalla 1,5 veces (AppWidgetManager.updateAppWidget). Cada widget lleva una sola imagen: se usa como tope
     * la mitad de la pantalla, y nunca más de 1,2 millones. En el S23 FE (1080 × 2340) un 4 × 2 a densidad completa
     * son ~470 mil: se dibuja nítido.
     */
    var MAX_PIXELES = 1_200_000f
        private set

    fun ajustarTope(pixelesPantalla: Long) {
        if (pixelesPantalla > 0) MAX_PIXELES = minOf(1_200_000f, pixelesPantalla * 0.5f).coerceAtLeast(150_000f)
    }

    /** Escala de dibujo: la densidad de la pantalla, bajada solo si la imagen pasaría MAX_PIXELES. */
    fun escalaSegura(ancho: Float, alto: Float, densidad: Float): Float {
        if (ancho <= 0f || alto <= 0f) return densidad
        val tope = kotlin.math.sqrt(MAX_PIXELES / (ancho * alto))
        return minOf(densidad, tope).coerceAtLeast(0.5f)
    }

    /** Opacidad del fondo de todos los widgets, 0 (transparente) a 100 (sólido). Se guarda en el teléfono y sobrevive a las actualizaciones. */
    /** Opacidad de partida del fondo de los widgets: 50 % (lo eligió Nacho). */
    const val OPACIDAD_INICIAL = 50
    fun opacidad(context: Context): Int = context.getSharedPreferences("widgets", Context.MODE_PRIVATE).getInt("opacidad", OPACIDAD_INICIAL)
    fun ponerOpacidad(context: Context, v: Int) = context.getSharedPreferences("widgets", Context.MODE_PRIVATE).edit().putInt("opacidad", v.coerceIn(0, 100)).apply()

    const val SIN_CONECTAR = "Abre la app para conectar con Órbita."
    private val HORA = DateTimeFormatter.ofPattern("HH:mm").withZone(TiempoChile.ZONA_CHILE)

    fun hora(ms: Long): String = HORA.format(Instant.ofEpochMilli(ms))
    fun pintar(context: Context) {
        listOf(WidgetHoy(), WidgetAire(), WidgetPlazos(), WidgetTeDeben()).forEach { it.pintar(context) }
        WidgetAtardecer.pintar(context)
        WidgetMarte.pintar(context)
    }
    fun JSONArray?.objetos(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).map { getJSONObject(it) }
}

/** Hoy con planeta (diseño mosaico): lo que viene en tu agenda, hasta 3 cosas. */
class WidgetHoy : WidgetOrbita("hoy") {
    override fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float) = RemoteViews(context.packageName, R.layout.widget_lienzo).apply {
        setImageViewBitmap(R.id.lienzo, Mosaico.hoy(context, anchoTotal, alto, r, con.ultimoEnvio))
        setContentDescription(R.id.lienzo, "Hoy: " + Mosaico.filasAgenda(with(Widgets) { r?.optJSONArray("eventos").objetos() }, System.currentTimeMillis())
            .joinToString(", ") { it.cuando + " " + it.que }.ifBlank { "nada agendado" })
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

/** Plazo con luna (diseño mosaico): el plazo más cercano y cuántos más hay. */
class WidgetPlazos : WidgetOrbita("proyectos") {
    override fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float) = RemoteViews(context.packageName, R.layout.widget_lienzo).apply {
        setImageViewBitmap(R.id.lienzo, Mosaico.plazo(context, anchoTotal, alto, r, con.ultimoEnvio))
        setContentDescription(R.id.lienzo, "Plazos")
    }
}

/** Te deben con Júpiter (diseño mosaico): lo que te deben, de la pestaña Cobros. Al tocarlo abre Plata. */
class WidgetTeDeben : WidgetOrbita("finanzas") {
    override fun vista(context: Context, r: JSONObject?, con: Conexion, ancho: Float) = RemoteViews(context.packageName, R.layout.widget_lienzo).apply {
        setImageViewBitmap(R.id.lienzo, Mosaico.teDeben(context, anchoTotal, alto, r, con.ultimoEnvio))
        val c = r?.optJSONObject("cobros")
        setContentDescription(R.id.lienzo, if ((c?.optLong("total") ?: 0L) > 0) "Te deben " + Mosaico.pesos(c!!.optLong("total")) else "Nadie te debe")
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
