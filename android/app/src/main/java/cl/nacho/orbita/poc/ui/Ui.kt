package cl.nacho.orbita.poc.ui

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

/** Mismos colores que la PWA (css/orbita.css). El color solo avisa o indica que algo se toca. */
object Colores {
    val fondo = Color.parseColor("#030712")
    val linea = Color.parseColor("#1F2937")
    val texto = Color.parseColor("#F1F5F9")
    val tenue = Color.parseColor("#94A3B8")
    val accion = Color.parseColor("#22D3EE")
    val aviso = Color.parseColor("#FBBF24")
}

/** Fila "nombre ... valor". Si tiene acción, se toca entera. */
class Fila(val vista: View, private val valor: TextView) {
    fun poner(texto: String, aviso: Boolean = false) {
        valor.text = texto
        valor.setTextColor(if (aviso) Colores.aviso else Colores.tenue)
    }
}

/** Arma una pantalla simple en una columna: títulos, filas y texto, sin cajas. */
class Pantalla(private val act: AppCompatActivity) {

    private val columna = LinearLayout(act).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(20), dp(24), dp(20), dp(32))
    }

    private fun dp(n: Int): Int = (n * act.resources.displayMetrics.density).toInt()

    fun mostrar() {
        val scroll = ScrollView(act).apply {
            setBackgroundColor(Colores.fondo)
            clipToPadding = false
            addView(columna)
        }
        // Desde Android 15 la app dibuja bajo las barras del sistema: hay que dejarles espacio.
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, insets ->
            val b = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            v.setPadding(b.left, b.top, b.right, b.bottom)
            insets
        }
        act.setContentView(scroll)
        WindowCompat.getInsetsController(act.window, scroll).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    fun titulo(texto: String) {
        texto(texto, 24f, Colores.texto).apply {
            typeface = Typeface.DEFAULT_BOLD
            marcarTitulo(this)
        }
    }

    /** Título de sección (3.4): más grande, con un punto cian adelante y más aire arriba, como en la app. */
    fun seccion(texto: String) {
        val conPunto = android.text.SpannableString("●  $texto").apply {
            setSpan(android.text.style.ForegroundColorSpan(android.graphics.Color.parseColor("#22D3EE")), 0, 1, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            setSpan(android.text.style.RelativeSizeSpan(0.7f), 0, 1, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        texto("", 21f, Colores.texto, arriba = 40).apply {
            text = conPunto
            typeface = Typeface.DEFAULT_BOLD
            marcarTitulo(this)
        }
        columna.addView(View(act).apply {
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, dp(6))
        })
    }

    fun texto(
        texto: String = "",
        sp: Float = 14f,
        color: Int = Colores.tenue,
        arriba: Int = 8
    ): TextView = TextView(act).apply {
        text = texto
        textSize = sp
        setTextColor(color)
        setLineSpacing(0f, 1.2f)
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(arriba) }
        columna.addView(this)
    }

    fun fila(nombre: String, accion: (() -> Unit)? = null): Fila {
        val izquierda = TextView(act).apply {
            text = nombre
            textSize = 15f
            setTextColor(Colores.texto)
            layoutParams = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)
        }
        val derecha = TextView(act).apply {
            textSize = 15f
            gravity = Gravity.END
            setTextColor(Colores.tenue)
            layoutParams = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { marginStart = dp(16) }
        }
        val fila = LinearLayout(act).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = dp(if (accion != null) 48 else 36)
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
            addView(izquierda)
            addView(derecha)
            if (accion != null) tocable(this, accion)
        }
        columna.addView(fila)
        return Fila(fila, derecha)
    }

    /** Lista para elegir uno. Parte en "Elige" si no se pasa un valor inicial. */
    fun elegir(nombre: String, opciones: List<Pair<String, String>>, inicial: String? = null): () -> String? {
        texto(nombre, 14f, arriba = 16)
        val conBlanco = if (inicial == null) listOf("" to "Elige") + opciones else opciones
        val lista = Spinner(act).apply {
            adapter = object : ArrayAdapter<String>(act, android.R.layout.simple_spinner_dropdown_item, conBlanco.map { it.second }) {
                override fun getView(p: Int, v: View?, g: ViewGroup) = super.getView(p, v, g).also { (it as TextView).setTextColor(Colores.texto) }
                override fun getDropDownView(p: Int, v: View?, g: ViewGroup) = super.getDropDownView(p, v, g).also { (it as TextView).setTextColor(Colores.texto) }
            }
            setPopupBackgroundDrawable(ColorDrawable(Colores.linea))
            contentDescription = nombre
            setSelection(conBlanco.indexOfFirst { it.first == inicial }.coerceAtLeast(0))
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, dp(48))
        }
        columna.addView(lista)
        return { conBlanco[lista.selectedItemPosition].first.ifBlank { null } }
    }

    /** Barra de 0 a 100. [alSoltar] se llama al levantar el dedo; [alMover] mientras se mueve (para mostrar el número). */
    fun barra(nombre: String, inicial: Int, alMover: (Int) -> Unit, alSoltar: (Int) -> Unit): android.widget.SeekBar {
        texto(nombre, 14f, arriba = 16)
        val b = android.widget.SeekBar(act).apply {
            max = 100
            progress = inicial.coerceIn(0, 100)
            contentDescription = nombre
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, dp(48))
            setOnSeekBarChangeListener(object : android.widget.SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(s: android.widget.SeekBar, v: Int, deUsuario: Boolean) = alMover(v)
                override fun onStartTrackingTouch(s: android.widget.SeekBar) = Unit
                override fun onStopTrackingTouch(s: android.widget.SeekBar) = alSoltar(s.progress)
            })
        }
        columna.addView(b)
        return b
    }

    fun campo(pista: String): EditText = EditText(act).apply {
        hint = pista
        textSize = 16f
        setTextColor(Colores.texto)
        setHintTextColor(Colores.tenue)
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(16) }
        columna.addView(this)
    }

    /** Acción en texto cian, con el alto mínimo para el dedo. */
    fun accion(texto: String, alTocar: () -> Unit): TextView = texto(texto, 15f, Colores.accion).apply {
        typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER_VERTICAL
        minHeight = dp(48)
        tocable(this, alTocar)
    }

    private fun tocable(v: View, alTocar: () -> Unit) {
        val fondo = TypedValue()
        act.theme.resolveAttribute(android.R.attr.selectableItemBackground, fondo, true)
        v.setBackgroundResource(fondo.resourceId)
        v.isFocusable = true
        v.setOnClickListener { alTocar() }
    }

    private fun marcarTitulo(v: TextView) {
        v.isAccessibilityHeading = true
    }
}
