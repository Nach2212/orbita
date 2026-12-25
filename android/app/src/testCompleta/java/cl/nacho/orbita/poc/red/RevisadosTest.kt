package cl.nacho.orbita.poc.red

import org.junit.Assert.assertEquals
import org.junit.Test

class RevisadosTest {
    @Test
    fun guardaUnaVezCadaAvisoYSacaElDeshecho() {
        var l = Revisados.con("", "mercado_pago|2026|pagaste \"x\"", 5L)
        l = Revisados.con(l, "b", 6L)
        l = Revisados.con(l, "b", 7L)
        assertEquals("""[{"t":5,"huella":"mercado_pago|2026|pagaste \"x\""},{"t":7,"huella":"b"}]""", Revisados.comoJson(l))
        assertEquals("[]", Revisados.comoJson(Revisados.sin(Revisados.sin(l, "b"), "mercado_pago|2026|pagaste \"x\"")))
        assertEquals("[]", Revisados.comoJson(""))
    }

    @Test
    fun noCreceSinLimite() {
        var l = ""
        for (i in 1..50) l = Revisados.con(l, "h$i", i.toLong())
        assertEquals(20, l.lines().size)
        assertEquals("50\th50", l.lines().last())
    }
}
