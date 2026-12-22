package cl.nacho.orbita.poc.util

/**
 * Serializador JSON minimalista en Kotlin puro para que los tests JVM
 * corran sin depender de org.json de Android.
 */
object JsonUtil {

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

    /** Extrae un campo string de una línea JSON simple (sin parser completo). */
    fun leerCampoString(lineaJson: String, clave: String): String? {
        val patron = Regex(""""${Regex.escape(clave)}"\s*:\s*"((?:[^"\\]|\\.)*)"""")
        val match = patron.find(lineaJson) ?: return null
        return match.groupValues[1]
            .replace("\\\"", "\"")
            .replace("\\n", "\n")
            .replace("\\\\", "\\")
    }
}
