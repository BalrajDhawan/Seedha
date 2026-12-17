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
  private var confirmRow: LinearLayout? = null
  private var question: TextView? = null
  private var cancelButton: Button? = null
  private var undoRow: LinearLayout? = null
  private var undoText: TextView? = null
  private var undoTick: Runnable? = null

  fun show(text: String) = main.post {
    if (root == null) attach()
    label?.text = text
  }

  fun update(text: String) = main.post { label?.text = text }

  /**
   * Shows "[text]" with Confirm / Cancel under the pill (SAFE-1 groundwork). The answer goes
   * to AgentRuntime.answerConfirmation; the caller waits on AgentRuntime.pendingConfirmation.
   */
  fun showConfirmation(text: String) = main.post {
    if (root == null) attach()
    question?.text = text
    confirmRow?.visibility = View.VISIBLE
    // Owner decision (QUESTIONS 11): the default answer is No. Cancel is the prominent button and gets
    // the screen reader's focus; no answer in time also counts as Cancel.
    cancelButton?.performAccessibilityAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null)
  }

  fun hideConfirmation() = main.post {
    confirmRow?.visibility = View.GONE
  }

  /**
   * SAFE-1 Fully automatic: "[text] in 3… 2… 1…" with an Undo button. Undo goes to
   * AgentRuntime.answerUndo(true); the caller waits on AgentRuntime.pendingUndo.
   */
  fun showUndo(text: String, seconds: Int) = main.post {
    if (root == null) attach()
    undoTick?.let { main.removeCallbacks(it) }
    var left = seconds
    val tick = object : Runnable {
      override fun run() {
        undoText?.text = "$text\nIn $left s — tap Undo to stop it"
        left -= 1
        if (left >= 1) main.postDelayed(this, 1000)
      }
    }
    undoTick = tick
    tick.run()
    undoRow?.visibility = View.VISIBLE
  }

  fun hideUndo() = main.post {
    undoTick?.let { main.removeCallbacks(it) }
    undoTick = null
    undoRow?.visibility = View.GONE
  }

  fun hide() = main.post {
    root?.let {
      try {
        wm().removeView(it)
      } catch (_: Exception) {
        // already removed
      }
    }
    undoTick?.let { main.removeCallbacks(it) }
    root = null
    label = null
    confirmRow = null
    question = null
    cancelButton = null
    undoRow = null
    undoText = null
    undoTick = null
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
    val pillRow = LinearLayout(ctx).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      addView(text)
      addView(stop)
    }
    fun answerButton(label: String, color: Int, answer: String) = Button(ctx).apply {
      this.text = label
      setTextColor(0xFFFFFFFF.toInt())
      background = GradientDrawable().apply {
        cornerRadius = dp(18).toFloat()
        setColor(color)
      }
      minHeight = dp(44)
      minimumHeight = dp(44)
      setOnClickListener {
        AgentRuntime.answerConfirmation(answer)
        confirmRow?.visibility = View.GONE
      }
    }
    val q = TextView(ctx).apply {
      setTextColor(0xFFFFFFFF.toInt())
      textSize = 16f
      maxLines = 4
      setPadding(dp(10), dp(6), dp(10), dp(6))
    }
    val buttons = LinearLayout(ctx).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      val cancel = answerButton("Cancel (No)", 0xFF1A73E8.toInt(), "cancel").also {
        it.minWidth = dp(140)
        it.minimumWidth = dp(140)
        cancelButton = it
      }
      addView(cancel)
      addView(View(ctx), LinearLayout.LayoutParams(dp(12), 1))
      addView(answerButton("Confirm", 0xFF5F6368.toInt(), "confirm"))
    }
    val confirm = LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      visibility = View.GONE
      addView(q)
      addView(buttons)
    }
    val ut = TextView(ctx).apply {
      setTextColor(0xFFFFFFFF.toInt())
      textSize = 16f
      maxLines = 4
      setPadding(dp(10), dp(6), dp(10), dp(6))
    }
    val undoButton = Button(ctx).apply {
      this.text = "Undo"
      contentDescription = "Undo: do not do this"
      setTextColor(0xFFFFFFFF.toInt())
      background = GradientDrawable().apply {
        cornerRadius = dp(18).toFloat()
        setColor(0xFF5F6368.toInt())
      }
      minHeight = dp(44)
      minimumHeight = dp(44)
      setOnClickListener {
        AgentRuntime.answerUndo(true)
        undoRow?.visibility = View.GONE
      }
    }
    val undo = LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      visibility = View.GONE
      addView(ut)
      addView(undoButton)
    }
    val layout = LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      background = bg
      setPadding(dp(4), dp(4), dp(4), dp(4))
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
      addView(pillRow)
      addView(confirm)
      addView(undo)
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
    confirmRow = confirm
    question = q
    undoRow = undo
    undoText = ut
  }
}
