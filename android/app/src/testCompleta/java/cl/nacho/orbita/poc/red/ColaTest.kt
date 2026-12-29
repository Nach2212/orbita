package cl.nacho.orbita.poc.red

import cl.nacho.orbita.poc.storage.ArchivoLocalStore
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ColaTest {
    private fun linea(h: String) = """{"huella":"$h","cuenta":"bice"}"""
    private fun mal(codigo: String, seguir: Boolean = true) = Cliente.Respuesta.Mal(codigo, "x", seguir)

    /** Un celular de mentira: se acuerda de lo enviado y de las fallas entre una ronda y otra. */
    private class Celular(val lineas: MutableList<String>) {
        val enviados = linkedSetOf<String>()
        val fallas = mutableMapOf<String, Int>()
        val pedidos = mutableListOf<String>()
        fun ronda(cerebro: (String) -> Cliente.Respuesta.Mal?): Cola.Resultado {
            pedidos.clear()
            return Cola.mandar(Cola.pendientes(lineas, enviados), fallas.toMap(),
                { l -> val h = cl.nacho.orbita.poc.util.JsonUtil.leerCampoString(l, "huella")!!; pedidos += h; cerebro(h) },
                { enviados += it }, { h, n -> if (n > 0) fallas[h] = n else fallas.remove(h) })
        }
    }

    @Test
    fun unoMaloNoFrenaALosQueVienenDetras() {
        val c = Celular(mutableListOf("a", "malo", "b", "c").map(::linea).toMutableList())
        val r = c.ronda { if (it == "malo") mal("error_interno") else null }
        assertNull(r.corte)
        assertEquals(listOf(1), r.problemas)
        assertEquals(setOf("a", "b", "c"), c.enviados)
        c.lineas += linea("d")
        c.ronda { if (it == "malo") mal("error_interno") else null }
        assertEquals(listOf("d", "malo"), c.pedidos)                 // el nuevo primero, el malo se sigue intentando
        c.ronda { null }
        assertTrue("malo" in c.enviados && c.fallas.isEmpty())        // cuando se arregla, sale y se olvida la falla
        c.ronda { null }
        assertEquals(emptyList<String>(), c.pedidos)                 // nada se manda dos veces
    }

    @Test
    fun muchosMalosTampocoTrancanALosNuevos() {
        val c = Celular((1..6).map { linea("malo$it") }.toMutableList())
        repeat(5) { c.ronda { h -> if (h.startsWith("malo")) mal("error_interno") else null }; assertEquals(3, c.pedidos.size) }
        c.lineas += linea("nuevo")
        c.ronda { h -> if (h.startsWith("malo")) mal("error_interno") else null }
        assertEquals(setOf("nuevo"), c.enviados)
        assertEquals(6, Cola.pendientes(c.lineas, c.enviados).size)   // ninguno se perdió
    }

    @Test
    fun sinSenalSeParaYNoSePierdeNada() {
        val c = Celular(mutableListOf("a", "b").map(::linea).toMutableList())
        val r = c.ronda { mal("red") }
        assertEquals("red", r.corte?.codigo)
        assertEquals(1, c.pedidos.size)
        c.ronda { null }
        assertEquals(setOf("a", "b"), c.enviados)
        assertEquals("sin_acceso", Celular(mutableListOf(linea("a"))).ronda { mal("sin_acceso") }.corte?.codigo)
    }

    @Test
    fun unoQueSiempreCortaLaConexionTampocoFrena() {
        val c = Celular(mutableListOf("malo", "b").map(::linea).toMutableList())
        repeat(6) { c.ronda { if (it == "malo") mal("red") else null } }
        assertEquals(setOf("b"), c.enviados)
        assertNull(c.ronda { if (it == "malo") mal("red") else null }.corte)
    }

    @Test
    fun siLaAppFallaConUnoSigueConElResto() {
        val c = Celular(mutableListOf("a", "b").map(::linea).toMutableList())
        assertNull(c.ronda { if (it == "a") throw IllegalStateException() else null }.corte)
        assertEquals(setOf("b"), c.enviados)
    }

    @Test
    fun loRechazadoParaSiempreNoSeRepite() {
        val c = Celular(mutableListOf(linea("a")))
        c.ronda { mal("falta_dato", seguir = false) }
        assertEquals(setOf("a"), c.enviados)
    }

    @Test
    fun alCambiarDeCarpetaSaleSoloLoQueFaltaba() {
        val d = Files.createTempDirectory("orbita").toFile()
        val viejo = d.resolve("visible/avisos.jsonl").apply { parentFile!!.mkdirs(); writeText(listOf("a", "b", "c").joinToString("") { linea(it) + "\n" }) }
        val nuevo = d.resolve("privada/avisos.jsonl")
        assertTrue(ArchivoLocalStore.mudar(viejo, nuevo))
        val c = Celular(nuevo.readLines().toMutableList()).apply { enviados += listOf("a", "b") }
        c.ronda { null }
        assertEquals(listOf("c"), c.pedidos)
    }
}
