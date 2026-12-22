package cl.nacho.orbita.poc

import android.graphics.Color
import android.os.Bundle
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/**
 * Pantalla requerida por Health Connect para explicar por qué la app lee ejercicios.
 */
class PermissionsRationaleActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#090D16"))
            setPadding(48, 72, 48, 48)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(TextView(this).apply {
            text = "Órbita PoC · Permisos de Health Connect"
            textSize = 20f
            setTextColor(Color.parseColor("#22D3EE"))
        })
        root.addView(TextView(this).apply {
            text = "\nEsta app de prueba (Fase 0) lee únicamente sesiones de ejercicio y distancia registradas por Samsung Health, incluyendo lectura en segundo plano e historial.\n\nNo tiene acceso a internet y guarda los datos solo en un archivo local de tu teléfono."
            textSize = 15f
            setTextColor(Color.parseColor("#F1F5F9"))
        })
        root.addView(Button(this).apply {
            text = "Cerrar"
            setOnClickListener { finish() }
        })
        setContentView(root)
    }
}
