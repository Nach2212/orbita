package cl.nacho.orbita.poc.health

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object HealthSyncScheduler {
    private const val NOMBRE_TRABAJO = "orbita_poc_health_sync"

    fun programar(context: Context) {
        val solicitud = PeriodicWorkRequestBuilder<HealthSyncWorker>(
            15L,
            TimeUnit.MINUTES
        ).build()

        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            NOMBRE_TRABAJO,
            ExistingPeriodicWorkPolicy.UPDATE,
            solicitud
        )
    }
}
