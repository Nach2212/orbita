package cl.nacho.orbita.poc.red

import org.junit.Assert.assertEquals
import org.junit.Test

class MetasTest {
    @Test
    fun lasMetasSalenDelResumen() {
        val m = WidgetMarte.metas("""{"deporte":{"ok":true,"metas":{"entrenos_semana":5,"carrera":"Ironman"}}}""")
        assertEquals(5, m.semana); assertEquals("Ironman", m.carrera)
    }

    @Test
    fun sinDatoQuedan6YSinCarrera() {
        assertEquals(WidgetMarte.Metas(6, ""), WidgetMarte.metas(""))
        assertEquals(WidgetMarte.Metas(6, ""), WidgetMarte.metas("""{"deporte":{"ok":true,"meta":"Maratón de Viña 42K"}}"""))   // la regla vieja ya no se muestra
        assertEquals(WidgetMarte.Metas(6, ""), WidgetMarte.metas("""{"deporte":{"metas":{"entrenos_semana":0,"carrera":"  "}}}"""))
    }

    @Test
    fun laBajadaDiceSiLaSemanaEstaCompleta() {
        assertEquals("entrenos esta semana", WidgetMarte.bajada(0, 6))
        assertEquals("semana completa", WidgetMarte.bajada(6, 6))
    }
}
