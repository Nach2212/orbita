package cl.nacho.orbita.poc.red

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import org.json.JSONObject

/** Un lienzo a la medida del widget, con el tope de píxeles según esta pantalla. */
internal fun lienzo(context: Context, w: Float, h: Float): Lienzo {
    val dm = context.resources.displayMetrics
    Widgets.ajustarTope(dm.widthPixels.toLong() * dm.heightPixels)
    Lienzo.opacidad = Widgets.opacidad(context) / 100f
    return Lienzo(w, h, dm.density)
}

/**
 * Los widgets del diseño mosaico (24 dic): Hoy con planeta, Plazo con luna y Te deben con Júpiter.
 * Medidas en dp, como en ESPEC_WIDGETS_NUEVOS.md. Todo lo que no cabe se corta con "…".
 */
object Mosaico {
    private val ES = Locale.forLanguageTag("es-CL")
    private val DIA_CORTO: DateTimeFormatter = DateTimeFormatter.ofPattern("EEE d", ES)
    private val DIA_LARGO: DateTimeFormatter = DateTimeFormatter.ofPattern("EEEE d", ES)

    data class Fila(val cuando: String, val que: String, val esHoy: Boolean)

    /** Hasta [n] cosas que vienen: hoy con su hora, mañana como "Mañana", después "sáb 26". Lo que ya terminó no va. */
    fun filasAgenda(eventos: List<JSONObject>, ahora: Long, n: Int = 3): List<Fila> {
        val hoy = Instant.ofEpochMilli(ahora).atZone(TiempoChile.ZONA_CHILE).toLocalDate()
        return eventos.filter { it.optLong("fin") > ahora }.sortedBy { it.optLong("inicio") }.take(n).map { e ->
            val dia = Instant.ofEpochMilli(max(e.optLong("inicio"), ahora)).atZone(TiempoChile.ZONA_CHILE).toLocalDate()
            val esHoy = dia == hoy
            val cuando = when {
                esHoy && e.optBoolean("todoElDia") -> "Hoy"
                esHoy -> Widgets.hora(e.optLong("inicio")).trimStart('0').let { if (it.startsWith(":")) "0$it" else it }
                dia == hoy.plusDays(1) -> "Mañana"
                else -> DIA_CORTO.format(dia).replace(".", "")
            }
            Fila(cuando, e.optString("titulo").ifBlank { "(sin título)" }, esHoy)
        }
    }

    /** Hora del día en Chile, con decimales (9,5 = 9:30). */
    fun horaDelDia(ms: Long): Float = Instant.ofEpochMilli(ms).atZone(TiempoChile.ZONA_CHILE).let { it.hour + it.minute / 60f }

    /** Horas de inicio de los eventos de hoy con hora (sin los de todo el día). */
    fun eventosDeHoy(eventos: List<JSONObject>, ahora: Long): List<Float> {
        val hoy = Instant.ofEpochMilli(ahora).atZone(TiempoChile.ZONA_CHILE).toLocalDate()
        return eventos.filter { !it.optBoolean("todoElDia") }
            .filter { Instant.ofEpochMilli(it.optLong("inicio")).atZone(TiempoChile.ZONA_CHILE).toLocalDate() == hoy }
            .map { horaDelDia(it.optLong("inicio")) }.take(8)
    }

    /** Ángulo en la órbita del día: las 6:00 abajo al frente y una vuelta hasta las 24:00. */
    fun angulo(hora: Float): Float = 90f + (hora.coerceIn(6f, 24f) - 6f) / 18f * 360f
    private fun enFrente(a: Float): Boolean { val x = ((a % 360f) + 360f) % 360f; return x > 0f && x < 180f }
    private fun marcaAhora(l: Lienzo, cx: Float, cy: Float, rx: Float, ry: Float, inc: Float, a: Float) {
        val (x, y) = l.enOrbita(cx, cy, rx, ry, inc, a)
        l.brillo(x, y, 9f, Color.argb(0x99, 0x22, 0xD3, 0xEE))
        l.punto(x, y, 4.2f, Tinta.CIAN)
    }

    fun haceCuanto(ultimo: Long, ahora: Long): String? {
        if (ultimo <= 0) return null
        val min = (ahora - ultimo) / 60_000
        return when {
            min < 90 -> null
            min < 60 * 24 -> "hace ${min / 60} h"
            else -> "hace ${min / (60 * 24)} d"
        }
    }

    // ---------- 1. Hoy con planeta (4 × 2) ----------
    fun hoy(context: Context, w: Float, h: Float, r: JSONObject?, ultimoEnvio: Long, ahora: Long = System.currentTimeMillis()): Bitmap {
        val l = lienzo(context, w, h)
        l.fondo(Tinta.NOCHE_ARRIBA, Tinta.NOCHE_ABAJO)
        val rp = min(h * 0.2f, 30f)
        val cx = 16f + rp * 1.55f; val cy = h / 2f
        val rx = rp * 1.75f; val ry = rp * 0.5f; val inc = -18f
        val evs = with(Widgets) { r?.optJSONArray("eventos").objetos() }
        // la órbita es el día, de 6 a 24 h: el punto cian es ahora, los blancos lo que viene hoy y los grises lo que ya pasó
        val ahoraH = horaDelDia(ahora)
        val puntos = eventosDeHoy(evs, ahora).map { it to (it < ahoraH) }
        val orbitaColor = Color.argb(0x5A, 0x22, 0xD3, 0xEE)
        fun dibujarPuntos(frente: Boolean) = puntos.forEach { (hh, paso) ->
            val a = angulo(hh); if (enFrente(a) != frente) return@forEach
            val (x, y) = l.enOrbita(cx, cy, rx, ry, inc, a)
            l.punto(x, y, 3.2f, if (paso) Color.parseColor("#5F6B87") else Tinta.BLANCO)
        }
        l.orbita(cx, cy, rx, ry, inc, orbitaColor, atras = true)
        dibujarPuntos(false)
        val aAhora = angulo(ahoraH)
        if (!enFrente(aAhora)) marcaAhora(l, cx, cy, rx, ry, inc, aAhora)
        l.planeta(cx, cy, rp, Color.parseColor("#9DD5FF"), Color.parseColor("#2F6FD6"), Color.parseColor("#0B1F55"), halo = Color.argb(0x40, 0x22, 0xD3, 0xEE))
        l.orbita(cx, cy, rx, ry, inc, orbitaColor, atras = false)
        dibujarPuntos(true)
        if (enFrente(aAhora)) marcaAhora(l, cx, cy, rx, ry, inc, aAhora)

        val x0 = cx + rp * 2.25f; val fin = w - 16f
        val filas = if (r == null) emptyList() else filasAgenda(evs, ahora, n = max(1, min(3, floor((h - 44f) / 36f).toInt())))
        val nota = when {
            r == null -> Widgets.SIN_CONECTAR
            r.optJSONArray("eventos") == null -> "No pude leer tu calendario"
            filas.isEmpty() -> "Nada agendado"
            else -> null
        }
        val lineas = if (nota != null) 1 else filas.size
        val yTitulo = h / 2f - 18f * lineas + 4f
        // título: "Hoy" + "jueves 24"
        l.texto("Hoy", x0, yTitulo, 18f, Tinta.BLANCO, peso = Typeface.BOLD)
        val xFecha = x0 + l.medir("Hoy", 18f, Typeface.BOLD) + 8f
        l.textoCorto(DIA_LARGO.format(LocalDate.now(TiempoChile.ZONA_CHILE)), xFecha, yTitulo, 15f, Tinta.TENUE, fin - xFecha)
        if (nota != null) {
            l.textoCorto(nota, x0, yTitulo + 36f, 15f, Tinta.TENUE, fin - x0)
        } else {
            val col = max(48f, filas.maxOf { l.medir(it.cuando, 15f, medio = true) }) + 14f
            filas.forEachIndexed { i, f ->
                val y = yTitulo + 36f * (i + 1)
                l.textoCorto(f.cuando, x0, y, 15f, if (i == 0 && f.esHoy) Tinta.CIAN else Tinta.TENUE, col - 6f, medio = true)
                l.textoCorto(f.que, x0 + col, y, 15f, Tinta.BLANCO, fin - x0 - col)
            }
        }
        haceCuanto(ultimoEnvio, ahora)?.let { l.texto(it, w - 16f, h - 10f, 11f, Tinta.TENUE, Paint.Align.RIGHT) }
        return l.imagen
    }

    // ---------- 3. Plazo con luna (2 × 2) ----------
    /** Iluminada: más cerca, más oscura (como Plazos Luna del PC). */
    fun fase(dias: Long): Float = (dias / 16f).coerceIn(0.05f, 1f)
    /** Parte del anillo de Plazos: 30 días o más = lleno. */
    fun queda(dias: Long): Float = (dias / 30f).coerceIn(0f, 1f)
    fun textoDias(dias: Long): String = when (dias) { 0L -> "hoy"; 1L -> "1 día"; else -> "$dias días" }

    fun plazo(context: Context, w: Float, h: Float, r: JSONObject?, ultimoEnvio: Long, ahora: Long = System.currentTimeMillis()): Bitmap {
        val l = lienzo(context, w, h)
        l.fondo(Tinta.NOCHE_ARRIBA, Tinta.NOCHE_ABAJO)
        val k = (h / 189f).coerceIn(0.6f, 1.3f)
        l.texto("Plazos", 16f, 28f * min(1f, k), 13f, Tinta.TENUE)
        val hoy = Instant.ofEpochMilli(ahora).atZone(TiempoChile.ZONA_CHILE).toLocalDate()
        val plazos = with(Widgets) { r?.optJSONArray("plazos").objetos() }.map { it to Plazo.dias(it.optLong("fecha"), hoy) }.filter { it.second >= 0 }.sortedBy { it.second }
        val rl = 30f * min(1f, k)
        val cx = w / 2f; val cy = 72f * k
        val primero = plazos.firstOrNull()
        // anillo: lo que queda hasta el plazo, lleno con 30 días o más; rojo con 3 días o menos
        if (primero != null) l.anillo(cx, cy, rl + 9f, queda(primero.second), if (primero.second <= 3) Tinta.ROJO else Tinta.LUNA)
        l.luna(cx, cy, rl, primero?.let { fase(it.second) } ?: 1f, true, Tinta.LUNA, Tinta.SOMBRA_LUNA)
        var y = cy + rl + 22f * k
        val ancho = w - 32f
        when {
            r == null -> l.textoCorto("Conecta Órbita", cx, y, 15f, Tinta.TENUE, ancho, Paint.Align.CENTER)
            primero == null -> l.textoCorto("Sin plazos", cx, y, 20f, Tinta.BLANCO, ancho, Paint.Align.CENTER, Typeface.BOLD)
            else -> {
                val (x, d) = primero
                l.textoCorto(textoDias(d), cx, y, 24f, if (d <= 3) Tinta.ROJO else Tinta.BLANCO, ancho, Paint.Align.CENTER, Typeface.BOLD)
                y += 23f * k
                l.textoCorto(x.optString("texto").ifBlank { x.optString("detalle") }, cx, y, 13f, Tinta.BLANCO, ancho, Paint.Align.CENTER)
                val mas = plazos.size - 1
                y += 21f * k
                if (mas > 0 && y < h - 4f) l.textoCorto(if (mas == 1) "y 1 plazo más" else "y $mas plazos más", cx, y, 12f, Tinta.TENUE, ancho, Paint.Align.CENTER)
            }
        }
        haceCuanto(ultimoEnvio, ahora)?.let { l.texto(it, w - 14f, 28f * min(1f, k), 11f, Tinta.TENUE, Paint.Align.RIGHT) }
        return l.imagen
    }

    // ---------- 4. Te deben con Júpiter (2 × 1) ----------
    /** Ángulos de las lunas de Te deben: una por cobro, hasta 5, repartidas en la órbita. */
    fun lunasCobros(n: Int): List<Float> { val m = n.coerceIn(0, 5); return (0 until m).map { 25f + it * 360f / m } }

    fun pesos(n: Long): String = "$" + String.format(Locale.US, "%,d", n).replace(',', '.')

    fun teDeben(context: Context, w: Float, h: Float, r: JSONObject?, ultimoEnvio: Long, ahora: Long = System.currentTimeMillis()): Bitmap {
        val l = lienzo(context, w, h)
        l.fondo(Tinta.NOCHE_ARRIBA, Tinta.NOCHE_ABAJO)
        val c = r?.optJSONObject("cobros")
        val total = c?.optLong("total") ?: 0L
        val n = c?.optJSONArray("pendientes")?.length() ?: 0
        val hay = n > 0 && total > 0
        val rp = min(17f, h * 0.24f)
        val cx = 16f + rp * 1.6f; val cy = h / 2f
        val anillo = Color.argb(0xA0, 0xE8, 0xEC, 0xF5)
        val rx = rp * 1.95f; val ry = rp * 0.55f; val inc = -10f
        // una luna por cobro pendiente (hasta 5): cuando te pagan, esa luna se va
        val angs = lunasCobros(n)
        fun lunas(frente: Boolean) = angs.forEach { a ->
            val x0a = ((a % 360f) + 360f) % 360f
            if ((x0a > 0f && x0a < 180f) != frente) return@forEach
            val (x, y) = l.enOrbita(cx, cy, rx, ry, inc, a)
            l.punto(x, y, 3.4f, Color.parseColor("#FFF1D6"))
        }
        l.orbita(cx, cy, rx, ry, inc, anillo, atras = true)
        lunas(false)
        if (hay) l.planeta(cx, cy, rp, Color.parseColor("#FFE3B5"), Color.parseColor("#E0A060"), Color.parseColor("#6B3A12"), halo = Color.argb(0x30, 0xFB, 0xBF, 0x24))
        else l.planeta(cx, cy, rp, Color.parseColor("#9AA6BF"), Color.parseColor("#5B6479"), Color.parseColor("#2A344D"))
        l.orbita(cx, cy, rx, ry, inc, anillo, atras = false)
        lunas(true)
        val x0 = cx + rp * 2.2f; val ancho = w - 12f - x0
        when {
            r == null -> l.textoCorto("Conecta Órbita", x0, cy + 5f, 13f, Tinta.TENUE, ancho)
            !hay -> {
                l.textoCorto("Te deben", x0, cy - 6f, 11f, Tinta.TENUE, ancho)
                l.textoCorto("Nadie te debe", x0, cy + 12f, 14f, Tinta.SUAVE, ancho)
            }
            else -> {
                l.textoCorto("Te deben", x0, cy - 14f, 11f, Tinta.TENUE, ancho)
                // el monto se achica para caber entero (un monto cortado con "…" no sirve), hasta 12sp
                val monto = pesos(total)
                val tam = min(19f, 19f * ancho / max(1f, l.medir(monto, 19f, Typeface.BOLD))).coerceAtLeast(12f)
                l.textoCorto(monto, x0, cy + 8f, tam, Tinta.AMBAR, ancho, peso = Typeface.BOLD)
                l.textoCorto(if (n == 1) "1 cobro" else "$n cobros", x0, cy + 24f, 11f, Tinta.SUAVE, ancho)
            }
        }
        haceCuanto(ultimoEnvio, ahora)?.let { l.texto(it, w - 10f, h - 6f, 9f, Tinta.TENUE, Paint.Align.RIGHT) }
        return l.imagen
    }
}
