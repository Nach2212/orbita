package cl.nacho.orbita.poc.red

import cl.nacho.orbita.poc.red.WidgetMarte.Dia.HECHO
import cl.nacho.orbita.poc.red.WidgetMarte.Dia.LIBRE
import cl.nacho.orbita.poc.red.WidgetMarte.Dia.PLAN
import java.time.LocalDate
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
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
        fun s(hechos: Int, total: Int, extra: Int = 0) = WidgetMarte.Semana(hechos, total, extra, emptyList())
        assertEquals("entrenos esta semana", WidgetMarte.bajada(s(0, 6)))
        assertEquals("semana completa", WidgetMarte.bajada(s(6, 6)))
        assertEquals("0 de 6", WidgetMarte.cuenta(s(0, 6)))
        assertEquals("Semana libre", WidgetMarte.cuenta(s(0, 0))); assertEquals("nada agendado", WidgetMarte.bajada(s(0, 0))); assertEquals("igual hiciste 2", WidgetMarte.bajada(s(0, 0, 2)))
    }

    private val lunes = LocalDate.of(2027, 1, 4)
    private fun semana(desde: LocalDate, hechos: Int, total: Int, plan: String, listos: String) = JSONObject().put("hechos", hechos).put("total", total).put("extra", 0)
        .put("dias", JSONArray((0 until 7).map { JSONObject().put("dia", desde.plusDays(it.toLong()).toString()).put("plan", plan[it].digitToInt()).put("hechos", listos[it].digitToInt()) }))
    private fun resumen(vararg x: Pair<String, Any>) = JSONObject().put("deporte", JSONObject(x.toMap())).toString()

    @Test
    fun laSemanaDelCalendarioTraeTresEstadosYSuPropiaCuenta() {
        // dos entrenos el mismo día son dos, y un día sin plan es libre
        val s = WidgetMarte.semana(resumen("semana" to semana(lunes, 3, 4, "1111000", "2100000")), lunes)
        assertEquals(3, s.hechos); assertEquals(4, s.total)
        assertEquals(listOf(HECHO, HECHO, PLAN, PLAN, LIBRE, LIBRE, LIBRE), s.dias)
    }

    @Test
    fun unResumenDeLaSemanaPasadaUsaLaProxima() {
        val r = resumen("semana" to semana(lunes.minusDays(7), 6, 6, "1111110", "1111110"), "proxima_semana" to semana(lunes, 0, 4, "1111000", "0000000"))
        val s = WidgetMarte.semana(r, lunes)
        assertEquals(0, s.hechos); assertEquals(4, s.total); assertEquals(LIBRE, s.dias[4])
    }

    @Test
    fun semanaSinEntrenosEsLibreYNoSeis() {
        val s = WidgetMarte.semana(resumen("semana" to semana(lunes, 0, 0, "0000000", "0000000")), lunes)
        assertTrue(s.libre); assertEquals("Semana libre", WidgetMarte.cuenta(s))
        assertEquals(0, WidgetMarte.metas("""{"deporte":{"metas":{"entrenos_semana":0,"fuente":"Calendario"}}}""").semana)
    }

    @Test
    fun sinCalendarioCuentaLosDiasDelRelojComoSiempre() {
        val miercoles = lunes.plusDays(2).atTime(10, 0).atZone(ZoneId.of("America/Santiago")).toInstant().toEpochMilli()
        val r = resumen("metas" to JSONObject().put("entrenos_semana", 5), "dias" to JSONArray(listOf(JSONObject().put("fecha", miercoles).put("grupo", "trote"), JSONObject().put("fecha", miercoles).put("grupo", "caminata"))))
        val s = WidgetMarte.semana(r, lunes)
        assertEquals(1, s.hechos); assertEquals(5, s.total); assertEquals(listOf(PLAN, PLAN, HECHO, PLAN, PLAN, PLAN, PLAN), s.dias)
        assertEquals(6, WidgetMarte.semana("", lunes).total)
    }
}
