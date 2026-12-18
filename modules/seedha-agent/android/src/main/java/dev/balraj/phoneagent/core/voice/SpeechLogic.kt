package dev.balraj.phoneagent.core.voice

/**
 * Pure rules behind voice input (CMD-2), JVM-tested. Android's SpeechRecognizer error numbers become
 * stable names the JS layer turns into plain-English messages; language tags are checked so only
 * a short BCP-47 tag ever reaches the recognizer / text-to-speech engine.
 */
object SpeechLogic {
  /** SpeechRecognizer.ERROR_* (numbers are stable public API constants) → a name for JS. */
  fun errorCode(error: Int): String = when (error) {
    1, 2, 4, 11 -> "NETWORK" // network timeout, network, server, server disconnected
    3 -> "AUDIO"
    5 -> "CLIENT"
    6 -> "NO_SPEECH" // speech timeout: nothing was said
    7 -> "NO_MATCH" // nothing recognised
    8 -> "BUSY"
    9 -> "PERMISSION" // RECORD_AUDIO not granted
    10 -> "BUSY" // too many requests
    12, 13 -> "LANGUAGE" // language not supported / not downloaded
    else -> "UNKNOWN"
  }

  private val TAG = Regex("^[a-z]{2,3}(-[A-Z]{2})?$")

  /** A language tag like "en-IN", "hi-IN", "pa-IN"; anything else falls back to "en-IN". */
  fun languageTag(raw: String?): String = raw?.trim()?.takeIf { TAG.matches(it) } ?: "en-IN"

  /** Normalises the recogniser's supported-language list ("hi_IN", "pa-Guru-IN" …) to plain tags, unique. */
  fun normaliseLanguages(raw: Collection<String>): List<String> = raw
    .map { it.trim().replace('_', '-') }
    .mapNotNull { t ->
      val parts = t.split('-').filter { it.isNotEmpty() }
      val lang = parts.firstOrNull()?.lowercase()?.takeIf { it.length in 2..3 && it.all(Char::isLetter) } ?: return@mapNotNull null
      val region = parts.drop(1).firstOrNull { it.length == 2 && it.all(Char::isLetter) }?.uppercase()
      if (region != null) "$lang-$region" else lang
    }
    .distinct()
}
