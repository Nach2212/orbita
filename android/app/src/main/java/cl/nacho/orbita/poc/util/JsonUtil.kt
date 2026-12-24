package cl.nacho.orbita.poc.util

/**
 * Serializador JSON minimalista en Kotlin puro para que los tests JVM
 * corran sin depender de org.json de Android.
 */
object JsonUtil {
    private val ESCAPE = Regex("""\\(u[0-9a-fA-F]{4}|.)""")

    fun escapar(texto: String): String {
        val sb = StringBuilder(texto.length + 16)
        for (ch in texto) {
            when (ch) {
                '\\' -> sb.append("\\\\")
                '"' -> sb.append("\\\"")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                else -> {
                    if (ch.code < 0x20) {
                        sb.append(String.format("\\u%04x", ch.code))
                    } else {
                        sb.append(ch)
                    }
                }
            }
        }
        return sb.toString()
    }

    fun objeto(vararg campos: Pair<String, Any?>): String {
        val sb = StringBuilder("{")
        campos.forEachIndexed { idx, (clave, valor) ->
            if (idx > 0) sb.append(',')
            sb.append('"').append(escapar(clave)).append("\":")
            when (valor) {
                null -> sb.append("null")
                is Boolean, is Int, is Long, is Float, is Double -> sb.append(valor.toString())
                else -> sb.append('"').append(escapar(valor.toString())).append('"')
            }
        }
        sb.append('}')
        return sb.toString()
    }

    fun leerCampoNumero(lineaJson: String, clave: String): Double? =
        Regex(""""${Regex.escape(clave)}"\s*:\s*(-?\d+(?:\.\d+)?)""").find(lineaJson)?.groupValues?.get(1)?.toDoubleOrNull()

    fun leerCampoBool(lineaJson: String, clave: String): Boolean =
        Regex(""""${Regex.escape(clave)}"\s*:\s*true""").containsMatchIn(lineaJson)

    /** Extrae un campo string de una línea JSON simple (sin parser completo). */
    fun leerCampoString(lineaJson: String, clave: String): String? {
        val patron = Regex(""""${Regex.escape(clave)}"\s*:\s*"((?:[^"\\]|\\.)*)"""")
        val match = patron.find(lineaJson) ?: return null
        return match.groupValues[1]
            .replace(ESCAPE) { m ->
                when (val c = m.groupValues[1]) {
                    "n" -> "\n"
                    "r" -> "\r"
                    "t" -> "\t"
                    else -> if (c.length == 5) c.drop(1).toInt(16).toChar().toString() else c
                }
            }
    }
}
