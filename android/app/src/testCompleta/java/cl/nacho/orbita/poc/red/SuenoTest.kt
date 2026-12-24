package cl.nacho.orbita.poc.red

import androidx.health.connect.client.records.SleepSessionRecord
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SuenoTest {
    private fun t(s: String) = Instant.parse(s)
    private fun noche(a: String, b: String, vararg despierto: Pair<String, String>) =
        Sueno.Noche(t(a), t(b), despierto.map { Sueno.Etapa(t(it.first), t(it.second), SleepSessionRecord.STAGE_TYPE_AWAKE) })

    @Test
    fun unaNocheCuentaElDiaEnQueDespertasteEnHoraDeChile() {
        // 23:00 del 23 a 07:00 del 24 en Chile (UTC-3)
        assertEquals(mapOf("2026-12-24" to 8.0), Sueno.porDia(listOf(noche("2026-12-24T02:00:00Z", "2026-12-24T10:00:00Z"))))
    }

    @Test
    fun despertarALas2330NoSeCorreAlDiaSiguienteEnUtc() {
        // termina 23:30 del 23 en Chile = 02:30 del 24 en UTC: es del 23
        assertEquals(setOf("2026-12-23"), Sueno.porDia(listOf(noche("2026-12-23T22:30:00Z", "2026-12-24T02:30:00Z"))).keys)
    }

    @Test
    fun losRatosDespiertoSeRestan() {
        val n = noche("2026-12-24T02:00:00Z", "2026-12-24T10:00:00Z", "2026-12-24T05:00:00Z" to "2026-12-24T05:30:00Z")
        assertEquals(7.5, Sueno.porDia(listOf(n))["2026-12-24"]!!, 0.0)
    }

    @Test
    fun dosSesionesQueSePisanNoSeCuentanDoble() {
        val a = noche("2026-12-24T02:00:00Z", "2026-12-24T07:00:00Z")   // 23:00 a 04:00
        val b = noche("2026-12-24T06:00:00Z", "2026-12-24T09:00:00Z")   // 03:00 a 06:00, se pisa una hora
        assertEquals(7.0, Sueno.porDia(listOf(a, b))["2026-12-24"]!!, 0.0)
    }

    @Test
    fun laSiestaNoTapaUnaMalaNoche() {
        val corta = noche("2026-12-24T06:00:00Z", "2026-12-24T10:30:00Z")    // 03:00 a 07:30: 4,5 h
        val siesta = noche("2026-12-24T18:00:00Z", "2026-12-24T19:30:00Z")   // 15:00 a 16:30
        assertEquals(4.5, Sueno.porDia(listOf(corta, siesta))["2026-12-24"]!!, 0.0)
        assertTrue(Sueno.esSiesta(t("2026-12-24T18:00:00Z"), t("2026-12-24T19:30:00Z")))
    }

    @Test
    fun unaNocheCortaDeMadrugadaNoEsSiesta() {
        assertFalse(Sueno.esSiesta(t("2026-12-24T06:00:00Z"), t("2026-12-24T08:00:00Z")))   // 03:00 a 05:00
        assertFalse(Sueno.esSiesta(t("2026-12-24T12:00:00Z"), t("2026-12-24T17:00:00Z")))   // 09:00 a 14:00, después de guardia: 5 h
    }

    @Test
    fun soloSiestaNoMandaNoche() = assertTrue(Sueno.porDia(listOf(noche("2026-12-24T18:00:00Z", "2026-12-24T19:00:00Z"))).isEmpty())

    @Test
    fun unDespiertoQueQuedaEntreDosSesionesSeRestaUnaVez() {
        val a = noche("2026-12-24T02:00:00Z", "2026-12-24T06:00:00Z", "2026-12-24T05:00:00Z" to "2026-12-24T05:30:00Z")
        val b = noche("2026-12-24T05:00:00Z", "2026-12-24T10:00:00Z", "2026-12-24T05:00:00Z" to "2026-12-24T05:30:00Z")
        assertEquals(7.5, Sueno.porDia(listOf(a, b))["2026-12-24"]!!, 0.0)
    }
}
