package cl.nacho.orbita.poc

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import cl.nacho.orbita.poc.health.HealthSyncManager
import cl.nacho.orbita.poc.health.HealthSyncScheduler
import cl.nacho.orbita.poc.notificaciones.BancoNotificationListenerService
import cl.nacho.orbita.poc.red.Nube
import cl.nacho.orbita.poc.storage.ArchivoLocalStore
import cl.nacho.orbita.poc.storage.EntrenosEnDrive
import cl.nacho.orbita.poc.ui.Colores
import cl.nacho.orbita.poc.ui.Fila
import cl.nacho.orbita.poc.ui.Pantalla
import cl.nacho.orbita.poc.util.JsonUtil
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : AppCompatActivity() {

    private lateinit var store: ArchivoLocalStore
    private lateinit var drive: EntrenosEnDrive

    private lateinit var filaBateria: Fila
    private lateinit var filaHealth: Fila
    private lateinit var filaAvisos: Fila
    private lateinit var notaSamsung: TextView

    private lateinit var filaEntrenos: Fila
    private lateinit var filaOtrosOrigenes: Fila
    private lateinit var filaRevisiones: Fila
    private lateinit var filaUltimaSync: Fila
    private lateinit var txtErrorSync: TextView
    private lateinit var txtEntrenos: TextView
    private lateinit var btnSync: TextView
    private lateinit var txtResultadoSync: TextView
    private lateinit var filaDrive: Fila
    private lateinit var txtDrive: TextView

    private lateinit var filaMercadoPago: Fila
    private lateinit var filaBice: Fila
    private lateinit var filaClaves: Fila
    private lateinit var filaUltimoAviso: Fila
    private lateinit var txtAvisos: TextView

    private var refresco: Job? = null
    private lateinit var nube: () -> Unit

    private val requestHealthPermissions: ActivityResultLauncher<Set<String>> =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { otorgados ->
            // con los permisos recién dados se revisa al tiro: así no queda en pantalla el error de la revisión anterior
            if (otorgados.containsAll(HealthSyncManager.PERMISOS_BASE)) sincronizar() else actualizar()
            Nube.enviarPendientes(applicationContext)   // el sueño se lee al mandar a Órbita: así el aviso de permiso se borra al tiro
        }

    private val elegirArchivo = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) lifecycleScope.launch {
            withContext(Dispatchers.IO) { drive.elegir(uri); drive.copiar(store) }
            actualizar()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = ArchivoLocalStore(this)
        drive = EntrenosEnDrive(this)
        HealthSyncScheduler.programar(this)
        construirPantalla()
    }

    override fun onResume() {
        super.onResume()
        actualizar()
    }

    private fun construirPantalla() = Pantalla(this).run {
        titulo(getString(R.string.app_name))
        texto(Nube.NOTA, arriba = 4)
        nube = Nube.seccion(this@MainActivity, this)

        seccion("Permisos")
        filaBateria = fila("Batería sin restricciones") { pedirExencionBateria() }
        filaHealth = fila("Health Connect") { pedirPermisosHealthConnect() }
        filaAvisos = fila("Leer notificaciones") {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        notaSamsung = texto(
            "Si Samsung dice «Ajustes restringidos»: Ajustes, Aplicaciones, ${getString(R.string.app_name)}, " +
                "menú ⋮, Permitir ajustes restringidos."
        )

        seccion("Entrenos de Samsung Health")
        filaEntrenos = fila("Guardados")
        filaOtrosOrigenes = fila("Descartados de otras apps")
        filaRevisiones = fila("Revisiones automáticas y manuales")
        filaUltimaSync = fila("Última revisión")
        txtErrorSync = texto(color = Colores.aviso)
        txtEntrenos = texto()
        btnSync = accion(TEXTO_SYNC) { sincronizar() }
        txtResultadoSync = texto().apply { visibility = View.GONE }
        filaDrive = fila("Copiar entrenos al PC") { alternarDrive() }
        txtDrive = texto()

        seccion("Avisos del banco")
        filaMercadoPago = fila("Mercado Pago")
        filaBice = fila("Banco BICE")
        filaClaves = fila("Claves descartadas")
        filaUltimoAviso = fila("Último aviso")
        txtAvisos = texto()

        seccion("Archivos")
        texto(store.carpetaBase.absolutePath, 13f)
        accion("Exportar resumen") { exportarResumen() }

        mostrar()
    }

    private fun bateriaExenta(): Boolean {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        return pm.isIgnoringBatteryOptimizations(packageName)
    }

    private fun listenerActivo(): Boolean {
        val enabled = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: ""
        val comp = ComponentName(this, BancoNotificationListenerService::class.java).flattenToString()
        return enabled.contains(comp)
    }

    private fun pedirExencionBateria() {
        if (!bateriaExenta()) {
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(intent)
        } else {
            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        }
    }

    private fun pedirPermisosHealthConnect() {
        if (HealthConnectClient.getSdkStatus(this) == HealthConnectClient.SDK_AVAILABLE) {
            val client = HealthConnectClient.getOrCreate(this)
            requestHealthPermissions.launch(HealthSyncManager.permisosARequerir(client))
        } else {
            actualizar() // la fila ya explica qué pasa con Health Connect
        }
    }

    private fun sincronizar() {
        btnSync.isEnabled = false
        btnSync.text = "Buscando entrenos…"
        lifecycleScope.launch {
            val res = withContext(Dispatchers.IO) {
                HealthSyncManager.sincronizar(
                    context = applicationContext,
                    disparador = "manual_7d",
                    horasAtras = 24L * 7L
                )
            }
            btnSync.isEnabled = true
            btnSync.text = TEXTO_SYNC
            txtResultadoSync.mostrarSi(
                if (res.ok) "Listo: ${res.samsungNuevos} nuevos, ${res.descartadosNuevos} de otras apps." else ""
            )
            actualizar()
        }
    }

    /** Lee los archivos fuera del hilo de la pantalla y después pinta. */
    private fun actualizar() {
        refresco?.cancel()
        refresco = lifecycleScope.launch {
            pintarPermisos()
            val (stats, entrenos, avisos) = withContext(Dispatchers.IO) {
                Triple(
                    store.estadisticas(),
                    store.leerLineas(store.archivoEntrenos).takeLast(5).reversed(),
                    store.leerLineas(store.archivoNotificaciones).takeLast(5).reversed()
                )
            }
            pintarEntrenos(stats, entrenos)
            pintarDrive()
            pintarAvisos(stats, avisos)
            nube()
        }
    }

    private suspend fun pintarPermisos() {
        val bateria = bateriaExenta()
        filaBateria.poner(if (bateria) "Listo" else "Falta activar", aviso = !bateria)

        val avisos = listenerActivo()
        filaAvisos.poner(if (avisos) "Listo" else "Falta activar", aviso = !avisos)
        notaSamsung.visibility = if (avisos) View.GONE else View.VISIBLE

        val hc = HealthSyncManager.estadoPermisos(this)
        val hcListo = hc.disponible && hc.faltantes.isEmpty()
        filaHealth.poner(if (hcListo) "Listo" else hc.mensaje, aviso = !hcListo)
    }

    private fun pintarEntrenos(stats: ArchivoLocalStore.Estadisticas, ultimos: List<String>) {
        filaEntrenos.poner("${stats.totalEntrenosSamsung}")
        filaOtrosOrigenes.poner("${stats.totalEntrenosDescartados}")
        filaRevisiones.poner("${stats.totalWorkerEjecuciones}")
        filaUltimaSync.poner(fechaCorta(store.ultimaSyncHc()))
        txtErrorSync.mostrarSi(store.ultimoErrorHc())
        txtEntrenos.text = if (ultimos.isEmpty()) {
            "Todavía no hay entrenos guardados."
        } else {
            ultimos.joinToString("\n") { linea ->
                val tipo = JsonUtil.leerCampoString(linea, "tipo") ?: "sin tipo"
                val inicio = fechaCorta(JsonUtil.leerCampoString(linea, "inicio_cl") ?: "sin fecha")
                "$inicio  $tipo"
            }
        }
    }

    /** Sin elegir archivo no se copia nada. Al elegirlo, la app de Drive lo sube y el widget del PC lo lee. */
    private fun alternarDrive() {
        if (!drive.activo()) {
            elegirArchivo.launch(EntrenosEnDrive.NOMBRE)
            return
        }
        AlertDialog.Builder(this)
            .setMessage("¿Dejar de copiar tus entrenos? El archivo que ya está en Drive no se borra.")
            .setPositiveButton("Dejar de copiar") { _, _ -> drive.apagar(); actualizar() }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun pintarDrive() {
        val error = drive.error()
        filaDrive.poner(if (error.isNotBlank()) "Con error" else if (drive.activo()) "Listo" else "Apagado", aviso = error.isNotBlank())
        txtDrive.text = when {
            error.isNotBlank() -> error
            !drive.activo() -> "Toca y guarda el archivo en tu Drive, en Nexo / Sistema. Solo lleva entrenos."
            drive.ultimaCopia().isBlank() -> "Se copia cuando haya un entreno."
            else -> "Última copia: ${fechaCorta(drive.ultimaCopia())}"
        }
    }

    private fun pintarAvisos(stats: ArchivoLocalStore.Estadisticas, ultimos: List<String>) {
        filaMercadoPago.poner(conMonto(stats.mpConMonto, stats.totalMp))
        filaBice.poner(conMonto(stats.biceConMonto, stats.totalBice))
        filaClaves.poner("${stats.otpsDescartados}")
        filaUltimoAviso.poner(fechaCorta(store.ultimaNotifBanco()))
        txtAvisos.text = if (ultimos.isEmpty()) {
            "Todavía no llegan avisos."
        } else {
            ultimos.joinToString("\n") { linea ->
                val cuenta = if (JsonUtil.leerCampoString(linea, "cuenta") == "bice") "BICE" else "Mercado Pago"
                val texto = JsonUtil.leerCampoString(linea, "texto")?.take(50) ?: ""
                "$cuenta: $texto"
            }
        }
    }

    private fun exportarResumen() {
        lifecycleScope.launch {
            val resumen = withContext(Dispatchers.IO) { store.generarResumenTexto() }
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", resumen)
            val share = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, "Órbita PoC · Resumen Fase 0")
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(share, "Exportar resumen"))
        }
    }

    private fun conMonto(con: Int, total: Int): String =
        if (total == 0) "Sin avisos" else "$con de $total con monto (${con * 100 / total}%)"

    /** "2026-12-21T15:30:10-03:00" queda como "21-12 15:30"; otro texto pasa igual. */
    private fun fechaCorta(iso: String): String =
        Regex("""^\d{4}-(\d\d)-(\d\d)T(\d\d:\d\d)""").find(iso)
            ?.let { "${it.groupValues[2]}-${it.groupValues[1]} ${it.groupValues[3]}" } ?: iso

    private fun TextView.mostrarSi(contenido: String) {
        text = contenido
        visibility = if (contenido.isBlank()) View.GONE else View.VISIBLE
    }

    private companion object {
        const val TEXTO_SYNC = "Buscar entrenos de los últimos 7 días"
    }
}
