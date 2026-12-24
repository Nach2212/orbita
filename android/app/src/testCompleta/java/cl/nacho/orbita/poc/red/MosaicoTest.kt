package cl.nacho.orbita.poc.red

import java.time.ZonedDateTime
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MosaicoTest {
    private fun ms(s: String) = ZonedDateTime.parse(s).toInstant().toEpochMilli()
    private fun ev(t: String, ini: String, fin: String, todo: Boolean = false) =
        JSONObject().put("titulo", t).put("inicio", ms(ini)).put("fin", ms(fin)).put("todoElDia", todo)

    private val ahora = ms("2026-12-24T19:03:00-03:00")   // jueves 24

    @Test
    fun laAgendaVaHoyConHoraMananaYDespuesConDia() {
        val f = Mosaico.filasAgenda(listOf(
            ev("Juntarse con el tío Juan", "2026-12-26T13:00:00-03:00", "2026-12-26T15:00:00-03:00"),
            ev("Running 5 km", "2026-12-25T08:00:00-03:00", "2026-12-25T09:00:00-03:00"),
            ev("Ya pasó", "2026-12-24T10:00:00-03:00", "2026-12-24T11:00:00-03:00"),
            ev("Calistenia en casa", "2026-12-24T21:00:00-03:00", "2026-12-24T22:00:00-03:00"),
        ), ahora)
        assertEquals(listOf("21:00", "Mañana", "sáb 26"), f.map { it.cuando })
        assertEquals(listOf("Calistenia en casa", "Running 5 km", "Juntarse con el tío Juan"), f.map { it.que })
        assertEquals(listOf(true, false, false), f.map { it.esHoy })
    }

    @Test
    fun loQueEstaPasandoAhoraSigueEnLaLista() {
        val f = Mosaico.filasAgenda(listOf(ev("Reunión", "2026-12-24T18:30:00-03:00", "2026-12-24T19:30:00-03:00")), ahora)
        assertEquals("18:30", f.single().cuando)
    }

    @Test
    fun todoElDiaDeHoyDiceHoyYLaHoraNoLlevaCeroAdelante() {
        val f = Mosaico.filasAgenda(listOf(
            ev("Navidad", "2026-12-24T00:00:00-03:00", "2026-12-25T00:00:00-03:00", todo = true),
            ev("Temprano", "2026-12-24T09:05:00-03:00", "2026-12-24T23:00:00-03:00"),
        ), ahora)
        assertEquals(listOf("Hoy", "9:05"), f.map { it.cuando })
    }

    @Test
    fun laLunaSeOscureceMientrasSeAcercaElPlazo() {
        assertEquals(0.05f, Mosaico.fase(0), 0f)
        assertEquals(0.125f, Mosaico.fase(2), 0.0001f)
        assertEquals(1f, Mosaico.fase(30), 0f)
        assertEquals("hoy", Mosaico.textoDias(0)); assertEquals("1 día", Mosaico.textoDias(1)); assertEquals("2 días", Mosaico.textoDias(2))
    }

    @Test
    fun plataYHaceCuanto() {
        assertEquals("$180.000", Mosaico.pesos(180_000))
        assertNull(Mosaico.haceCuanto(ahora - 30 * 60_000L, ahora))
        assertEquals("hace 2 h", Mosaico.haceCuanto(ahora - 2 * 3_600_000L, ahora))
        assertEquals("hace 3 d", Mosaico.haceCuanto(ahora - 3 * 86_400_000L, ahora))
        assertNull(Mosaico.haceCuanto(0, ahora))
    }
}
