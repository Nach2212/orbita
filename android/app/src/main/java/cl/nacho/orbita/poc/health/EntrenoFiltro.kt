package cl.nacho.orbita.poc.health

import cl.nacho.orbita.poc.util.JsonUtil
import java.util.Locale

/**
 * Lógica pura de filtrado, deduplicación y mapeo de entrenos de Health Connect.
 * Solo acepta origen Samsung Health; descarta Strava y otros para evitar duplicados.
 */
object EntrenoFiltro {
    const val ORIGEN_SAMSUNG_HEALTH = "com.sec.android.app.shealth"

    fun esSamsungHealth(paquete: String): Boolean = paquete == ORIGEN_SAMSUNG_HEALTH

    fun huellaEntreno(origen: String, inicioEpochSeg: Long, duracionSeg: Long): String =
        "$origen|$inicioEpochSeg|$duracionSeg"

    fun nombreTipoEjercicio(codigo: Int): String = when (codigo) {
        56 -> "Running"
        57 -> "Running (trotadora)"
        79 -> "Caminata"
        37 -> "Trekking"
        10 -> "Calistenia"
        70 -> "Fuerza"
        81 -> "Pesas"
        8 -> "Ciclismo"
        74 -> "Natación (piscina)"
        73 -> "Natación (aguas abiertas)"
        71 -> "Movilidad / Elongación"
        else -> "Otro ($codigo)"
    }

    data class EntrenoCapturado(
        val huella: String,
        val origen: String,
        val tipo: String,
        val titulo: String,
        val inicioCl: String,
        val finCl: String,
        val duracionMin: Long,
        val distanciaKm: Double,
        val capturadoCl: String,
        val retrasoMin: Long
    ) {
        fun aJson(): String = JsonUtil.objeto(
            "huella" to huella,
            "origen" to origen,
            "tipo" to tipo,
            "titulo" to titulo,
            "inicio_cl" to inicioCl,
            "fin_cl" to finCl,
            "duracion_min" to duracionMin,
            "distancia_km" to String.format(Locale.US, "%.2f", distanciaKm).toDouble(),
            "capturado_cl" to capturadoCl,
            "retraso_min" to retrasoMin
        )
    }
}
