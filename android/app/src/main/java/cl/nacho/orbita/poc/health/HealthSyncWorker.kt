package cl.nacho.orbita.poc.health

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

class HealthSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val res = HealthSyncManager.sincronizar(
            context = applicationContext,
            disparador = "worker_periodico",
            horasAtras = 48L
        )
        return if (res.ok) Result.success() else Result.retry()
    }
}
