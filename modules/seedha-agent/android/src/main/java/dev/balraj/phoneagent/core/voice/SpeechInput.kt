package dev.balraj.phoneagent.core.voice

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/**
 * CMD-2: the phone's own speech recognition (android.speech.SpeechRecognizer). Audio goes only to
 * the recogniser the phone provides (often on-device; on some phones Google's service); the app
 * never records, stores or uploads audio. Generic primitive: start / stop / cancel, results as
 * events ("ready", "partial", "processing", "final", "error", "end"); all decisions are in JS
 * (src/voice/). SpeechRecognizer must be used on the main thread.
 */
class SpeechInput(private val context: Context, private val emit: (Map<String, Any?>) -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null

  /** Each start() gets a new id; events of an older session are dropped. */
  private var session = 0

  fun available(): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

  fun start(language: String) {
    main.post {
      destroyRecognizer()
      val id = ++session
      if (!available()) {
        emit(mapOf("type" to "error", "error" to "UNAVAILABLE"))
        emit(mapOf("type" to "end"))
        return@post
      }
      val r = try {
        SpeechRecognizer.createSpeechRecognizer(context)
      } catch (_: Exception) {
        null
      }
      if (r == null) {
        emit(mapOf("type" to "error", "error" to "UNAVAILABLE"))
        emit(mapOf("type" to "end"))
        return@post
      }
      recognizer = r
      r.setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) = send(id, mapOf("type" to "ready"))
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() = send(id, mapOf("type" to "processing"))
        override fun onError(error: Int) {
          send(id, mapOf("type" to "error", "error" to SpeechLogic.errorCode(error)))
          finish(id)
        }
        override fun onResults(results: Bundle?) {
          send(id, mapOf("type" to "final", "text" to best(results)))
          finish(id)
        }
        override fun onPartialResults(partialResults: Bundle?) {
          best(partialResults)?.let { send(id, mapOf("type" to "partial", "text" to it)) }
        }
        override fun onEvent(eventType: Int, params: Bundle?) {}
      })
      try {
        r.startListening(recognizerIntent(SpeechLogic.languageTag(language)))
      } catch (_: Exception) {
        send(id, mapOf("type" to "error", "error" to "CLIENT"))
        finish(id)
      }
    }
  }

  /** Stop listening and deliver what was heard (hold-to-talk release, second tap). */
  fun stop() {
    main.post { recognizer?.stopListening() }
  }

  /** Stop without a result. */
  fun cancel() {
    main.post {
      if (recognizer != null) {
        session += 1
        destroyRecognizer()
        emit(mapOf("type" to "end"))
      }
    }
  }

  fun destroy() {
    main.post {
      session += 1
      destroyRecognizer()
    }
  }

  /**
   * Languages the phone's recogniser supports (Android 13+), as tags like "hi-IN"; null when the phone
   * cannot tell (older Android, or the recogniser does not answer within 3 seconds).
   */
  suspend fun supportedLanguages(): List<String>? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !available()) return null
    val answer = CompletableDeferred<List<String>?>()
    val checker = withContext(Dispatchers.Main) {
      try {
        SpeechRecognizer.createSpeechRecognizer(context).also { r ->
          r.checkRecognitionSupport(
            recognizerIntent("en-IN"),
            { cmd -> main.post(cmd) },
            object : RecognitionSupportCallback {
              override fun onSupportResult(support: RecognitionSupport) {
                answer.complete(
                  SpeechLogic.normaliseLanguages(
                    support.installedOnDeviceLanguages + support.onlineLanguages + support.supportedOnDeviceLanguages,
                  ),
                )
              }
              override fun onError(error: Int) {
                answer.complete(null)
              }
            },
          )
        }
      } catch (_: Exception) {
        answer.complete(null)
        null
      }
    }
    val result = withTimeoutOrNull(3_000L) { answer.await() }
    withContext(Dispatchers.Main) { checker?.destroy() }
    return result
  }

  private fun recognizerIntent(language: String) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language)
    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
    putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
  }

  private fun best(b: Bundle?): String? =
    b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.take(500)

  private fun send(id: Int, event: Map<String, Any?>) {
    if (id == session) emit(event)
  }

  private fun finish(id: Int) {
    if (id != session) return
    destroyRecognizer()
    emit(mapOf("type" to "end"))
  }

  private fun destroyRecognizer() {
    recognizer?.let {
      try {
        it.cancel()
        it.destroy()
      } catch (_: Exception) {
      }
    }
    recognizer = null
  }
}
