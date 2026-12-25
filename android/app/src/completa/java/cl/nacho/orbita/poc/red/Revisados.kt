package cl.nacho.orbita.poc.red

import android.content.Context
import cl.nacho.orbita.poc.util.JsonUtil

/** Los últimos avisos del banco que se confirmaron o descartaron desde la notificación (huella y hora), para la pantalla de Finanzas. */
object Revisados {
    private const val MAXIMO = 20
    private fun prefs(c: Context) = c.getSharedPreferences("orbita_revisados", Context.MODE_PRIVATE)

    fun poner(c: Context, huella: String, ahora: Long = System.currentTimeMillis()) {
        if (huella.isNotBlank()) prefs(c).edit().putString("lista", con(prefs(c).getString("lista", "").orEmpty(), huella, ahora)).apply()
    }

    fun quitar(c: Context, huella: String) {
        prefs(c).edit().putString("lista", sin(prefs(c).getString("lista", "").orEmpty(), huella)).apply()
    }

    fun json(c: Context): String = comoJson(prefs(c).getString("lista", "").orEmpty())

    // una línea por aviso: hora<TAB>huella
    fun sin(lista: String, huella: String): String = lista.lines().filter { it.contains('\t') && it.substringAfter('\t') != limpia(huella) }.joinToString("\n")
    fun con(lista: String, huella: String, ahora: Long): String =
        (sin(lista, huella).lines().filter { it.isNotEmpty() } + "$ahora\t${limpia(huella)}").takeLast(MAXIMO).joinToString("\n")
    fun comoJson(lista: String): String = lista.lines().filter { it.contains('\t') }
        .joinToString(",", "[", "]") { "{\"t\":${it.substringBefore('\t').toLongOrNull() ?: 0L},\"huella\":\"${JsonUtil.escapar(it.substringAfter('\t'))}\"}" }

    private fun limpia(h: String) = h.replace('\n', ' ').replace('\t', ' ')
}
