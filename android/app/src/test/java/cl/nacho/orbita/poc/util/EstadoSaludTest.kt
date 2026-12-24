package cl.nacho.orbita.poc.util

import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Test

class EstadoSaludTest {
    private val ahora = Instant.parse("2026-12-24T12:00:00Z").toEpochMilli()
    private val hora = 3_600_000L

    @Test
    fun primeraVezLeeUnaSemana() = assertEquals(168L, EstadoSalud.ventanaHoras(0, ahora, minHoras = 48))

    @Test
    fun conLecturaRecienteLeeLoMinimo() = assertEquals(48L, EstadoSalud.ventanaHoras(ahora - 15 * 60_000L, ahora, minHoras = 48))

    @Test
    fun siElCelularDurmioTresDiasSePoneAlDia() = assertEquals(72L + 6L, EstadoSalud.ventanaHoras(ahora - 72 * hora, ahora, minHoras = 48))

    @Test
    fun nuncaMasDeTreintaDias() = assertEquals(720L, EstadoSalud.ventanaHoras(ahora - 90L * 24 * hora, ahora, minHoras = 48))

    @Test
    fun unaHoraDelFuturoCuentaComoPrimeraVez() = assertEquals(168L, EstadoSalud.ventanaHoras(ahora + hora, ahora, minHoras = 48))

    @Test
    fun elSuenoLeeAlMenosTresDias() = assertEquals(72L, EstadoSalud.ventanaHoras(ahora - hora, ahora, minHoras = 72))
}
