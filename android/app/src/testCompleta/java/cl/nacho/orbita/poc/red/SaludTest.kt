package cl.nacho.orbita.poc.red

import androidx.health.connect.client.records.SleepSessionRecord
import java.time.Instant
import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pestaña Salud y ficha médica. Todos los datos son inventados. */
class SaludTest {
    private fun t(s: String) = Instant.parse(s)
    private fun noche(a: String, b: String, vararg despierto: Pair<String, String>) =
        Sueno.Noche(t(a), t(b), despierto.map { Sueno.Etapa(t(it.first), t(it.second), SleepSessionRecord.STAGE_TYPE_AWAKE) })

    // 00:50 a 05:20 y 05:40 a 08:40 en Chile
    private val dosPartes = listOf(noche("2026-12-26T03:50:00Z", "2026-12-26T08:20:00Z"), noche("2026-12-26T08:40:00Z", "2026-12-26T11:40:00Z"))

    @Test
    fun dormirEnDosTandasSonDosPartesDeLaMismaNoche() {
        val xs = Sueno.partes(dosPartes)
        assertEquals(setOf("2026-12-26"), xs.keys)
        assertEquals(listOf(270L, 180L), xs["2026-12-26"]!!.map { it.min })
    }

    @Test
    fun lasPartesSumanLoMismoQueLaNocheQueVeEntreno() {
        val conDespierto = dosPartes + noche("2026-12-25T02:00:00Z", "2026-12-25T10:00:00Z", "2026-12-25T05:00:00Z" to "2026-12-25T05:30:00Z") +
            noche("2026-12-25T18:00:00Z", "2026-12-25T19:00:00Z")   // la siesta no suma
        val horas = Sueno.porDia(conDespierto)
        val partes = Sueno.partes(conDespierto)
        assertEquals(horas.keys, partes.keys)
        for ((f, h) in horas) assertEquals(h, partes[f]!!.sumOf { it.min } / 60.0, 0.051)
        assertEquals(450L, partes["2026-12-25"]!!.single().min)
    }

    @Test
    fun elPulsoDeLaNochePesaCadaParteYConPocasMedicionesNoDiceNada() {
        assertEquals(53.0, Salud.promedio(listOf(Salud.Tramo(52.0, 30), Salud.Tramo(56.0, 10)))!!, 0.001)
        assertNull(Salud.promedio(listOf(Salud.Tramo(52.0, 3))))
        assertNull(Salud.promedio(listOf(Salud.Tramo(0.0, 0))))
        assertNull(Salud.promedio(emptyList()))
    }

    @Test
    fun loQueRecibeLaPantalla() {
        val n = Salud.nocheJson("2026-12-26", Sueno.partes(dosPartes)["2026-12-26"]!!)
        assertEquals(450, n.getInt("min"))
        assertEquals(2, n.getJSONArray("partes").length())
        assertEquals(t("2026-12-26T03:50:00Z").toEpochMilli(), n.getJSONArray("partes").getJSONObject(0).getLong("inicio"))

        val p = Salud.pulsoJson("noche", mapOf("2026-12-26" to 54.4, "2026-12-25" to 53.6))!!
        assertEquals("2026-12-25", p.getJSONArray("dias").getJSONObject(0).getString("fecha"))
        assertEquals(54, p.getJSONArray("dias").getJSONObject(1).getInt("lpm"))
        assertNull(Salud.pulsoJson("noche", emptyMap()))
    }

    @Test
    fun sieteDiasDePasosYUnDiaSinRegistroNoEsCero() {
        val hoy = LocalDate.parse("2026-12-26")
        val xs = Salud.pasosJson(hoy, mapOf(hoy to 8240L, hoy.minusDays(6) to 0L))!!
        assertEquals(7, xs.length())
        assertEquals("2026-12-20", xs.getJSONObject(0).getString("fecha"))
        assertEquals(0, xs.getJSONObject(0).getInt("pasos"))
        assertTrue(xs.getJSONObject(3).isNull("pasos"))
        assertEquals(8240, xs.getJSONObject(6).getInt("pasos"))
        assertNull(Salud.pasosJson(hoy, emptyMap()))
    }

    @Test
    fun sieteNochesYLaDeHoyDiceLoMismoQueElTotal() {
        val xs = Salud.nochesJson(LocalDate.parse("2026-12-26"), Sueno.partes(dosPartes))
        assertEquals(7, xs.length())
        assertEquals(7.5, xs.getJSONObject(6).getDouble("horas"), 0.0)
        assertTrue(xs.getJSONObject(5).isNull("horas"))
    }

    @Test
    fun laFichaGuardaSoloSusSeisCampos() {
        val j = JSONObject(FichaMedica.limpiar("""{"sangre":"Sin confirmar","alergias":" polen\nmaní ","remedios":"","llave":"x","prevision":"Particular"}""")!!)
        assertEquals(setOf("sangre", "alergias", "prevision"), j.keys().asSequence().toSet())
        assertEquals("polen\nmaní", j.getString("alergias"))
        assertEquals(FichaMedica.LARGO, JSONObject(FichaMedica.limpiar(JSONObject().put("lesiones", "a".repeat(5000)).toString())!!).getString("lesiones").length)
        assertEquals("{}", FichaMedica.limpiar("{}"))
        assertNull(FichaMedica.limpiar("no es una ficha"))
        assertFalse(FichaMedica.limpiar("""{"llave":"x"}""")!!.contains("llave"))
    }
}
