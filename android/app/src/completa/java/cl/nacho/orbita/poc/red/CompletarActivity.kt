package cl.nacho.orbita.poc.red

import android.os.Bundle
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import cl.nacho.orbita.poc.ui.Colores
import cl.nacho.orbita.poc.ui.Pantalla
import cl.nacho.orbita.poc.util.JsonUtil
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Lo único que el reloj no sabe: esfuerzo, dolor y dónde. Al guardar, pasa a Registro fisico. */
class CompletarActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val huella = intent.getStringExtra("huella") ?: return finish()
        val grupo = intent.getStringExtra("grupo").orEmpty()
        // un aviso que dejó la versión anterior no trae el tipo: es lo primero del detalle
        val delReloj = intent.getStringExtra("tipo") ?: intent.getStringExtra("detalle").orEmpty().substringBefore(",")
        val elegido = TipoEntreno.elegido(delReloj, grupo)

        Pantalla(this).run {
            titulo("¿Cómo te sentiste?")
            texto(intent.getStringExtra("detalle").orEmpty(), 15f, arriba = 4)
            if (elegido == null) texto("El reloj no dijo qué fue. Calistenia va en «Calistenia o fuerza» y se anota así en Registro fisico.", arriba = 4)
            val tipo = elegir("Tipo", TipoEntreno.opciones(delReloj, grupo), elegido)
            val rpe = elegir("Esfuerzo, de 1 a 10", (1..10).map { "$it" to "$it" })
            val dolor = elegir("Dolor, de 0 a 10", (0..10).map { "$it" to "$it" })
            val zona = elegir("Dónde", ZONAS.map { it to it }, "Ninguna")
            val notas = campo("Notas (opcional)")
            val error = texto(color = Colores.aviso)
            lateinit var guardar: TextView
            guardar = accion("Registrar") {
                val falta = when {
                    tipo() == null -> "Elige el tipo."
                    rpe() == null -> "Elige el esfuerzo."
                    dolor() == null -> "Elige el dolor. Si no hubo, es 0."
                    else -> null
                }
                if (falta != null) {
                    error.text = falta
                    return@accion
                }
                val envio = TipoEntreno.envio(delReloj, tipo()!!, notas.text.toString().trim())
                val datos = JsonUtil.objeto("huella" to huella, "grupo" to envio.grupo, "deporte" to envio.deporte.orEmpty(), "rpe" to rpe()!!.toInt(), "dolor" to dolor()!!.toInt(), "zona" to zona(), "notas" to envio.notas)
                guardar.isEnabled = false
                error.text = "Guardando…"
                lifecycleScope.launch {
                    val r = withContext(Dispatchers.IO) { Conexion(applicationContext).cliente()?.llamar("entreno_completar", datos) }
                    // "ya_registrado": lo anotaste antes por otro lado, no hay nada más que hacer
                    if (r is Cliente.Respuesta.Bien || (r as? Cliente.Respuesta.Mal)?.codigo == "ya_registrado") {
                        Avisos.quitarEntreno(applicationContext, huella)
                        Nube.enviarPendientes(applicationContext)
                        finish()
                    } else {
                        guardar.isEnabled = true
                        error.text = (r as? Cliente.Respuesta.Mal)?.mensaje ?: "Falta conectar este celular con Órbita."
                    }
                }
            }
            mostrar()
        }
    }

    private companion object {
        /** Mismas opciones del formulario (FORM_ZONAS en cerebro/Dia.gs). */
        val ZONAS = listOf("Ninguna", "Fascitis plantar / Pie", "Muñeca izquierda", "Lumbar (T12-L2)", "Fatiga muscular normal de entreno")
    }
}
