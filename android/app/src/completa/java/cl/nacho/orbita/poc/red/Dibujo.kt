package cl.nacho.orbita.poc.red

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path

/** Dibujos de los widgets, con los mismos colores y formas que los gráficos de la app. Todo en dp. */
class Dibujo(private val ancho: Float, private val alto: Float, densidad: Float) {

    private val escala = Widgets.escalaSegura(ancho, alto, densidad)
    val imagen: Bitmap = Bitmap.createBitmap((ancho * escala).toInt().coerceIn(1, 1600), (alto * escala).toInt().coerceIn(1, 900), Bitmap.Config.ARGB_8888)
    private val lienzo = Canvas(imagen).apply { scale(imagen.width / ancho, imagen.height / alto) }
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)

    private fun relleno(color: Int) = p.apply { reset(); isAntiAlias = true; style = Paint.Style.FILL; this.color = color }
    private fun trazo(color: Int, grosor: Float) = p.apply {
        reset(); isAntiAlias = true; style = Paint.Style.STROKE; this.color = color; strokeWidth = grosor; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }

    private fun texto(t: String, x: Float, y: Float, alinear: Paint.Align) {
        relleno(TENUE).apply { textSize = 11f; textAlign = alinear }
        lienzo.drawText(t, x, y, p)
    }

    /** CO₂ de las últimas 24 h. La raya marca 1200 ppm, desde donde conviene ventilar. */
    fun curva(puntos: List<Pair<Long, Int>>, ahora: Long, color: Int) {
        val vistos = puntos.filter { it.first > ahora - DIA }
        if (vistos.size < 2) return
        val lo = minOf(400, vistos.minOf { it.second }).toFloat()
        val hi = maxOf(1300, vistos.maxOf { it.second }).toFloat()
        fun x(t: Long) = 4f + (t - (ahora - DIA)).toFloat() / DIA * (ancho - 8f)
        fun y(v: Float) = 4f + (1f - (v - lo) / (hi - lo)) * (alto - 8f)
        lienzo.drawLine(0f, y(1200f), ancho, y(1200f), trazo(TENUE, 1f).apply { pathEffect = DashPathEffect(floatArrayOf(5f, 4f), 0f) })
        // un hueco de más de una hora corta la línea: sin datos no se inventa
        val tramos = mutableListOf(mutableListOf(vistos.first()))
        vistos.zipWithNext { a, b -> if (b.first - a.first > HUECO) tramos.add(mutableListOf(b)) else tramos.last().add(b) }
        tramos.filter { it.size > 1 }.forEach { t ->
            val linea = Path().apply { t.forEachIndexed { i, q -> if (i == 0) moveTo(x(q.first), y(q.second.toFloat())) else lineTo(x(q.first), y(q.second.toFloat())) } }
            val area = Path(linea).apply { lineTo(x(t.last().first), alto); lineTo(x(t.first().first), alto); close() }
            lienzo.drawPath(area, relleno(CIAN).apply { alpha = 30 })
            lienzo.drawPath(linea, trazo(CIAN, 2f))
        }
        val u = vistos.last()
        lienzo.drawCircle(x(u.first), y(u.second.toFloat()), 4f, relleno(color))
    }

    /** Bloques de la agenda entre [desde] y las 24 h, y dónde vas ahora. Las horas van en decimales. */
    fun dia(bloques: List<Bloque>, ahora: Float) {
        val desde = minOf(7f, ahora, bloques.minOfOrNull { it.inicio } ?: 7f).coerceAtLeast(0f).toInt().toFloat()
        fun x(h: Float) = 5f + (h.coerceIn(desde, 24f) - desde) / (24f - desde) * (ancho - 10f)
        val base = alto - 16f
        lienzo.drawLine(x(desde), base, x(24f), base, trazo(PISTA, 1.5f))
        lienzo.drawLine(x(desde), base, x(ahora), base, trazo(TENUE, 2f))
        bloques.forEach { b -> lienzo.drawRoundRect(x(b.inicio), 4f, maxOf(x(b.inicio) + 6f, x(b.fin) - 2f), base - 5f, 4f, 4f, relleno(if (b.entreno) CIAN else GRIS)) }
        lienzo.drawLine(x(ahora), 1f, x(ahora), base, trazo(BLANCO, 1.5f))
        lienzo.drawCircle(x(ahora), base, 3.5f, relleno(BLANCO))
        listOf(8f, 12f, 16f, 20f).filter { it > desde }.forEach { texto(it.toInt().toString(), x(it), alto - 2f, Paint.Align.CENTER) }
    }

    /** Un punto por plazo: mientras más a la izquierda, más cerca. */
    fun tiempo(dias: List<Long>) {
        if (dias.isEmpty()) return
        val fin = listOf(14L, 30L, 60L, 90L, 180L, 365L).firstOrNull { it >= dias.max() } ?: dias.max()
        val base = alto - 20f
        fun x(d: Long) = 7f + d.toFloat() / fin * (ancho - 14f)
        lienzo.drawLine(x(0), base, x(fin), base, trazo(PISTA, 1.5f))
        dias.groupingBy { it }.eachCount().forEach { (d, n) ->
            repeat(minOf(n, 3)) { i -> lienzo.drawCircle(x(d), base - i * 12f, 5f, relleno(if (d <= 2) ROJO else if (d <= 7) AMARILLO else CIAN)) }
        }
        texto("hoy", 0f, alto - 2f, Paint.Align.LEFT)
        texto("$fin días", ancho, alto - 2f, Paint.Align.RIGHT)
    }

    data class Bloque(val inicio: Float, val fin: Float, val entreno: Boolean)

    private companion object {
        const val DIA = 86_400_000L
        const val HUECO = 3_700_000L
        val CIAN = Color.parseColor("#22D3EE")
        val GRIS = Color.parseColor("#64748B")
        val PISTA = Color.parseColor("#1B2740")
        val TENUE = Color.parseColor("#8390A2")
        val BLANCO = Color.parseColor("#F1F5F9")
        val AMARILLO = Color.parseColor("#FACC15")
        val ROJO = Color.parseColor("#FB7185")
    }
}
