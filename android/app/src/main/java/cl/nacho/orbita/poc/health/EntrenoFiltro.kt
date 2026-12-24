package cl.nacho.orbita.poc.health

import androidx.health.connect.client.records.ExerciseSessionRecord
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

    // Los nombres los interpreta el widget Entreno del PC (shared/entrenos.js): si cambias uno, cámbialo allá.
    fun nombreTipoEjercicio(codigo: Int): String = when (codigo) {
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "Running"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "Running (trotadora)"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "Caminata"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "Trekking"
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS -> "Calistenia"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "Fuerza"
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "Pesas"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "HIIT"
        ExerciseSessionRecord.EXERCISE_TYPE_BOOT_CAMP -> "Circuito"
        ExerciseSessionRecord.EXERCISE_TYPE_GYMNASTICS -> "Gimnasia"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "Ciclismo"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "Bicicleta estática"
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "Elíptica"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "Remo"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "Natación (piscina)"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "Natación (aguas abiertas)"
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "Movilidad / Elongación"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "Yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "Pilates"
        else -> "Otro ($codigo)"
    }

    /** La distancia de un trote puede llegar después que la sesión: se espera hasta 2 horas antes de guardarlo en cero. */
    fun esperarDistancia(tipo: String, km: Double, retrasoMin: Long): Boolean =
        tipo.startsWith("Running") && km <= 0.0 && retrasoMin < 120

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
