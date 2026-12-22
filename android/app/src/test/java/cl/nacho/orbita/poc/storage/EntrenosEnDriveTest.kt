package cl.nacho.orbita.poc.storage

import cl.nacho.orbita.poc.health.EntrenoFiltro
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EntrenosEnDriveTest {

    private fun linea(n: Int) = EntrenoFiltro.EntrenoCapturado(
        "h$n", "com.sec.android.app.shealth", "Running", "Trote \"suave\"",
        "2026-12-22T21:00:00-03:00", "2026-12-22T21:33:00-03:00", 33, 6.53, "2026-12-22T22:00:00-03:00", 27
    ).aJson()

    @Test
    fun armaUnSoloJsonConLosEntrenos() {
        val json = EntrenosEnDrive.armarJson(listOf(linea(1), linea(2)), "2026-12-22T22:00:00-03:00")
        assertTrue(json.startsWith("{\"version\":1,\"actualizado\":\"2026-12-22T22:00:00-03:00\",\"entrenos\":[{"))
        assertTrue(json.endsWith("}]}"))
        assertEquals("{\"version\":1,\"actualizado\":\"x\",\"entrenos\":[]}", EntrenosEnDrive.armarJson(emptyList(), "x"))
    }

    @Test
    fun guardaSoloLosUltimos200() {
        val json = EntrenosEnDrive.armarJson((1..250).map { linea(it) }, "x")
        assertEquals(200, Regex("\"huella\"").findAll(json).count())
        assertTrue(json.contains("\"h250\"") && !json.contains("\"h50\""))
    }
}
