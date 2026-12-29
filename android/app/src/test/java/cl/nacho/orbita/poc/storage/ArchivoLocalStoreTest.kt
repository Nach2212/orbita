package cl.nacho.orbita.poc.storage

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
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

    private fun linea(h: String) = """{"huella":"$h","texto":"Pagaste $1.000 en Ñandú"}"""
    private fun carpeta() = Files.createTempDirectory("orbita").toFile()
    private fun File.con(vararg l: String) = apply { parentFile!!.mkdirs(); writeText(l.joinToString("") { it + "\n" }) }

    @Test
    fun losAvisosCambianDeCarpetaCompletosYEnOrden() {
        val d = carpeta()
        val viejo = d.resolve("a/x.jsonl").con(linea("1"), linea("2"), linea("3"))
        val nuevo = d.resolve("b/x.jsonl")
        assertTrue(ArchivoLocalStore.mudar(viejo, nuevo))
        assertEquals(listOf(linea("1"), linea("2"), linea("3")), nuevo.readLines())
        assertFalse(viejo.exists())
        assertTrue(ArchivoLocalStore.mudar(viejo, nuevo))              // otra vez: no hay nada que pasar y nada cambia
        assertEquals(3, nuevo.readLines().size)
    }

    @Test
    fun siSeCortoAMitadNoRepiteNiPierde() {
        val d = carpeta()
        val viejo = d.resolve("a/x.jsonl").con(linea("1"), linea("2"))
        val nuevo = d.resolve("b/x.jsonl").con(linea("1"), linea("2"), linea("3"))   // ya estaban copiados y llegó otro
        d.resolve("b/x.jsonl.tmp").writeText("a medias")
        assertTrue(ArchivoLocalStore.mudar(viejo, nuevo))
        assertEquals(listOf(linea("1"), linea("2"), linea("3")), nuevo.readLines())
    }

    @Test
    fun siNoSePuedeEscribirElViejoQuedaIntacto() {
        val d = carpeta()
        val viejo = d.resolve("a/x.jsonl").con(linea("1"))
        d.resolve("b").writeText("no es una carpeta")
        assertFalse(runCatching { ArchivoLocalStore.mudar(viejo, d.resolve("b/x.jsonl")) }.getOrDefault(false))
        assertEquals(listOf(linea("1")), viejo.readLines())
    }
}
