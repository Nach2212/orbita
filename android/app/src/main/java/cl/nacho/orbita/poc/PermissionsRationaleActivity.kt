package cl.nacho.orbita.poc

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import cl.nacho.orbita.poc.ui.Colores
import cl.nacho.orbita.poc.ui.Pantalla

/**
 * Pantalla requerida por Health Connect para explicar qué lee la app y a dónde va.
 */
class PermissionsRationaleActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Pantalla(this).apply {
            titulo("Por qué Órbita lee tu salud")
            texto(
                "Órbita lee de Health Connect tus entrenos, la distancia, el sueño, el pulso y los pasos, también en segundo plano y del historial. " +
                    "Usa lo que viene de Samsung Health; de los entrenos de otras apps guarda solo la app, el tipo y la hora.",
                16f, Colores.texto, arriba = 16
            )
            texto(
                "Los entrenos y las horas de sueño van a tu propia Órbita, si la conectaste. El pulso, los pasos y la ficha médica no salen de este celular.",
                16f, Colores.texto, arriba = 12
            )
            accion("Cerrar") { finish() }
            mostrar()
        }
    }
}
