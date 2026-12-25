package cl.nacho.orbita.poc.red

/**
 * Qué fue el entreno, al completarlo desde el aviso. Bici y natación son dos opciones: el cerebro los guarda en el grupo
 * "cardio" y el deporte va aparte. Misma regla que tiposDe y tipoElegido en js/datos.js.
 */
object TipoEntreno {
    private val BASE = listOf("trote" to "Trote", "bici" to "Bici", "nado" to "Natación", "fuerza" to "Calistenia o fuerza", "movilidad" to "Movilidad", "cerro" to "Cerro")
    private val NADO = Regex("nataci|\\bnad(o|ar)\\b|piscina", RegexOption.IGNORE_CASE)
    private val BICI = Regex("ciclismo|\\bbici", RegexOption.IGNORE_CASE)

    data class Envio(val grupo: String, val deporte: String?, val notas: String)

    /** "bici", "nado" o "" si el nombre no lo dice (o nombra los dos). */
    fun deporte(tipo: String): String {
        val n = NADO.containsMatchIn(tipo)
        val b = BICI.containsMatchIn(tipo)
        return if (n == b) "" else if (n) "nado" else "bici"
    }

    private fun clave(tipo: String, grupo: String) = if (grupo == "cardio") deporte(tipo).ifEmpty { "cardio" } else grupo

    /** Las opciones; elíptica o remo suman la suya, solo cuando el reloj dijo eso. */
    fun opciones(tipo: String, grupo: String): List<Pair<String, String>> =
        if (clave(tipo, grupo) == "cardio") BASE + ("cardio" to if (tipo.isBlank() || NADO.containsMatchIn(tipo)) "Otro cardio" else tipo) else BASE

    /** Lo que ya dijo el reloj, o null si hay que preguntar. */
    fun elegido(tipo: String, grupo: String): String? = clave(tipo, grupo).takeIf { c -> opciones(tipo, grupo).any { it.first == c } }

    fun envio(tipo: String, elegido: String, notas: String): Envio = when {
        elegido != "bici" && elegido != "nado" -> Envio(elegido, null, notas)
        deporte(tipo) == elegido -> Envio("cardio", elegido, notas)
        else -> Envio("cardio", elegido, listOf(if (elegido == "bici") "Bici." else "Nado.", notas).filter { it.isNotBlank() }.joinToString(" "))
    }
}
