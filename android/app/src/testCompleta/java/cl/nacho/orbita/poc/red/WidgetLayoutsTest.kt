package cl.nacho.orbita.poc.red

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

/** Un widget solo puede usar ciertas vistas (RemoteViews, API 28). Una sola fuera de la lista y el celular dice "No se pudo agregar el widget". */
class WidgetLayoutsTest {
    private val permitidas = setOf(
        "FrameLayout", "LinearLayout", "RelativeLayout", "GridLayout",
        "AnalogClock", "Button", "Chronometer", "ImageButton", "ImageView", "ProgressBar", "TextView", "TextClock",
        "ViewFlipper", "ListView", "GridView", "StackView", "AdapterViewFlipper", "ViewStub",
    )

    private fun carpeta() = listOf("src/completa/res/layout", "app/src/completa/res/layout", "android/app/src/completa/res/layout").map(::File).first { it.isDirectory }

    @Test
    fun losWidgetsSoloUsanVistasPermitidas() {
        val malas = carpeta().listFiles { f -> f.name.startsWith("widget_") && f.name.endsWith(".xml") }!!.flatMap { f ->
            Regex("""<([A-Za-z][\w.]*)""").findAll(f.readText().replace(Regex("""<!--[\s\S]*?-->"""), "")).map { it.groupValues[1] }.filter { it !in permitidas }.map { "${f.name}: <$it>" }.toList()
        }
        assertTrue("Vistas que un widget no puede usar: $malas", malas.isEmpty())
    }

    @Test
    fun lasImagenesDeLosWidgetsNoSonDemasiadoGrandes() {
        for ((w, h) in listOf(250f to 180f, 320f to 220f, 110f to 110f, 400f to 400f)) {
            val e = Widgets.escalaSegura(w, h, 2.625f)
            assertTrue("$w x $h dp queda en ${w * e * h * e} px", w * e * h * e <= Widgets.MAX_PIXELES + 1)
        }
        assertTrue(Widgets.escalaSegura(100f, 50f, 2.625f) == 2.625f)   // uno chico se dibuja nítido
        Widgets.ajustarTope(1080L * 2340L)                              // S23 FE
        assertTrue("un 4 × 2 del S23 FE va a densidad completa", Widgets.escalaSegura(359f, 189f, 2.625f) == 2.625f)
        assertTrue("un 2 × 2 del S23 FE va a densidad completa", Widgets.escalaSegura(168f, 189f, 2.625f) == 2.625f)
    }
}
