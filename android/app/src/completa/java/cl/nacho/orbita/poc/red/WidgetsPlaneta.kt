package cl.nacho.orbita.poc.red

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Bundle
import android.widget.RemoteViews
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import cl.nacho.orbita.poc.R
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Instant
import java.time.LocalDate
import java.util.concurrent.TimeUnit
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import org.json.JSONObject

/** Tamaño del widget en dp (en vertical: ancho mínimo y alto máximo). */
internal fun tamano(manager: AppWidgetManager, id: Int, anchoBase: Int, altoBase: Int): Pair<Float, Float> {
    val o = manager.getAppWidgetOptions(id)
    val w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, anchoBase).takeIf { it > 0 } ?: anchoBase
    val h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, altoBase).takeIf { it > 0 } ?: altoBase
    return w.toFloat().coerceIn(80f, 600f) to h.toFloat().coerceIn(40f, 600f)
}

/** Vuelve a dibujar los widgets que dependen de la hora (el sol se mueve aunque no haya internet). */
class PintarWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        WidgetAtardecer.pintar(applicationContext)
        WidgetMarte.pintar(applicationContext)
        // Hoy también, para que el punto de la hora avance en su órbita (cada 15 min o cuando Android lo deje)
        WidgetHoy().pintar(applicationContext)
        return Result.success()
    }

    companion object {
        fun programar(context: Context) = WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "orbita_pintar", ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<PintarWorker>(15, TimeUnit.MINUTES).build())
    }
}

// ============================================================
// Atardecer: el arco del sol, la hora de ahora y cuándo se pone (o sale)
// ============================================================
class WidgetAtardecer : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) { pintar(context); PintarWorker.programar(context) }
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, opciones: Bundle) = pintar(context)

    data class Ciudad(val nombre: String, val lat: Double, val lon: Double)

    companion object {
        val CIUDADES = listOf(Ciudad("Lebu", -37.6083, -73.6536), Ciudad("Concepción", -36.8270, -73.0503))
        private const val PREFS = "widget_atardecer"

        fun ciudad(context: Context) = CIUDADES[context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt("ciudad", 0) % CIUDADES.size]
        fun cambiarCiudad(context: Context) {
            val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            p.edit().putInt("ciudad", (p.getInt("ciudad", 0) + 1) % CIUDADES.size).apply()
        }

        fun pintar(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WidgetAtardecer::class.java))
            if (ids.isEmpty()) return
            val c = ciudad(context)
            val tocar = PendingIntent.getBroadcast(context, 77, Intent(context, ToqueWidget::class.java).setAction("orbita.atardecer.ciudad"),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            ids.forEach { id ->
                val (w, h) = tamano(manager, id, 250, 120)
                val v = RemoteViews(context.packageName, R.layout.widget_atardecer)
                v.setImageViewBitmap(R.id.lienzo, dibujar(context, w, h, c, System.currentTimeMillis()))
                v.setTextViewTextSize(R.id.reloj, android.util.TypedValue.COMPLEX_UNIT_SP, min(48f, max(28f, h * 0.24f)))
                v.setOnClickPendingIntent(android.R.id.background, tocar)
                v.setContentDescription(R.id.lienzo, "Atardecer en ${c.nombre}. Toca para cambiar de ciudad.")
                manager.updateAppWidget(id, v)
            }
        }

        fun dibujar(context: Context, w: Float, h: Float, c: Ciudad, ahora: Long): android.graphics.Bitmap {
            val l = lienzo(context, w, h)
            l.fondo(Tinta.CIELO_ARRIBA, Tinta.CIELO_ABAJO)
            val hoy = LocalDate.now(TiempoChile.ZONA_CHILE).toEpochDay()
            val s = Sol.tramo(ahora, hoy, c.lat, c.lon)
            val k = ((ahora - s.desde).toFloat() / (s.hasta - s.desde)).coerceIn(0f, 1f)
            val pie = 26f
            val base = h - pie
            val rx = w / 2f - 22f
            val ry = base - 16f
            val cx = w / 2f
            val caja = RectF(cx - rx, base - ry, cx + rx, base + ry)
            l.c.drawLine(10f, base, w - 10f, base, l.trazo(Color.argb(0x59, 255, 255, 255), 1f))
            l.arcoPunteado(caja, 180f + 180f * k, 180f * (1 - k), Color.argb(0x80, 255, 255, 255), 1.5f)
            if (k > 0.004f) l.c.drawArc(caja, 180f, 180f * k, false, l.trazo(if (s.deDia) Tinta.ESTELA else Color.parseColor("#B9C4DC"), 2.5f))
            val x = cx - rx * cos(PI * k).toFloat()
            val y = base - ry * sin(PI * k).toFloat()
            val r = 7f
            val tinte = if (s.deDia) Tinta.SOL else Tinta.LUNA
            l.brillo(x, y, r * 2.4f, Color.argb(0x8C, Color.red(tinte), Color.green(tinte), Color.blue(tinte)))
            if (s.deDia) l.c.drawCircle(x, y, r, l.relleno(Tinta.SOL))
            else { val (lit, crece) = Sol.luna(ahora); l.luna(x, y, r, lit, crece, Tinta.LUNA, Color.parseColor("#5B6479")) }
            // bajo la hora: cuánto falta
            val falta = s.hasta - ahora
            val verbo = if (s.deDia) "atardece en" else "amanece en"
            l.texto("$verbo ${cuanto(falta)}", cx, h * 0.62f + 14f, 14f, Tinta.SUAVE, Paint.Align.CENTER)
            // pie: salida o puesta en los extremos y la ciudad al medio
            l.texto(Widgets.hora(s.desde), 14f, h - 9f, 13f, Tinta.SUAVE)
            l.texto(Widgets.hora(s.hasta), w - 14f, h - 9f, 13f, Tinta.SUAVE, Paint.Align.RIGHT)
            l.texto("${c.nombre}  ⇅", cx, h - 9f, 13f, Tinta.BLANCO, Paint.Align.CENTER, Typeface.BOLD)
            return l.imagen
        }

        fun cuanto(ms: Long): String {
            val n = max(5L, ((ms / 300_000.0).roundToInt() * 5).toLong())
            val h = n / 60; val m = n % 60
            return listOfNotNull(if (h > 0) "$h h" else null, if (m > 0 || h == 0L) "$m min" else null).joinToString(" ")
        }
    }
}

// ============================================================
// Marte: la semana de entreno, lunes a domingo, siete lunas. Un toque marca o desmarca un día.
// Los días con entreno que ya llegó del reloj quedan marcados solos.
// ============================================================
class WidgetMarte : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) { pintar(context); PintarWorker.programar(context) }
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, opciones: Bundle) = pintar(context)

    /** Meta de entrenos por semana y carrera (vacía si no hay). */
    data class Metas(val semana: Int, val carrera: String)

    companion object {
        /** Si el cerebro todavía no manda la meta (Z_Metas.gs sin publicar o sin red la primera vez). */
        const val META_POR_DEFECTO = 6

        /**
         * Meta semanal y carrera, desde las planillas: el cerebro las saca de la pestaña Rutina (filas activas) o de Reglas
         * (deporte · entrenos_semana, deporte · carrera) y las manda en deporte.metas. Se usa el último resumen guardado,
         * así sirve sin red. Sin dato: 6 entrenos y sin carrera.
         */

        fun metas(resumen: String): Metas {
            val m = runCatching { JSONObject(resumen).optJSONObject("deporte")?.optJSONObject("metas") }.getOrNull()
            val n = m?.optInt("entrenos_semana", 0) ?: 0
            return Metas(if (n in 1..14) n else META_POR_DEFECTO, m?.optString("carrera").orEmpty().trim())
        }

        fun metas(context: Context) = metas(Conexion(context).resumen)

        /** "entrenos esta semana", o "semana completa" si ya llegaste a la meta. */
        fun bajada(n: Int, meta: Int) = if (n >= meta) "semana completa" else "entrenos esta semana"
        private const val PREFS = "widget_marte"
        private val LETRAS = listOf("L", "M", "M", "J", "V", "S", "D")
        private val CELDAS = listOf(R.id.dia0, R.id.dia1, R.id.dia2, R.id.dia3, R.id.dia4, R.id.dia5, R.id.dia6)
        private val CUENTA = setOf("trote", "cerro", "fuerza", "cardio", "movilidad", "otro")

        private fun lunes(): LocalDate = LocalDate.now(TiempoChile.ZONA_CHILE).let { it.minusDays((it.dayOfWeek.value - 1).toLong()) }

        fun aMano(context: Context): Set<Long> =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getStringSet("dias", emptySet())!!.mapNotNull { it.toLongOrNull() }.toSet()

        fun delReloj(context: Context): Set<Long> {
            val r = runCatching { JSONObject(Conexion(context).resumen) }.getOrNull() ?: return emptySet()
            val dias = r.optJSONObject("deporte")?.optJSONArray("dias") ?: return emptySet()
            return (0 until dias.length()).map { dias.getJSONObject(it) }.filter { it.optString("grupo") in CUENTA }
                .map { Instant.ofEpochMilli(it.optLong("fecha")).atZone(TiempoChile.ZONA_CHILE).toLocalDate().toEpochDay() }.toSet()
        }

        fun alternar(context: Context, dia: Long) {
            if (dia > LocalDate.now(TiempoChile.ZONA_CHILE).toEpochDay()) return   // el futuro no se marca
            val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val ya = aMano(context)
            val nuevo = (if (dia in ya) ya - dia else ya + dia).filter { it > dia - 400 }.map { it.toString() }.toSet()
            p.edit().putStringSet("dias", nuevo).apply()
        }

        fun pintar(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WidgetMarte::class.java))
            if (ids.isEmpty()) return
            val lun = lunes().toEpochDay()
            val hoy = LocalDate.now(TiempoChile.ZONA_CHILE).toEpochDay()
            val marcados = aMano(context) + delReloj(context)
            val semana = (0 until 7).map { lun + it }
            ids.forEach { id ->
                val (w, h) = tamano(manager, id, 250, 180)
                val v = RemoteViews(context.packageName, R.layout.widget_marte)
                v.setImageViewBitmap(R.id.lienzo, dibujar(context, w, h, semana, marcados, hoy))
                val n = semana.count { it in marcados }
                v.setContentDescription(R.id.lienzo, "$n de ${metas(context).semana} entrenos esta semana")
                semana.forEachIndexed { i, dia ->
                    val celda = CELDAS[i]
                    val pi = PendingIntent.getBroadcast(context, 200 + i, Intent(context, ToqueWidget::class.java).setAction("orbita.marte.$dia").putExtra("dia", dia),
                        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                    v.setOnClickPendingIntent(celda, pi)
                }
                v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(context, 299, OrbitaActivity.abrir(context, "ejercicio"),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                manager.updateAppWidget(id, v)
            }
        }

        fun dibujar(context: Context, w: Float, h: Float, semana: List<Long>, marcados: Set<Long>, hoy: Long): android.graphics.Bitmap {
            val l = lienzo(context, w, h)
            l.fondo(Tinta.NOCHE_ARRIBA, Tinta.NOCHE_ABAJO)
            val n = semana.count { it in marcados }
            val mt = metas(context)
            if (w < 200f) return chico(l, w, h, semana, marcados, hoy, n, mt.semana, mt.carrera)
            // arriba a la izquierda: la cuenta de la semana, "0 de 6" / "entrenos esta semana", y la carrera si hay una
            l.texto("$n de ${mt.semana}", 16f, 34f, 26f, Tinta.BLANCO, peso = Typeface.BOLD)
            l.texto(bajada(n, mt.semana), 16f, 52f, 13f, Tinta.TENUE)
            if (mt.carrera.isNotEmpty()) {
                // "rumbo a Ironman sprint" puede no caber al lado de Marte: en ese caso va en dos líneas
                val tope = w * 0.33f + 10f
                val frase = "rumbo a ${mt.carrera}"
                if (l.medir(frase, 12f) <= tope) l.textoCorto(frase, 16f, 68f, 12f, Tinta.TENUE, tope)
                else { l.texto("rumbo a", 16f, 68f, 12f, Tinta.TENUE); l.textoCorto(mt.carrera, 16f, 83f, 12f, Tinta.TENUE, tope) }
            }
            // Marte con siete lunas en órbita, una por día
            val fila = 48f
            val zona = h - fila
            val cx = w * 0.66f; val cy = zona * 0.52f
            val r = min(zona * 0.26f, w * 0.15f)
            val rx = min(w * 0.33f - 6f, r * 1.7f); val ry = r * 0.5f; val inc = -14f
            l.orbita(cx, cy, rx, ry, inc, Color.parseColor("#5F6B87"), atras = true)
            val lunas = semana.mapIndexed { i, d -> Triple(168f - i * 26f, d in marcados, d == hoy) }
            fun dibujarLunas(frente: Boolean) = lunas.forEach { (ang, ok, esHoy) ->
                val a = ang * PI.toFloat() / 180f
                if ((sin(a) > 0) != frente) return@forEach
                val (x, y) = l.enOrbita(cx, cy, rx, ry, inc, ang)
                val rr = max(3f, r * (if (ok) 0.13f else 0.09f))
                if (ok) l.c.drawCircle(x, y, rr * 1.9f, l.relleno(Color.argb(0x47, 0xFF, 0xF1, 0xE6)))
                l.c.drawCircle(x, y, rr, l.relleno(if (ok) Color.parseColor("#FFF1E6") else if (esHoy) Color.parseColor("#FFC9A8") else Color.parseColor("#46506B")))
            }
            dibujarLunas(false)
            marteLleno(l, cx, cy, r, n, mt.semana)
            l.orbita(cx, cy, rx, ry, inc, Color.parseColor("#5F6B87"), atras = false)
            dibujarLunas(true)
            // abajo: los siete días, tocables
            val cw = (w - 24f) / 7f
            semana.forEachIndexed { i, d ->
                val x = 12f + cw * (i + 0.5f); val y = h - 28f
                val ok = d in marcados
                when {
                    ok -> l.c.drawCircle(x, y, 11f, l.relleno(Tinta.MARTE))
                    d == hoy -> l.c.drawCircle(x, y, 10f, l.trazo(Tinta.MARTE, 2.5f))
                    d < hoy -> l.c.drawCircle(x, y, 10f, l.trazo(Color.parseColor("#7F8BA6"), 1.5f))
                    else -> l.c.drawCircle(x, y, 11f, l.relleno(Color.parseColor("#2A344D")))
                }
                l.texto(LETRAS[i], x, y + 4.5f, 12f, if (ok) Color.parseColor("#2A0E05") else Tinta.SUAVE, Paint.Align.CENTER, Typeface.BOLD)
            }
            return l.imagen
        }

        /** Parte de Marte iluminada: un tramo por entreno hasta la meta. */
        fun parteLlena(n: Int, meta: Int): Float = if (meta <= 0) 0f else (n.toFloat() / meta).coerceIn(0f, 1f)

        /** Marte se ilumina de abajo hacia arriba con cada entreno de la semana y brilla con la meta cumplida. */
        private fun marteLleno(l: Lienzo, cx: Float, cy: Float, r: Float, n: Int, meta: Int) =
            l.planetaLleno(cx, cy, r, Color.parseColor("#FFB48A"), Color.parseColor("#DE6233"), Color.parseColor("#5E1F0C"),
                parteLlena(n, meta), meta, Color.argb(0x66, 0xFF, 0x8A, 0x4C))

        /** Marte en 2 × 2 (diseño mosaico): título, planeta al centro, la cuenta y los siete días abajo (los mismos lugares tocables). */
        private fun chico(l: Lienzo, w: Float, h: Float, semana: List<Long>, marcados: Set<Long>, hoy: Long, n: Int, meta: Int, carrera: String): android.graphics.Bitmap {
            val k = (h / 189f).coerceIn(0.6f, 1.3f)
            // título: la carrera si hay ("Rumbo a Ironman sprint"; si no cabe, solo el nombre) o "Entreno"
            val titulo = when { carrera.isEmpty() -> "Entreno"; l.medir("Rumbo a $carrera", 12f) <= w - 32f -> "Rumbo a $carrera"; else -> carrera }
            l.textoCorto(titulo, 16f, 28f * min(1f, k), 12f, Tinta.TENUE, w - 32f)
            val r = 24f * min(1f, k)
            val cx = w / 2f; val cy = 64f * k
            val rx = r * 1.85f; val ry = r * 0.5f; val inc = -14f
            l.orbita(cx, cy, rx, ry, inc, Color.parseColor("#5F6B87"), atras = true)
            marteLleno(l, cx, cy, r, n, meta)
            l.orbita(cx, cy, rx, ry, inc, Color.parseColor("#5F6B87"), atras = false)
            l.textoCorto("$n de $meta", cx, cy + r + 30f * k, 20f, Tinta.BLANCO, w - 24f, Paint.Align.CENTER, Typeface.BOLD)
            l.textoCorto(bajada(n, meta), cx, cy + r + 47f * k, 11f, Tinta.TENUE, w - 24f, Paint.Align.CENTER)
            val cw = (w - 24f) / 7f
            val rr = min(8f, cw / 2f - 1.5f)
            semana.forEachIndexed { i, d ->
                val x = 12f + cw * (i + 0.5f); val y = h - 24f
                val ok = d in marcados
                when {
                    ok -> l.c.drawCircle(x, y, rr, l.relleno(Tinta.MARTE))
                    d == hoy -> l.c.drawCircle(x, y, rr - 1f, l.trazo(Tinta.MARTE, 2f))
                    d < hoy -> l.c.drawCircle(x, y, rr - 0.5f, l.trazo(Color.parseColor("#7F8BA6"), 1.2f))
                    else -> l.c.drawCircle(x, y, rr, l.relleno(Color.parseColor("#2A344D")))
                }
                l.texto(LETRAS[i], x, y + 3.2f, 9f, if (ok) Color.parseColor("#2A0E05") else Tinta.SUAVE, Paint.Align.CENTER, Typeface.BOLD)
            }
            return l.imagen
        }
    }
}

/** Toques de los widgets que no abren la app: cambiar de ciudad y marcar un día. */
class ToqueWidget : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val a = intent.action.orEmpty()
        when {
            a == "orbita.atardecer.ciudad" -> { WidgetAtardecer.cambiarCiudad(context); WidgetAtardecer.pintar(context) }
            a.startsWith("orbita.marte.") -> { WidgetMarte.alternar(context, intent.getLongExtra("dia", -1)); WidgetMarte.pintar(context) }
        }
    }
}

/** Aire de la pieza: un planeta que cambia de color con el CO₂. */
object AirePlaneta {
    fun dibujar(context: Context, w: Float, h: Float, lugar: String, lectura: Aire.Lectura, detalle: String): android.graphics.Bitmap {
        val l = lienzo(context, w, h)
        l.fondo(Tinta.NOCHE_ARRIBA, Tinta.NOCHE_ABAJO)
        val color = Color.parseColor(lectura.color)
        val ancho = w >= 200f
        val r = min(h * 0.28f, if (ancho) w * 0.17f else w * 0.2f)
        val cx = if (ancho) 16f + r * 1.3f else w / 2f
        val cy = if (ancho) h / 2f else 16f + r * 1.25f
        l.planeta(cx, cy, r, Tinta.mezclar(color, Color.WHITE, 0.45f), color, Tinta.mezclar(color, Color.BLACK, 0.65f), halo = Color.argb(0x55, Color.red(color), Color.green(color), Color.blue(color)))
        val tx = if (ancho) cx + r * 1.5f else w / 2f
        val al = if (ancho) Paint.Align.LEFT else Paint.Align.CENTER
        var y = if (ancho) h / 2f - 22f else cy + r * 1.35f + 4f
        l.texto(lugar, tx, y, 12f, Tinta.TENUE, al); y += 26f
        l.texto(lectura.cifra.ifBlank { "Sin datos" }, tx, y, if (lectura.cifra.isBlank()) 18f else 24f, color, al, Typeface.BOLD); y += 18f
        l.texto(lectura.texto, tx, y, 13f, Tinta.BLANCO, al); y += 16f
        if (detalle.isNotBlank() && y < h - 4f) l.texto(detalle, tx, y, 12f, Tinta.TENUE, al)
        return l.imagen
    }
}
