package dev.balraj.phoneagent.core.voice

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import java.util.Locale

/**
 * CMD-3: spoken replies with the phone's own text-to-speech engine. The JS layer decides what may be
 * spoken (src/voice/speakable.ts: never codes or money amounts); this only speaks it. The engine
 * starts on first use; a reply asked for before it is ready is spoken once it is.
 */
class Speaker(private val context: Context) {
  private val main = Handler(Looper.getMainLooper())
  private var tts: TextToSpeech? = null
  private var ready = false
  private var pending: Pair<String, String>? = null

  fun speak(text: String, language: String) {
    val t = text.take(TextToSpeech.getMaxSpeechInputLength().coerceAtMost(1_000))
    if (t.isBlank()) return
    main.post {
      if (!ready) {
        pending = t to language
        ensureEngine()
        return@post
      }
      say(t, language)
    }
  }

  fun stop() {
    main.post {
      pending = null
      tts?.stop()
    }
  }

  fun shutdown() {
    main.post {
      pending = null
      tts?.shutdown()
      tts = null
      ready = false
    }
  }

  private fun ensureEngine() {
    if (tts != null) return
    tts = TextToSpeech(context.applicationContext) { status ->
      main.post {
        ready = status == TextToSpeech.SUCCESS
        val p = pending
        pending = null
        if (ready && p != null) say(p.first, p.second)
      }
    }
  }

  private fun say(text: String, language: String) {
    val engine = tts ?: return
    val r = engine.setLanguage(Locale.forLanguageTag(SpeechLogic.languageTag(language)))
    if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) engine.language = Locale.getDefault()
    engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply")
  }
}
