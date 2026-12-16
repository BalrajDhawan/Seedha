package dev.balraj.phoneagent.core

import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Floating status pill with a STOP button (AGT-4), drawn by the accessibility service
 * as TYPE_ACCESSIBILITY_OVERLAY, so no "draw over other apps" permission is needed.
 * STOP sets AgentRuntime.stop immediately, wakes any waits and notifies JS.
 */
class StopPill(private val service: AgentAccessibilityService) {
  private val main = Handler(Looper.getMainLooper())
  private var root: LinearLayout? = null
  private var label: TextView? = null

  fun show(text: String) = main.post {
    if (root == null) attach()
    label?.text = text
  }

  fun update(text: String) = main.post { label?.text = text }

  fun hide() = main.post {
    root?.let {
      try {
        wm().removeView(it)
      } catch (_: Exception) {
        // already removed
      }
    }
    root = null
    label = null
  }

  private fun wm() = service.getSystemService(android.content.Context.WINDOW_SERVICE) as WindowManager

  private fun dp(v: Int) = TypedValue.applyDimension(
    TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), service.resources.displayMetrics,
  ).toInt()

  private fun attach() {
    val ctx = service
    val bg = GradientDrawable().apply {
      cornerRadius = dp(24).toFloat()
      setColor(0xE6202124.toInt())
    }
    val text = TextView(ctx).apply {
      setTextColor(0xFFFFFFFF.toInt())
      textSize = 14f
      maxLines = 1
      setPadding(dp(14), 0, dp(10), 0)
    }
    val stop = Button(ctx).apply {
      this.text = "STOP"
      contentDescription = "Stop the running task"
      setTextColor(0xFFFFFFFF.toInt())
      background = GradientDrawable().apply {
        cornerRadius = dp(18).toFloat()
        setColor(0xFFD93025.toInt())
      }
      minHeight = dp(36)
      minimumHeight = dp(36)
      setOnClickListener {
        AgentRuntime.requestStop()
        label?.text = "Stopping…"
      }
    }
    val layout = LinearLayout(ctx).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      background = bg
      setPadding(dp(4), dp(4), dp(4), dp(4))
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
      addView(text)
      addView(stop)
    }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      y = dp(36)
    }
    wm().addView(layout, params)
    root = layout
    label = text
  }
}
