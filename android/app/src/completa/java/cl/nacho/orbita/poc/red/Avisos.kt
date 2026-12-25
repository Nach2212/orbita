package cl.nacho.orbita.poc.red

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import cl.nacho.orbita.poc.R
import cl.nacho.orbita.poc.util.JsonUtil

/** Notificaciones de la propia app. Con el teléfono bloqueado no muestran montos. */
object Avisos {
    private const val CANAL_BANCO = "banco"
    private const val CANAL_ENTRENO = "entreno"
    private const val ID_BANCO = 1
    const val ID_ENTRENO = 2

    /** "Café Central, $4.500 en Comida". Es silencioso: el banco ya sonó. */
    fun banco(context: Context, linea: String, categoria: String) {
        val monto = JsonUtil.leerCampoNumero(linea, "monto_clp")?.toLong()
        val que = JsonUtil.leerCampoString(linea, "comercio").orEmpty().ifBlank { if (JsonUtil.leerCampoString(linea, "cuenta") == "bice") "BICE" else "Mercado Pago" }
        val texto = que + (monto?.let { ", $" + String.format("%,d", it).replace(',', '.') } ?: "") + (if (categoria.isBlank()) "" else " en $categoria")
        mostrar(context, ID_BANCO, CANAL_BANCO, "Avisos del banco", NotificationManager.IMPORTANCE_LOW, "Por revisar en Órbita", texto,
            PendingIntent.getActivity(context, ID_BANCO, OrbitaActivity.abrir(context, "finanzas"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }

    fun quitarBanco(context: Context) = NotificationManagerCompat.from(context).cancel(ID_BANCO)

    fun entreno(context: Context, linea: String, grupo: String) {
        val km = JsonUtil.leerCampoNumero(linea, "distancia_km") ?: 0.0
        val min = JsonUtil.leerCampoNumero(linea, "duracion_min")?.toLong() ?: 0
        val detalle = listOfNotNull(JsonUtil.leerCampoString(linea, "tipo"), if (km > 0) "$km km".replace('.', ',') else null, "$min min").joinToString(", ")
        val abrir = Intent(context, CompletarActivity::class.java)
            .putExtra("huella", JsonUtil.leerCampoString(linea, "huella")).putExtra("detalle", detalle).putExtra("grupo", grupo)
            .putExtra("tipo", JsonUtil.leerCampoString(linea, "tipo").orEmpty())
        mostrar(context, ID_ENTRENO, CANAL_ENTRENO, "Entrenos", NotificationManager.IMPORTANCE_DEFAULT, "¿Cómo te sentiste?", detalle,
            PendingIntent.getActivity(context, ID_ENTRENO, abrir, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }

    private fun mostrar(context: Context, id: Int, canal: String, nombreCanal: String, importancia: Int, titulo: String, texto: String, alTocar: PendingIntent) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(canal, nombreCanal, importancia))
        val n = NotificationCompat.Builder(context, canal)
            .setSmallIcon(R.drawable.aviso)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(alTocar)
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(context).notify(id, n)
    }
}
