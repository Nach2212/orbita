package cl.nacho.orbita.poc.health

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import cl.nacho.orbita.poc.red.Nube

class HealthSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val res = HealthSyncManager.sincronizar(
            context = applicationContext,
            disparador = "worker_periodico"     // lee desde la última lectura buena, mínimo 48 horas
        )
        if (!res.ok) Nube.enviarPendientes(applicationContext)   // el aire y la agenda no dependen de Health Connect
        return if (res.ok) Result.success() else Result.retry()
    }
}
