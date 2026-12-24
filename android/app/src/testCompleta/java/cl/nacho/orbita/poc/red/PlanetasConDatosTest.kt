package cl.nacho.orbita.poc.red

import java.time.ZonedDateTime
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** Los dibujos de los widgets que muestran datos (3.4). */
class PlanetasConDatosTest {
    private fun ms(s: String) = ZonedDateTime.parse(s).toInstant().toEpochMilli()
    private fun ev(ini: String, todo: Boolean = false) = JSONObject().put("inicio", ms(ini)).put("todoElDia", todo)

    @Test
    fun laOrbitaDelDiaVaDeSeisAVeinticuatro() {
        assertEquals(90f, Mosaico.angulo(6f), 0.01f)      // abajo, al frente
        assertEquals(270f, Mosaico.angulo(15f), 0.01f)    // mitad del día, atrás
        assertEquals(450f, Mosaico.angulo(24f), 0.01f)    // vuelta completa
        assertEquals(90f, Mosaico.angulo(3f), 0.01f)      // de madrugada queda en las 6
        assertEquals(9.5f, Mosaico.horaDelDia(ms("2026-12-24T09:30:00-03:00")), 0.01f)
    }

    @Test
    fun soloEntranLosEventosDeHoyConHora() {
        val ahora = ms("2026-12-24T19:00:00-03:00")
        val horas = Mosaico.eventosDeHoy(listOf(
            ev("2026-12-24T13:00:00-03:00"), ev("2026-12-24T21:00:00-03:00"),
            ev("2026-12-24T00:00:00-03:00", todo = true), ev("2026-12-25T08:00:00-03:00")), ahora)
        assertEquals(listOf(13f, 21f), horas)
    }

    @Test
    fun marteSeLlenaPorEntreno() {
        assertEquals(0f, WidgetMarte.parteLlena(0, 6), 0.001f)
        assertEquals(1f / 3f, WidgetMarte.parteLlena(2, 6), 0.001f)
        assertEquals(1f, WidgetMarte.parteLlena(8, 6), 0.001f)
        assertEquals(0f, WidgetMarte.parteLlena(3, 0), 0.001f)
    }

    @Test
    fun elAnilloDePlazosSeLlenaConTreintaDias() {
        assertEquals(1f, Mosaico.queda(45), 0.001f)
        assertEquals(0.4f, Mosaico.queda(12), 0.001f)
        assertEquals(0f, Mosaico.queda(-2), 0.001f)
    }

    @Test
    fun unaLunaPorCobroHastaCinco() {
        assertEquals(0, Mosaico.lunasCobros(0).size)
        assertEquals(2, Mosaico.lunasCobros(2).size)
        assertEquals(5, Mosaico.lunasCobros(9).size)
        assertEquals(listOf(25f, 205f), Mosaico.lunasCobros(2))
    }
}
