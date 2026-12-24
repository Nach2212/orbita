package cl.nacho.orbita.poc.notificaciones

import android.app.Notification
import android.content.ComponentName
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import cl.nacho.orbita.poc.red.Nube
import cl.nacho.orbita.poc.storage.ArchivoLocalStore
import java.time.Instant

/**
 * Servicio que escucha únicamente notificaciones de Mercado Pago y Banco BICE.
 * Guarda el resultado sanitizado en notificaciones_banco.jsonl y descarta OTPs.
 */
class BancoNotificationListenerService : NotificationListenerService() {

    private val store by lazy { ArchivoLocalStore(applicationContext) }

    // Android a veces suelta el servicio (tras actualizar la app, por ejemplo): se pide de vuelta
    override fun onListenerDisconnected() {
        requestRebind(ComponentName(this, BancoNotificationListenerService::class.java))
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val notif = sbn.notification ?: return

        // Ignora resúmenes agrupados para evitar duplicados o textos genéricos ("3 mensajes")
        if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val paquete = sbn.packageName ?: return
        if (NotificacionParser.cuentaDePaquete(paquete) == null) return

        val extras = notif.extras ?: return
        val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
        val textoCorto = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
        val textoLargo = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
        val subTexto = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim() ?: ""

        val cuerpoPrincipal = if (textoLargo.length >= textoCorto.length && textoLargo.isNotBlank()) {
            textoLargo
        } else {
            textoCorto
        }
        val textoFinal = listOf(cuerpoPrincipal, subTexto)
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString(" · ")

        val instante = Instant.ofEpochMilli(sbn.postTime)
        when (val res = NotificacionParser.procesar(paquete, titulo, textoFinal, instante)) {
            NotificacionParser.ResultadoNotificacion.Ignorada -> Unit
            NotificacionParser.ResultadoNotificacion.DescartadaSensible -> {
                store.incrementarOtpsDescartados()
            }
            is NotificacionParser.ResultadoNotificacion.Capturada -> {
                if (store.guardarSiNoExistePorHuella(store.archivoNotificaciones, res.huella, res.aJson())) Nube.enviarPendientes(applicationContext)
                store.registrarNotifBanco()
            }
        }
    }
}
