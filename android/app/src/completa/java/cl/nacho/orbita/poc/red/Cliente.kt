package cl.nacho.orbita.poc.red

import cl.nacho.orbita.poc.util.JsonUtil
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/** Habla con el cerebro (Apps Script). Sin Android adentro, para poder probarlo en el PC. */
class Cliente(private val url: String, private val llave: String) {

    sealed class Respuesta {
        data class Bien(val json: String) : Respuesta()
        /** seguir = vale la pena reintentar más tarde. */
        data class Mal(val codigo: String, val mensaje: String, val seguir: Boolean) : Respuesta()
    }

    /** Lo que piden las pantallas: ya viene armado, aquí solo se le agrega la llave. Devuelve la respuesta tal cual. */
    fun pasar(cuerpoSinLlave: String): String = try {
        pedir("{\"llave\":\"${JsonUtil.escapar(llave)}\"," + cuerpoSinLlave.trimStart().removePrefix("{"))
    } catch (e: IOException) {
        """{"ok":false,"error":"red","detalle":"No hay conexión con Órbita."}"""
    }

    /** datosJson es un objeto JSON ya armado con JsonUtil. conAvisos: el resumen trae también los avisos pendientes, en el mismo viaje. */
    fun llamar(accion: String, datosJson: String = "{}", conAvisos: Boolean = false): Respuesta {
        val cuerpo = "{\"llave\":\"${JsonUtil.escapar(llave)}\",\"accion\":\"$accion\",\"pedido\":\"${UUID.randomUUID()}\"${if (conAvisos) ",\"avisos\":true" else ""},\"datos\":$datosJson}"
        val texto = try {
            pedir(cuerpo)
        } catch (e: IOException) {
            return Respuesta.Mal("red", "Sin conexión con Órbita.", true)
        }
        if (Regex("""^\s*\{\s*"ok"\s*:\s*true""").containsMatchIn(texto)) return Respuesta.Bien(texto)
        val codigo = JsonUtil.leerCampoString(texto, "error") ?: "respuesta_rara"
        val mensaje = when (codigo) {
            "sin_acceso" -> "La llave de este celular ya no sirve."
            "accion_desconocida", "respuesta_rara" -> "El cerebro no está publicado o es una versión anterior."
            else -> JsonUtil.leerCampoString(texto, "detalle") ?: "Órbita no pudo hacerlo."
        }
        return Respuesta.Mal(codigo, mensaje, codigo !in RECHAZOS)
    }

    // Apps Script responde un POST con una redirección a googleusercontent.com, que se lee con GET.
    private fun pedir(cuerpo: String): String {
        val c = abrir(URL(url))
        try {
            c.requestMethod = "POST"
            c.doOutput = true
            c.setRequestProperty("Content-Type", "text/plain; charset=utf-8")
            c.outputStream.use { it.write(cuerpo.toByteArray(Charsets.UTF_8)) }
            if (c.responseCode !in 300..399) return leer(c)
            val destino = URL(URL(url), c.getHeaderField("Location") ?: throw IOException("redirección vacía"))
            if (!destinoValido(URL(url), destino)) throw IOException("redirección a otro sitio")
            val g = abrir(destino)
            try { return leer(g) } finally { g.disconnect() }
        } finally {
            c.disconnect()
        }
    }

    private fun abrir(u: URL) = (u.openConnection() as HttpURLConnection).apply {
        connectTimeout = 15_000
        readTimeout = 45_000
        instanceFollowRedirects = false
    }

    private fun leer(c: HttpURLConnection): String {
        if (c.responseCode >= 500) throw IOException("respondió ${c.responseCode}")
        return (if (c.responseCode >= 400) c.errorStream else c.inputStream)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
    }

    companion object {
        /** El cerebro ya dijo que no, y va a decir lo mismo si se repite. */
        private val RECHAZOS = setOf("cuenta", "falta_dato", "entreno", "no_permitido")
        private val URL_CEREBRO = Regex("""^https://script\.google\.com/macros/s/[\w-]+/exec$""")

        fun urlValida(url: String) = URL_CEREBRO.matches(url)

        fun destinoValido(origen: URL, destino: URL): Boolean =
            destino.host == origen.host || (destino.protocol == "https" && destino.host.endsWith(".googleusercontent.com"))

        fun avisoAEnviar(linea: String): String = JsonUtil.objeto(
            "huella" to JsonUtil.leerCampoString(linea, "huella"),
            "fecha" to JsonUtil.leerCampoString(linea, "fecha_cl"),
            "cuenta" to JsonUtil.leerCampoString(linea, "cuenta"),
            "tipo" to JsonUtil.leerCampoString(linea, "tipo"),
            "monto" to JsonUtil.leerCampoNumero(linea, "monto_clp")?.toLong(),
            "comercio" to JsonUtil.leerCampoString(linea, "comercio"),
            "titulo" to JsonUtil.leerCampoString(linea, "titulo"),
            "texto" to JsonUtil.leerCampoString(linea, "texto")
        )

        fun entrenoAEnviar(linea: String): String = JsonUtil.objeto(
            "huella" to JsonUtil.leerCampoString(linea, "huella"),
            "inicio" to JsonUtil.leerCampoString(linea, "inicio_cl"),
            "tipo" to JsonUtil.leerCampoString(linea, "tipo"),
            "min" to JsonUtil.leerCampoNumero(linea, "duracion_min")?.toLong(),
            "km" to JsonUtil.leerCampoNumero(linea, "distancia_km")
        )

        /** El cerebro dice "por_completar" también cuando el envío es repetido (se perdió la primera respuesta). */
        fun hayQuePreguntar(respuesta: String) = JsonUtil.leerCampoString(respuesta, "estado") == "por_completar"

        /** Si las pantallas anotaron cómo te sentiste y quedó guardado, de qué entreno era: su aviso ya sobra. */
        fun huellaAnotada(cuerpo: String, respuesta: String): String? =
            if (JsonUtil.leerCampoString(cuerpo, "accion") == "entreno_completar" && (JsonUtil.leerCampoBool(respuesta, "ok") || JsonUtil.leerCampoString(respuesta, "error") == "ya_registrado"))
                JsonUtil.leerCampoString(cuerpo, "huella") else null
    }
}
