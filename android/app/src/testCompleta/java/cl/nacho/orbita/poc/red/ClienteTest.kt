package cl.nacho.orbita.poc.red

import cl.nacho.orbita.poc.notificaciones.NotificacionParser
import cl.nacho.orbita.poc.util.JsonUtil
import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import java.net.URL
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ClienteTest {

    /** Imita a Apps Script: el POST redirige y la respuesta se lee con GET. */
    private fun conServidor(respuesta: String, codigo: Int = 200, fn: (String, () -> String) -> Unit) {
        var recibido = ""
        val s = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        s.createContext("/exec") { x ->
            recibido = x.requestBody.readBytes().toString(Charsets.UTF_8)
            x.responseHeaders.add("Location", "/eco"); x.sendResponseHeaders(302, -1); x.close()
        }
        s.createContext("/eco") { x ->
            val b = respuesta.toByteArray(); x.sendResponseHeaders(if (x.requestMethod == "GET") codigo else 405, b.size.toLong()); x.responseBody.write(b); x.close()
        }
        s.start()
        try { fn("http://127.0.0.1:${s.address.port}/exec") { recibido } } finally { s.stop(0) }
    }

    @Test
    fun avisoDelBancoLlegaCompletoYSigueLaRedireccion() = conServidor("""{"ok":true,"estado":"por_revisar"}""") { url, recibido ->
        val cap = NotificacionParser.procesar("com.mercadopago.wallet", "Pagaste", "Pagaste $4.500 en Café \"Ñandú\"", Instant.parse("2026-12-22T12:30:00Z"))
            as NotificacionParser.ResultadoNotificacion.Capturada
        val r = Cliente(url, "llave").llamar("mov_nuevo", Cliente.avisoAEnviar(cap.aJson()))
        assertTrue(r is Cliente.Respuesta.Bien)
        assertEquals(4500.0, JsonUtil.leerCampoNumero(recibido(), "monto")!!, 0.0)
        assertEquals("2026-12-22T09:30:00-03:00", JsonUtil.leerCampoString(recibido(), "fecha"))
        assertEquals("Pagaste $4.500 en Café \"Ñandú\"", JsonUtil.leerCampoString(recibido(), "texto"))
    }

    @Test
    fun lasPantallasPasanSuPedidoYLaLlaveSeAgregaAqui() = conServidor("""{"ok":true}""") { url, recibido ->
        assertEquals("""{"ok":true}""", Cliente(url, "llave").pasar("""{"accion":"todo"}"""))
        assertEquals("""{"llave":"llave","accion":"todo"}""", recibido())
        assertTrue(Cliente("http://127.0.0.1:9/exec", "k").pasar("{}").contains("\"red\""))
    }

    @Test
    fun elResumenPuedeTraerLosAvisosEnElMismoViaje() = conServidor("""{"ok":true}""") { url, recibido ->
        Cliente(url, "k").llamar("resumen", conAvisos = true)
        val o = org.json.JSONObject(recibido())
        assertTrue(o.getBoolean("avisos"))
        assertEquals("resumen", o.getString("accion"))
        Cliente(url, "k").llamar("resumen")
        assertFalse(org.json.JSONObject(recibido()).has("avisos"))
    }

    @Test
    fun widgetsDeAireYPlazos() {
        assertEquals("Aire bien", Aire.leer(769, 60_000).texto)
        assertEquals("Ventila", Aire.leer(1200, 60_000).texto)
        assertEquals("Medición antigua", Aire.leer(769, 3 * 3_600_000L).texto)
        assertEquals("Sin datos del sensor", Aire.leer(null, 0).texto)
        val hoy = java.time.LocalDate.parse("2026-12-22")
        assertEquals("Mañana", Plazo.texto(Plazo.dias(Instant.parse("2026-12-24T02:00:00Z").toEpochMilli(), hoy)))
    }

    @Test
    fun avisoSinMontoVaComoNulo() {
        val linea = """{"huella":"h","cuenta":"bice","fecha_cl":"2026-12-22T09:30:00-03:00","tipo":"sin_clasificar","monto_clp":null,"comercio":"","titulo":"t","texto":"x"}"""
        assertTrue(Cliente.avisoAEnviar(linea).contains(""""monto":null"""))
    }

    @Test
    fun entrenoConDistancia() {
        val linea = """{"huella":"a|1|2","tipo":"Running","inicio_cl":"2026-12-22T08:00:00-03:00","duracion_min":33,"distancia_km":6.53}"""
        assertEquals("""{"huella":"a|1|2","inicio":"2026-12-22T08:00:00-03:00","tipo":"Running","min":33,"km":6.53}""", Cliente.entrenoAEnviar(linea))
    }

    @Test
    fun loQueConvieneReintentarYLoQueNo() {
        fun mal(json: String, codigo: Int = 200): Cliente.Respuesta.Mal {
            var r: Cliente.Respuesta? = null
            conServidor(json, codigo) { url, _ -> r = Cliente(url, "k").llamar("resumen") }
            return r as Cliente.Respuesta.Mal
        }
        assertTrue(mal("""{"ok":false,"error":"ocupado","detalle":"Otra pantalla"}""").seguir)
        assertFalse(mal("""{"ok":false,"error":"falta_dato","detalle":"x"}""").seguir)
        assertEquals("La llave de este celular ya no sirve.", mal("""{"ok":false,"error":"sin_acceso"}""").mensaje)
        assertEquals("respuesta_rara", mal("<html>login</html>").codigo)
        assertEquals("red", mal("caído", 503).codigo)
        assertEquals("red", (Cliente("http://127.0.0.1:9/exec", "k").llamar("resumen") as Cliente.Respuesta.Mal).codigo)
    }

    @Test
    fun soloHablaConElCerebro() {
        assertTrue(Cliente.urlValida("https://script.google.com/macros/s/AbC_1-2/exec"))
        assertFalse(Cliente.urlValida("http://script.google.com/macros/s/a/exec"))
        assertFalse(Cliente.urlValida("https://script.google.com.malo.cl/macros/s/a/exec"))
        val o = URL("https://script.google.com/macros/s/a/exec")
        assertTrue(Cliente.destinoValido(o, URL("https://script.googleusercontent.com/macros/echo?x=1")))
        assertFalse(Cliente.destinoValido(o, URL("https://malo.cl/x")))
    }

    @Test
    fun preguntaPorElEntrenoAunqueElEnvioSeaRepetido() {
        assertTrue(Cliente.hayQuePreguntar("""{"ok":true,"id":"e1","estado":"por_completar","grupo":"trote"}"""))
        assertTrue(Cliente.hayQuePreguntar("""{"ok":true,"repetido":true,"estado":"por_completar","grupo":"trote"}"""))
        assertFalse(Cliente.hayQuePreguntar("""{"ok":true,"repetido":true,"estado":"registrado"}"""))
        assertFalse(Cliente.hayQuePreguntar("""{"ok":true,"estado":"ignorado"}"""))
        assertFalse(Cliente.hayQuePreguntar("""{"ok":true,"repetido":true}"""))
    }

    @Test
    fun anotarEnLaAppQuitaElAvisoDeEseEntreno() {
        val cuerpo = """{"accion":"entreno_completar","pedido":"p","datos":{"rpe":"4","dolor":"0","huella":"h-1"}}"""
        assertEquals("h-1", Cliente.huellaAnotada(cuerpo, """{"ok":true}"""))
        assertEquals("h-1", Cliente.huellaAnotada(cuerpo, """{"ok":false,"error":"ya_registrado"}"""))
        assertEquals(null, Cliente.huellaAnotada(cuerpo, """{"ok":false,"error":"red"}"""))
        assertEquals(null, Cliente.huellaAnotada("""{"accion":"entreno_nuevo","datos":{"huella":"h-1"}}""", """{"ok":true}"""))
    }
}
