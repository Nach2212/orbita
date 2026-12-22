package cl.nacho.orbita.poc

import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.ActivityResultLauncher
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import cl.nacho.orbita.poc.health.HealthSyncManager
import cl.nacho.orbita.poc.health.HealthSyncScheduler
import cl.nacho.orbita.poc.notificaciones.BancoNotificationListenerService
import cl.nacho.orbita.poc.storage.ArchivoLocalStore
import cl.nacho.orbita.poc.util.JsonUtil
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {

    private lateinit var store: ArchivoLocalStore
    private lateinit var txtPermisos: TextView
    private lateinit var txtPrueba1: TextView
    private lateinit var txtPrueba2: TextView
    private lateinit var txtArchivos: TextView
    private lateinit var btnSyncHc: Button

    private val requestHealthPermissions: ActivityResultLauncher<Set<String>> =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
            actualizarUI()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = ArchivoLocalStore(this)
        HealthSyncScheduler.programar(this)

        construirUI()
        actualizarUI()
    }

    override fun onResume() {
        super.onResume()
        actualizarUI()
    }

    private fun construirUI() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#090D16"))
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(36, 48, 36, 64)
        }

        // Banner superior
        root.addView(TextView(this).apply {
            text = "Órbita PoC · Fase 0"
            textSize = 22f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#22D3EE"))
        })
        root.addView(TextView(this).apply {
            text = "100% local, sin internet. No escribe en planillas.\n"
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
        })

        // 1. Permisos y batería
        val card1 = crearTarjeta(root, "1. Permisos y batería")
        txtPermisos = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#E2E8F0"))
        }
        card1.addView(txtPermisos)
        card1.addView(crearBoton("Exclusión de batería (Sin restricciones)") {
            pedirExencionBateria()
        })
        card1.addView(crearBoton("Permisos Health Connect") {
            pedirPermisosHealthConnect()
        })
        card1.addView(crearBoton("Acceso a notificaciones (MP / BICE)") {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        })
        card1.addView(TextView(this).apply {
            text = "Nota Samsung: si aparece 'Ajustes restringidos', ve a Ajustes → Aplicaciones → Órbita PoC → ⋮ → Permitir ajustes restringidos."
            textSize = 11.5f
            setTextColor(Color.parseColor("#FBBF24"))
            setPadding(0, 12, 0, 0)
        })

        // 2. Prueba 1: Health Connect
        val card2 = crearTarjeta(root, "2. Prueba 1 · Health Connect")
        txtPrueba1 = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#E2E8F0"))
        }
        card2.addView(txtPrueba1)
        btnSyncHc = crearBoton("Probar Health Connect ahora (7 días)") {
            ejecutarSyncManual()
        }
        card2.addView(btnSyncHc)

        // 3. Prueba 2: Notificaciones MP y BICE
        val card3 = crearTarjeta(root, "3. Prueba 2 · Notificaciones MP y BICE")
        txtPrueba2 = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#E2E8F0"))
        }
        card3.addView(txtPrueba2)

        // 4. Archivos locales
        val card4 = crearTarjeta(root, "4. Archivos locales")
        txtArchivos = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#CBD5E1"))
        }
        card4.addView(txtArchivos)
        card4.addView(crearBoton("Actualizar") { actualizarUI() })
        card4.addView(crearBoton("Exportar resumen y logs") { exportarResumen() })

        scroll.addView(root)
        setContentView(scroll)
    }

    private fun crearTarjeta(padre: LinearLayout, titulo: String): LinearLayout {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#111827"))
            setPadding(28, 24, 28, 24)
            val lp = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 24 }
            layoutParams = lp
        }
        card.addView(TextView(this).apply {
            text = titulo
            textSize = 16f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#38BDF8"))
            setPadding(0, 0, 0, 12)
        })
        padre.addView(card)
        return card
    }

    private fun crearBoton(texto: String, accion: () -> Unit): Button = Button(this).apply {
        text = texto
        isAllCaps = false
        setBackgroundColor(Color.parseColor("#1E293B"))
        setTextColor(Color.parseColor("#F8FAFC"))
        val lp = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = 12 }
        layoutParams = lp
        setOnClickListener { accion() }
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
        lifecycleScope.launch {
            val status = HealthConnectClient.getSdkStatus(this@MainActivity)
            if (status == HealthConnectClient.SDK_AVAILABLE) {
                val client = HealthConnectClient.getOrCreate(this@MainActivity)
                requestHealthPermissions.launch(HealthSyncManager.permisosARequerir(client))
            } else {
                txtPermisos.text = "Health Connect no disponible (código $status)"
            }
        }
    }

    private fun ejecutarSyncManual() {
        btnSyncHc.isEnabled = false
        btnSyncHc.text = "Sincronizando..."
        lifecycleScope.launch {
            val res = HealthSyncManager.sincronizar(
                context = this@MainActivity,
                disparador = "manual_7d",
                horasAtras = 24L * 7L
            )
            btnSyncHc.isEnabled = true
            btnSyncHc.text = "Probar Health Connect ahora (7 días)"
            actualizarUI(res.mensaje)
        }
    }

    private fun actualizarUI(notaHc: String? = null) {
        lifecycleScope.launch {
            val hc = HealthSyncManager.estadoPermisos(this@MainActivity)
            val bat = if (bateriaExenta()) "OK (Sin restricciones)" else "PENDIENTE"
            val notif = if (listenerActivo()) "ACTIVO" else "PENDIENTE"
            val hcTxt = if (hc.disponible && hc.faltantes.isEmpty()) "OK (${hc.otorgados.size} permisos)" else hc.mensaje

            txtPermisos.text = buildString {
                appendLine("• Batería: $bat")
                appendLine("• Health Connect: $hcTxt")
                append("• Notificaciones: $notif")
            }

            val stats = store.estadisticas()
            val ultimosEntrenos = store.leerLineas(store.archivoEntrenos).takeLast(5).reversed()
            txtPrueba1.text = buildString {
                appendLine("• Samsung Health guardados: ${stats.totalEntrenosSamsung}")
                appendLine("• Descartados (Strava/otros): ${stats.totalEntrenosDescartados}")
                appendLine("• Ejecuciones worker: ${stats.totalWorkerEjecuciones}")
                appendLine("• Última sync: ${store.ultimaSyncHc()}")
                if (store.ultimoErrorHc().isNotBlank()) appendLine("• Último error: ${store.ultimoErrorHc()}")
                if (!notaHc.isNullOrBlank()) appendLine("• Última prueba: $notaHc")
                appendLine("\nÚltimos 5 entrenos Samsung:")
                if (ultimosEntrenos.isEmpty()) {
                    append("  (sin registros aún)")
                } else {
                    ultimosEntrenos.forEach { linea ->
                        val tipo = JsonUtil.leerCampoString(linea, "tipo") ?: "?"
                        val inicio = JsonUtil.leerCampoString(linea, "inicio_cl")?.take(16) ?: "?"
                        appendLine("  - $inicio · $tipo")
                    }
                }
            }

            val pctMp = if (stats.totalMp > 0) "${stats.mpConMonto * 100 / stats.totalMp}%" else "—"
            val pctBice = if (stats.totalBice > 0) "${stats.biceConMonto * 100 / stats.totalBice}%" else "—"
            val ultimasNotifs = store.leerLineas(store.archivoNotificaciones).takeLast(5).reversed()
            txtPrueba2.text = buildString {
                appendLine("• Mercado Pago: ${stats.mpConMonto}/${stats.totalMp} con monto ($pctMp)")
                appendLine("• Banco BICE: ${stats.biceConMonto}/${stats.totalBice} con monto ($pctBice)")
                appendLine("• OTPs/claves descartadas: ${stats.otpsDescartados}")
                appendLine("• Última notif: ${store.ultimaNotifBanco()}")
                appendLine("\nÚltimas 5 notificaciones:")
                if (ultimasNotifs.isEmpty()) {
                    append("  (sin registros aún)")
                } else {
                    ultimasNotifs.forEach { linea ->
                        val cuenta = JsonUtil.leerCampoString(linea, "cuenta") ?: "?"
                        val tipo = JsonUtil.leerCampoString(linea, "tipo") ?: "?"
                        val texto = JsonUtil.leerCampoString(linea, "texto")?.take(50) ?: ""
                        appendLine("  - [$cuenta/$tipo] $texto")
                    }
                }
            }

            txtArchivos.text = buildString {
                appendLine("Ruta: ${store.carpetaBase.absolutePath}")
                appendLine("• entrenos_hc.jsonl (${stats.totalEntrenosSamsung} líneas)")
                appendLine("• entrenos_descartados.jsonl (${stats.totalEntrenosDescartados} líneas)")
                appendLine("• worker_log.jsonl (${stats.totalWorkerEjecuciones} líneas)")
                append("• notificaciones_banco.jsonl (${stats.totalMp + stats.totalBice} líneas)")
            }
        }
    }

    private fun exportarResumen() {
        val resumen = store.generarResumenTexto()
        val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", resumen)
        val share = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "Órbita PoC · Resumen Fase 0")
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(Intent.createChooser(share, "Exportar resumen Fase 0"))
    }
}
