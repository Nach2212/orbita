package cl.nacho.orbita.poc.red

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TipoEntrenoTest {
    @Test
    fun biciYNatacionSonDosOpcionesYVieneElegidaLaDelReloj() {
        for ((tipo, clave) in listOf("Ciclismo" to "bici", "Bicicleta estática" to "bici", "Natación (piscina)" to "nado", "Natación (aguas abiertas)" to "nado")) {
            assertEquals(tipo, clave, TipoEntreno.elegido(tipo, "cardio"))
            assertEquals(listOf("Trote", "Bici", "Natación", "Calistenia o fuerza", "Movilidad", "Cerro"), TipoEntreno.opciones(tipo, "cardio").map { it.second })
        }
        assertEquals("trote", TipoEntreno.elegido("Running", "trote"))
        assertFalse(TipoEntreno.opciones("Ciclismo", "cardio").any { "o bici" in it.second })
    }

    @Test
    fun siElRelojNoDijoSePregunta() {
        assertNull(TipoEntreno.elegido("Otro (0)", "otro"))
        assertNull(TipoEntreno.elegido("", ""))
        assertEquals("cardio" to "Elíptica", TipoEntreno.opciones("Elíptica", "cardio").last())
        assertEquals("cardio", TipoEntreno.elegido("Elíptica", "cardio"))
    }

    @Test
    fun loQueSeMandaLoEntiendeElCerebroPublicado() {
        assertEquals(TipoEntreno.Envio("cardio", "bici", "viento"), TipoEntreno.envio("Ciclismo", "bici", "viento"))
        assertEquals(TipoEntreno.Envio("cardio", "nado", "Nado. frío"), TipoEntreno.envio("Otro (0)", "nado", "frío"))
        assertEquals(TipoEntreno.Envio("cardio", "bici", "Bici."), TipoEntreno.envio("Otro (0)", "bici", ""))
        assertEquals(TipoEntreno.Envio("fuerza", null, "x"), TipoEntreno.envio("Otro (0)", "fuerza", "x"))
        assertTrue(TipoEntreno.deporte("Natación / Ciclismo").isEmpty())
    }
}
