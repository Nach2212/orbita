package cl.nacho.orbita.poc.red

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NubeTest {
    @Test
    fun laDireccionDelCerebroSaleDelConfigQueVaEnElApk() {
        val config = listOf("../../js/config.js", "../js/config.js", "js/config.js").map(::File).first { it.exists() }
        val url = Nube.urlDeConfig(config.readText())
        assertTrue("config.js no trae una dirección válida del cerebro", Cliente.urlValida(url))
    }

    @Test
    fun unaDireccionQueNoEsDelCerebroQuedaVacia() {
        assertEquals("", Nube.urlDeConfig("CEREBRO_URL: 'PEGA_AQUI_LA_URL',"))
        assertEquals("", Nube.urlDeConfig("CEREBRO_URL: 'https://otro.sitio.com/macros/s/x/exec',"))
        assertEquals("", Nube.urlDeConfig("nada"))
    }
}
