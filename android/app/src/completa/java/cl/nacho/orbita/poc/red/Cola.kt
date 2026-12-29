package cl.nacho.orbita.poc.red

import cl.nacho.orbita.poc.util.JsonUtil
import kotlinx.coroutines.CancellationException

/**
 * La fila de lo que falta mandar. Un envío con error no frena a los que vienen detrás: queda pendiente, pasa al final
 * y se vuelve a intentar en cada ronda. Nada se borra por fallar. Sin Android adentro, para poder probarla.
 */
object Cola {
    /** Desde aquí, el problema es de ese envío y no de la conexión. */
    const val VARIAS = 3
    /** Si fallan tantos en la misma ronda, algo pasa con el cerebro: el resto espera a la próxima. */
    private const val TOPE = 3

    /** Errores que le tocarían igual a cualquier envío: seguir no sirve. */
    private val DE_TODOS = setOf("red", "sin_acceso", "accion_desconocida", "respuesta_rara")
    private val PUEDEN_SER_DE_UNO = setOf("red", "respuesta_rara")

    class Resultado(val corte: Cliente.Respuesta.Mal?, val problemas: List<Int>)

    fun esDeTodos(r: Cliente.Respuesta.Mal) = r.codigo in DE_TODOS

    fun pendientes(lineas: List<String>, ya: Set<String>): List<Pair<String, String>> =
        lineas.mapNotNull { l -> JsonUtil.leerCampoString(l, "huella")?.let { it to l } }.filter { it.first !in ya }

    /**
     * enviar devuelve null si salió, o el error. Lo que el cerebro rechaza para siempre (seguir = false) se da por enviado, como antes.
     * corte: lo que para la ronda entera. problemas: cuántas veces ha fallado cada uno de los que quedaron pendientes en esta ronda.
     */
    fun mandar(
        pendientes: List<Pair<String, String>>, fallas: Map<String, Int>,
        enviar: (String) -> Cliente.Respuesta.Mal?, marcar: (String) -> Unit, anotar: (String, Int) -> Unit
    ): Resultado {
        val problemas = mutableListOf<Int>()
        for ((huella, linea) in pendientes.sortedBy { fallas[it.first] ?: 0 }) {
            val r = try { enviar(linea) } catch (e: CancellationException) { throw e } catch (e: Exception) {
                Cliente.Respuesta.Mal("app", "No se pudo mandar: ${e.javaClass.simpleName}", true)
            }
            val antes = fallas[huella] ?: 0
            if (r == null || !r.seguir) {
                marcar(huella)
                if (antes > 0) anotar(huella, 0)
                continue
            }
            anotar(huella, antes + 1)
            if (esDeTodos(r) && !(r.codigo in PUEDEN_SER_DE_UNO && antes >= VARIAS)) return Resultado(r, problemas)
            problemas += antes + 1
            if (problemas.size >= TOPE) break
        }
        return Resultado(null, problemas)
    }

    fun aviso(n: Int) = when (n) {
        0 -> ""
        1 -> "Un envío no ha podido salir. Se sigue intentando, y no frena a los demás."
        else -> "$n envíos no han podido salir. Se siguen intentando, y no frenan a los demás."
    }
}
