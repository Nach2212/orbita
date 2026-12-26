package cl.nacho.orbita.poc.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import cl.nacho.orbita.poc.red.Nube
import cl.nacho.orbita.poc.storage.ArchivoLocalStore
import cl.nacho.orbita.poc.storage.EntrenosEnDrive
import cl.nacho.orbita.poc.util.EstadoSalud
import cl.nacho.orbita.poc.util.JsonUtil
import cl.nacho.orbita.poc.util.TiempoChile
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.CancellationException

/**
 * Lee sesiones de ejercicio desde Health Connect filtrando exclusivamente
 * las originadas por Samsung Health y guardándolas en archivos locales.
 */
object HealthSyncManager {

    val PERMISOS_BASE: Set<String> = setOf(
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(DistanceRecord::class)
    )

    val PERMISO_SUENO: String = HealthPermission.getReadPermission(androidx.health.connect.client.records.SleepSessionRecord::class)
    val PERMISO_PULSO: String = HealthPermission.getReadPermission(HeartRateRecord::class)
    val PERMISO_REPOSO: String = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
    val PERMISO_PASOS: String = HealthPermission.getReadPermission(StepsRecord::class)

    data class EstadoHealthConnect(
        val disponible: Boolean,
        val mensaje: String,
        val otorgados: Set<String>,
        val requeridos: Set<String>,
        val faltantes: Set<String>
    )

    data class ResultadoSync(
        val ok: Boolean,
        val samsungNuevos: Int,
        val descartadosNuevos: Int,
        val mensaje: String
    )

    fun permisosARequerir(client: HealthConnectClient): Set<String> {
        val extras = mutableSetOf<String>()
        if (client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
        ) {
            extras.add(HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND)
        }
        if (client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
        ) {
            extras.add(HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY)
        }
        // sueño: opcional, para el plan de entreno. Si no lo das, los entrenos siguen igual.
        extras.add(PERMISO_SUENO)
        // pulso y pasos: opcionales, solo para la pestaña Salud. No salen del celular.
        extras += listOf(PERMISO_PULSO, PERMISO_REPOSO, PERMISO_PASOS)
        return PERMISOS_BASE + extras
    }

    suspend fun estadoPermisos(context: Context): EstadoHealthConnect {
        val sdkStatus = HealthConnectClient.getSdkStatus(context)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            val msg = if (sdkStatus == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                "Health Connect requiere actualización"
            } else {
                "Health Connect no disponible en este equipo"
            }
            return EstadoHealthConnect(false, msg, emptySet(), PERMISOS_BASE, PERMISOS_BASE)
        }

        val client = HealthConnectClient.getOrCreate(context)
        val requeridos = permisosARequerir(client)
        val otorgados = client.permissionController.getGrantedPermissions()
        val faltantes = requeridos - otorgados
        val msg = if (faltantes.isEmpty()) "Todos los permisos otorgados" else "Falta: " + faltantes.map { nombrePermiso(it) }.sorted().joinToString(", ")
        return EstadoHealthConnect(true, msg, otorgados, requeridos, faltantes)
    }

    fun nombrePermiso(p: String): String = when (p) {
        HealthPermission.getReadPermission(ExerciseSessionRecord::class) -> "Ejercicio"
        HealthPermission.getReadPermission(DistanceRecord::class) -> "Distancia"
        PERMISO_SUENO -> "Sueño"
        PERMISO_PULSO -> "Pulso"
        PERMISO_REPOSO -> "Pulso en reposo"
        PERMISO_PASOS -> "Pasos"
        HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND -> "segundo plano"
        HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY -> "historial"
        else -> p.substringAfterLast('.')
    }

    suspend fun sincronizar(
        context: Context,
        disparador: String,
        horasAtras: Long? = null
    ): ResultadoSync {
        val store = ArchivoLocalStore(context)
        val ahora = Instant.now()
        // se pone al día desde la última lectura buena: si el celular durmió la app tres días, lee esos tres días
        val ventana = EstadoSalud.ventanaHoras(EstadoSalud.ejercicioUltimaOk(context), ahora.toEpochMilli(), minHoras = 48L)
        val inicio = ahora.minus(maxOf(horasAtras ?: 0L, ventana), ChronoUnit.HOURS)

        return try {
            val sdkStatus = HealthConnectClient.getSdkStatus(context)
            if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
                val msg = if (sdkStatus == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
                    "Health Connect pide actualizarse. Ábrelo desde Play Store y actualízalo."
                else "Health Connect no está disponible en este celular ($sdkStatus)."
                registrarLog(store, disparador, 0, 0, false, msg)
                store.registrarSyncHc(false, msg)
                EstadoSalud.ejercicioMal(context, msg)
                return ResultadoSync(false, 0, 0, msg)
            }

            val client = HealthConnectClient.getOrCreate(context)
            val otorgados = client.permissionController.getGrantedPermissions()
            if (!otorgados.containsAll(PERMISOS_BASE)) {
                val msg = "Falta el permiso de Ejercicio o Distancia en Health Connect. Ajustes de Órbita, toca Health Connect y actívalos."
                registrarLog(store, disparador, 0, 0, false, msg)
                store.registrarSyncHc(false, msg)
                EstadoSalud.ejercicioMal(context, msg)
                return ResultadoSync(false, 0, 0, msg)
            }

            val request = ReadRecordsRequest(
                recordType = ExerciseSessionRecord::class,
                timeRangeFilter = TimeRangeFilter.between(inicio, ahora)
            )
            val response = client.readRecords(request)

            var samsungNuevos = 0
            var descartadosNuevos = 0

            for (session in response.records) {
                val origen = session.metadata.dataOrigin.packageName
                val duracionSeg = Duration.between(session.startTime, session.endTime).seconds.coerceAtLeast(0L)
                val huella = EntrenoFiltro.huellaEntreno(origen, session.startTime.epochSecond, duracionSeg)
                val tipo = EntrenoFiltro.nombreTipoEjercicio(session.exerciseType)

                if (EntrenoFiltro.esSamsungHealth(origen)) {
                    var distanciaKm = 0.0
                    if (session.endTime.isAfter(session.startTime)) {
                        val agg = client.aggregate(
                            AggregateRequest(
                                metrics = setOf(DistanceRecord.DISTANCE_TOTAL),
                                timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime),
                                dataOriginFilter = setOf(DataOrigin(EntrenoFiltro.ORIGEN_SAMSUNG_HEALTH))
                            )
                        )
                        distanciaKm = (agg[DistanceRecord.DISTANCE_TOTAL]?.inMeters ?: 0.0) / 1000.0
                    }

                    if (EntrenoFiltro.esperarDistancia(tipo, distanciaKm, TiempoChile.minutosEntre(session.endTime, ahora))) continue

                    val capturado = EntrenoFiltro.EntrenoCapturado(
                        huella = huella,
                        origen = origen,
                        tipo = tipo,
                        titulo = session.title ?: "",
                        inicioCl = TiempoChile.instantAIso(session.startTime),
                        finCl = TiempoChile.instantAIso(session.endTime),
                        duracionMin = duracionSeg / 60L,
                        distanciaKm = distanciaKm,
                        capturadoCl = TiempoChile.instantAIso(ahora),
                        retrasoMin = TiempoChile.minutosEntre(session.endTime, ahora)
                    )
                    if (store.guardarSiNoExistePorHuella(store.archivoEntrenos, huella, capturado.aJson())) {
                        samsungNuevos++
                    }
                } else {
                    val lineaDescarte = JsonUtil.objeto(
                        "huella" to huella,
                        "origen" to origen,
                        "tipo" to tipo,
                        "inicio_cl" to TiempoChile.instantAIso(session.startTime),
                        "capturado_cl" to TiempoChile.instantAIso(ahora)
                    )
                    if (store.guardarSiNoExistePorHuella(store.archivoDescartados, huella, lineaDescarte)) {
                        descartadosNuevos++
                    }
                }
            }

            val msg = "OK: +$samsungNuevos Samsung Health, +$descartadosNuevos descartados (de ${response.records.size} leídos)"
            registrarLog(store, disparador, samsungNuevos, descartadosNuevos, true, "")
            store.registrarSyncHc(true, msg)
            EstadoSalud.ejercicioOk(context, ahora)
            EntrenosEnDrive(context).copiar(store)
            Nube.enviarPendientes(context)
            ResultadoSync(true, samsungNuevos, descartadosNuevos, msg)
        } catch (se: SecurityException) {
            val msg = "Health Connect no dejó leer en segundo plano. En Health Connect, Permisos de apps, esta app: activa Leer datos en segundo plano."
            registrarLog(store, disparador, 0, 0, false, msg + " (${se.message})")
            store.registrarSyncHc(false, msg)
            EstadoSalud.ejercicioMal(context, msg)
            ResultadoSync(false, 0, 0, msg)
        } catch (e: CancellationException) {
            throw e                                                   // se cerró la pantalla o Android paró el trabajo: no es un error
        } catch (e: Exception) {
            val msg = "Error sync HC: ${e.javaClass.simpleName}: ${e.message}"
            registrarLog(store, disparador, 0, 0, false, msg)
            store.registrarSyncHc(false, msg)
            EstadoSalud.ejercicioMal(context, msg)
            ResultadoSync(false, 0, 0, msg)
        }
    }

    private fun registrarLog(
        store: ArchivoLocalStore,
        disparador: String,
        samsungNuevos: Int,
        descartadosNuevos: Int,
        ok: Boolean,
        error: String
    ) {
        val linea = JsonUtil.objeto(
            "fecha_cl" to TiempoChile.ahoraIso(),
            "disparador" to disparador,
            "samsung_nuevos" to samsungNuevos,
            "descartados_nuevos" to descartadosNuevos,
            "ok" to ok,
            "error" to error
        )
        store.agregarLinea(store.archivoWorkerLog, linea)
    }
}
