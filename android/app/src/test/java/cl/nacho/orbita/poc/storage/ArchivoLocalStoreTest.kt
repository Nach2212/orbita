package cl.nacho.orbita.poc.storage

import org.junit.Assert.assertEquals
import org.junit.Test

class ArchivoLocalStoreTest {
    @Test
    fun alRecortarQuedanLasUltimasLineasEnteras() {
        val lineas = (1..1000).map { """{"n":$it}""" }
        val quedan = ArchivoLocalStore.ultimas(lineas, 500).trimEnd('\n').lines()
        assertEquals(500, quedan.size)
        assertEquals(lineas[500], quedan.first())
        assertEquals(lineas.last(), quedan.last())
        assertEquals("a\n", ArchivoLocalStore.ultimas(listOf("a"), 500))
    }
}
