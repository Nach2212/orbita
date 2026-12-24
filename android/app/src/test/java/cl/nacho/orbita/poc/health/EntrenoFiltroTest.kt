package cl.nacho.orbita.poc.health

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EntrenoFiltroTest {

    @Test
    fun soloAceptaSamsungHealth() {
        assertTrue(EntrenoFiltro.esSamsungHealth("com.sec.android.app.shealth"))
        assertFalse(EntrenoFiltro.esSamsungHealth("com.strava"))
        assertFalse(EntrenoFiltro.esSamsungHealth("com.google.android.apps.fitness"))
    }

    @Test
    fun huellaEsDeterministica() {
        val h1 = EntrenoFiltro.huellaEntreno("com.sec.android.app.shealth", 1766320000L, 2400L)
        val h2 = EntrenoFiltro.huellaEntreno("com.sec.android.app.shealth", 1766320000L, 2400L)
        assertEquals(h1, h2)
        assertEquals("com.sec.android.app.shealth|1766320000|2400", h1)
    }

    @Test
    fun mapeaTiposPrincipales() {
        assertEquals("Running", EntrenoFiltro.nombreTipoEjercicio(56))
        assertEquals("Trekking", EntrenoFiltro.nombreTipoEjercicio(37))
        assertEquals("Calistenia", EntrenoFiltro.nombreTipoEjercicio(13))   // 10 es "boot camp"
        assertEquals("Fuerza", EntrenoFiltro.nombreTipoEjercicio(70))
        assertEquals("Otro (0)", EntrenoFiltro.nombreTipoEjercicio(0))
        assertEquals("Otro (999)", EntrenoFiltro.nombreTipoEjercicio(999))
    }

    @Test
    fun unTroteSinDistanciaEsperaPeroNoParaSiempre() {
        assertTrue(EntrenoFiltro.esperarDistancia("Running", 0.0, 10))
        assertFalse(EntrenoFiltro.esperarDistancia("Running", 5.2, 10))
        assertFalse(EntrenoFiltro.esperarDistancia("Running (trotadora)", 0.0, 180))
        assertFalse(EntrenoFiltro.esperarDistancia("Calistenia", 0.0, 10))
    }
}
