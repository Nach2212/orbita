package cl.nacho.orbita.poc.red

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import kotlin.math.PI
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.tan

/**
 * Los widgets con personalidad (los mismos que tenías en la app de Claude): Atardecer, Aire y Marte.
 * Se dibujan enteros en una imagen; el tamaño va en dp y se escala a la pantalla.
 */
class Lienzo(val ancho: Float, val alto: Float, densidad: Float) {
    companion object {
        /** Opacidad del fondo de los widgets (Ajustes), de 0 a 1. El planeta y el texto no cambian. */
        var opacidad = 1f
    }
    /** Con poco fondo, el texto lleva una sombra suave para leerse sobre el fondo de pantalla. */
    private val sombra get() = opacidad < 0.55f

    private val escala = Widgets.escalaSegura(ancho, alto, densidad)
    val imagen: Bitmap = Bitmap.createBitmap((ancho * escala).toInt().coerceIn(1, 1400), (alto * escala).toInt().coerceIn(1, 1400), Bitmap.Config.ARGB_8888)
    val c = Canvas(imagen).apply { scale(imagen.width / ancho, imagen.height / alto) }
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)

    fun relleno(color: Int) = p.apply { reset(); isAntiAlias = true; style = Paint.Style.FILL; this.color = color }
    fun trazo(color: Int, grosor: Float) = p.apply { reset(); isAntiAlias = true; style = Paint.Style.STROKE; this.color = color; strokeWidth = grosor; strokeCap = Paint.Cap.ROUND }

    fun fondo(arriba: Int, abajo: Int, radio: Float = 22f) {
        if (opacidad <= 0.01f) return
        val pa = relleno(Color.BLACK).apply { shader = LinearGradient(0f, 0f, 0f, alto, arriba, abajo, Shader.TileMode.CLAMP); alpha = (opacidad * 255).toInt().coerceIn(0, 255) }
        c.drawRoundRect(RectF(0f, 0f, ancho, alto), radio, radio, pa)
    }

    /** Texto en una línea que no pasa de [maxAncho] dp: lo que no cabe se corta con "…". */
    fun textoCorto(t: String, x: Float, y: Float, tam: Float, color: Int, maxAncho: Float, alinear: Paint.Align = Paint.Align.LEFT, peso: Int = Typeface.NORMAL, medio: Boolean = false) {
        val pa = android.text.TextPaint(relleno(color)).apply {
            textSize = tam; textAlign = alinear
            typeface = if (medio) Typeface.create("sans-serif-medium", Typeface.NORMAL) else Typeface.create(Typeface.DEFAULT, peso)
            if (sombra) setShadowLayer(3f, 0f, 1f, Color.argb(0xB0, 0, 0, 0))
        }
        val corto = android.text.TextUtils.ellipsize(t, pa, max(1f, maxAncho), android.text.TextUtils.TruncateAt.END).toString()
        c.drawText(corto, x, y, pa)
    }

    /** Ancho en dp de un texto. */
    fun medir(t: String, tam: Float, peso: Int = Typeface.NORMAL, medio: Boolean = false): Float = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = tam
        typeface = if (medio) Typeface.create("sans-serif-medium", Typeface.NORMAL) else Typeface.create(Typeface.DEFAULT, peso)
    }.measureText(t)

    fun texto(t: String, x: Float, y: Float, tam: Float, color: Int, alinear: Paint.Align = Paint.Align.LEFT, peso: Int = Typeface.NORMAL) {
        val pa = relleno(color).apply {
            textSize = tam; textAlign = alinear; typeface = Typeface.create(Typeface.DEFAULT, peso); isFakeBoldText = false
            if (sombra) setShadowLayer(3f, 0f, 1f, Color.argb(0xB0, 0, 0, 0))
        }
        c.drawText(t, x, y, pa)
    }

    fun brillo(x: Float, y: Float, radio: Float, color: Int) {
        c.drawCircle(x, y, radio, relleno(color).apply { shader = RadialGradient(x, y, radio, intArrayOf(color, Color.TRANSPARENT), null, Shader.TileMode.CLAMP) })
    }

    /** Un planeta con brillo arriba a la izquierda. tono: luz, base, sombra. */
    fun planeta(cx: Float, cy: Float, r: Float, luz: Int, base: Int, sombra: Int, halo: Int? = null) {
        if (halo != null) c.drawCircle(cx, cy, r * 1.45f, relleno(halo).apply {
            shader = RadialGradient(cx, cy, r * 1.45f, intArrayOf(halo, Color.TRANSPARENT), floatArrayOf(0.55f, 1f), Shader.TileMode.CLAMP)
        })
        c.drawCircle(cx, cy, r, relleno(base).apply {
            shader = RadialGradient(cx - r * 0.35f, cy - r * 0.45f, r * 1.75f, intArrayOf(luz, base, sombra), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        })
    }

    /**
     * Un planeta que se llena de abajo hacia arriba: [parte] de 0 a 1. Lo que falta queda apagado y unas rayas finas
     * marcan cada paso ([pasos]). Lleno, brilla con [halo].
     */
    fun planetaLleno(cx: Float, cy: Float, r: Float, luz: Int, base: Int, sombra: Int, parte: Float, pasos: Int, halo: Int) {
        val gris = Color.parseColor("#2A344D")
        planeta(cx, cy, r, Tinta.mezclar(luz, gris, 0.75f), Tinta.mezclar(base, gris, 0.75f), Tinta.mezclar(sombra, gris, 0.6f))
        val k = parte.coerceIn(0f, 1f)
        if (k > 0f) {
            c.save(); c.clipRect(0f, cy + r - 2f * r * k, ancho, alto)
            planeta(cx, cy, r, luz, base, sombra, halo = if (k >= 1f) halo else null)
            c.restore()
        }
        if (pasos in 2..14) for (i in 1 until pasos) {
            val y = cy + r - 2f * r * i / pasos
            val m = kotlin.math.sqrt(max(0f, r * r - (y - cy) * (y - cy)))
            c.drawLine(cx - m, y, cx + m, y, trazo(Color.argb(0x30, 255, 255, 255), 0.8f))
        }
    }

    fun punto(x: Float, y: Float, r: Float, color: Int) { c.drawCircle(x, y, r, relleno(color)) }

    /** Anillo alrededor de un círculo: fondo tenue completo y, encima, la [parte] de 0 a 1 desde arriba, en el sentido del reloj. */
    fun anillo(cx: Float, cy: Float, r: Float, parte: Float, color: Int, grosor: Float = 3f) {
        val caja = RectF(cx - r, cy - r, cx + r, cy + r)
        c.drawArc(caja, 0f, 360f, false, trazo(Color.argb(0x30, 255, 255, 255), grosor))
        val k = parte.coerceIn(0f, 1f)
        if (k > 0f) c.drawArc(caja, -90f, 360f * k, false, trazo(color, grosor))
    }

    /** Mitad de una órbita inclinada: atras = la parte que queda detrás del planeta. */
    fun orbita(cx: Float, cy: Float, rx: Float, ry: Float, inclinacion: Float, color: Int, atras: Boolean) {
        c.save(); c.rotate(inclinacion, cx, cy)
        c.drawArc(RectF(cx - rx, cy - ry, cx + rx, cy + ry), if (atras) 180f else 0f, 180f, false, trazo(color, 1.4f))
        c.restore()
    }

    /** Punto en la órbita inclinada, ángulo en grados (0 derecha, 90 al frente). */
    fun enOrbita(cx: Float, cy: Float, rx: Float, ry: Float, inclinacion: Float, grados: Float): Pair<Float, Float> {
        val a = grados * PI.toFloat() / 180f
        val x = rx * cos(a); val y = ry * sin(a)
        val t = inclinacion * PI.toFloat() / 180f
        return (cx + x * cos(t) - y * sin(t)) to (cy + x * sin(t) + y * cos(t))
    }

    fun arcoPunteado(rect: RectF, desde: Float, barrido: Float, color: Int, grosor: Float) {
        c.drawArc(rect, desde, barrido, false, trazo(color, grosor).apply { pathEffect = DashPathEffect(floatArrayOf(3f, 5f), 0f) })
    }

    /** Luna con su fase: en el sur la parte iluminada crece desde la izquierda. */
    fun luna(x: Float, y: Float, r: Float, iluminada: Float, creciente: Boolean, luz: Int, sombra: Int) {
        c.save()
        c.clipPath(Path().apply { addCircle(x, y, r, Path.Direction.CW) })
        c.drawCircle(x, y, r, relleno(luz))
        val k = iluminada.coerceIn(0f, 1f)
        val corre = 2f * r * k * (if (creciente) 1f else -1f)
        c.drawCircle(x + corre, y, r * 1.02f, relleno(sombra))
        c.restore()
    }
}

/** Ecuaciones solares de la NOAA (las mismas del widget Atardecer). */
object Sol {
    private const val DIA = 86_400_000.0
    private fun rad(a: Double) = a * PI / 180.0
    private fun sen(a: Double) = sin(rad(a))
    private fun co(a: Double) = cos(rad(a))

    /** Milisegundos de la salida (o puesta) del sol el día [dia] (días desde 1970 en UTC), a la altura [alt] en grados. */
    fun ms(dia: Long, lat: Double, lon: Double, salida: Boolean, alt: Double = -0.833): Long {
        var ms = dia * DIA + (720 - 4 * lon) * 60000
        repeat(3) {
            val t = (ms / DIA + 2440587.5 - 2451545) / 36525
            val l = 280.46646 + t * 36000.76983
            val g = 357.52911 + t * 35999.05029
            val e = 0.016708634 - t * 0.000042037
            val cc = (1.914602 - t * 0.004817) * sen(g) + 0.019993 * sen(2 * g) + 0.000289 * sen(3 * g)
            val o = 125.04 - 1934.136 * t
            val lam = l + cc - 0.00569 - 0.00478 * sen(o)
            val eps = 23.43929 - 0.0130042 * t + 0.00256 * co(o)
            val dec = asin(sen(eps) * sen(lam)) * 180 / PI
            val y = tan(rad(eps / 2)).let { it * it }
            val eot = 4 * 180 / PI * (y * sen(2 * l) - 2 * e * sen(g) + 4 * e * y * sen(g) * co(2 * l) - 0.5 * y * y * sen(4 * l) - 1.25 * e * e * sen(2 * g))
            val ha = acos(((sen(alt) - sen(lat) * sen(dec)) / (co(lat) * co(dec))).coerceIn(-1.0, 1.0)) * 180 / PI
            ms = dia * DIA + (720 - 4 * (lon + (if (salida) ha else -ha)) - eot) * 60000
        }
        return ms.toLong()
    }

    data class Tramo(val deDia: Boolean, val desde: Long, val hasta: Long)

    /** De día va de la salida a la puesta; de noche, de la puesta a la salida. [hoy] = días desde 1970 del día local. */
    fun tramo(ahora: Long, hoy: Long, lat: Double, lon: Double): Tramo {
        val sale = ms(hoy, lat, lon, true); val pone = ms(hoy, lat, lon, false)
        return when {
            ahora < sale -> Tramo(false, ms(hoy - 1, lat, lon, false), sale)
            ahora < pone -> Tramo(true, sale, pone)
            else -> Tramo(false, pone, ms(hoy + 1, lat, lon, true))
        }
    }

    /** Fase de la luna aproximada (mes sinódico desde una luna nueva conocida). turn 0 nueva, 0,5 llena. */
    fun luna(ahora: Long): Pair<Float, Boolean> {
        val mes = 29.530588861 * DIA
        val turn = (((ahora - 947_182_440_000.0) % mes + mes) % mes / mes).toFloat()   // luna nueva del 6 ene 2000
        return ((1 - cos(turn * 2 * PI)) / 2).toFloat() to (turn < 0.5f)
    }
}

/** Colores de los tres widgets, sacados de los que tenías en la app de Claude. */
object Tinta {
    val BLANCO = Color.WHITE
    val SUAVE = Color.parseColor("#DDE0E6")
    val TENUE = Color.parseColor("#A9B4C9")
    val SOL = Color.parseColor("#FFC478")
    val ESTELA = Color.parseColor("#FFDEB4")
    val LUNA = Color.parseColor("#E8ECF5")
    val NOCHE_ARRIBA = Color.parseColor("#0F1830")
    val NOCHE_ABAJO = Color.parseColor("#080C18")
    val MARTE = Color.parseColor("#F0774A")
    val CIAN = Color.parseColor("#22D3EE")
    val AMBAR = Color.parseColor("#FBBF24")
    val ROJO = Color.parseColor("#F87171")
    val SOMBRA_LUNA = Color.parseColor("#2A344D")
    val CIELO_ARRIBA = Color.parseColor("#2E3748")
    val CIELO_ABAJO = Color.parseColor("#483E43")

    fun mezclar(a: Int, b: Int, k: Float): Int {
        val t = k.coerceIn(0f, 1f)
        fun m(x: Int, y: Int) = (x + (y - x) * t).roundToInt()
        return Color.argb(m(Color.alpha(a), Color.alpha(b)), m(Color.red(a), Color.red(b)), m(Color.green(a), Color.green(b)), m(Color.blue(a), Color.blue(b)))
    }
    fun max3(a: Float, b: Float, c: Float) = max(a, max(b, c))
    fun min2(a: Float, b: Float) = min(a, b)
}
