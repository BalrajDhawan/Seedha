package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.launch.LaunchLogic
import dev.balraj.phoneagent.core.voice.SpeechLogic
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** M6: pure rules behind voice input (CMD-2) and quick launch (CMD-4). */
class VoiceLaunchLogicTest {
  @Test
  fun speechErrorsHaveStableNames() {
    // android.speech.SpeechRecognizer.ERROR_* values.
    assertEquals("NETWORK", SpeechLogic.errorCode(1))
    assertEquals("NETWORK", SpeechLogic.errorCode(2))
    assertEquals("AUDIO", SpeechLogic.errorCode(3))
    assertEquals("NETWORK", SpeechLogic.errorCode(4))
    assertEquals("CLIENT", SpeechLogic.errorCode(5))
    assertEquals("NO_SPEECH", SpeechLogic.errorCode(6))
    assertEquals("NO_MATCH", SpeechLogic.errorCode(7))
    assertEquals("BUSY", SpeechLogic.errorCode(8))
    assertEquals("PERMISSION", SpeechLogic.errorCode(9))
    assertEquals("BUSY", SpeechLogic.errorCode(10))
    assertEquals("NETWORK", SpeechLogic.errorCode(11))
    assertEquals("LANGUAGE", SpeechLogic.errorCode(12))
    assertEquals("LANGUAGE", SpeechLogic.errorCode(13))
    assertEquals("UNKNOWN", SpeechLogic.errorCode(99))
  }

  @Test
  fun onlyShortLanguageTagsReachTheRecogniser() {
    assertEquals("hi-IN", SpeechLogic.languageTag("hi-IN"))
    assertEquals("pa-IN", SpeechLogic.languageTag(" pa-IN "))
    assertEquals("en", SpeechLogic.languageTag("en"))
    assertEquals("en-IN", SpeechLogic.languageTag(null))
    assertEquals("en-IN", SpeechLogic.languageTag(""))
    assertEquals("en-IN", SpeechLogic.languageTag("hi-IN; rm -rf"))
    assertEquals("en-IN", SpeechLogic.languageTag("HI-in"))
  }

  @Test
  fun supportedLanguagesAreNormalised() {
    assertEquals(
      listOf("hi-IN", "pa-IN", "en-US", "en"),
      SpeechLogic.normaliseLanguages(listOf("hi_IN", "pa-Guru-IN", "en-us", "hi-IN", "en", "", "123", "x")),
    )
  }

  @Test
  fun quickLaunchOpensOnlyTheAppsOwnAskLink() {
    assertTrue(LaunchLogic.isAskUri("phoneagent://ask"))
    assertTrue(LaunchLogic.isAskUri("phoneagent://ask?voice=1"))
    assertFalse(LaunchLogic.isAskUri(null))
    assertFalse(LaunchLogic.isAskUri("phoneagent://settings"))
    assertFalse(LaunchLogic.isAskUri("phoneagent://ask?voice=1&command=pay"))
    assertFalse(LaunchLogic.isAskUri("https://example.com/ask"))
    assertFalse(LaunchLogic.isAskUri("intent://ask#Intent;end"))
    assertFalse(LaunchLogic.isAskUri("phoneagent://ask/../delete-account"))
  }

  @Test
  fun shortcutIdsAndLabels() {
    assertTrue(LaunchLogic.isShortcutId("ask_voice"))
    assertFalse(LaunchLogic.isShortcutId("Ask Voice"))
    assertFalse(LaunchLogic.isShortcutId(""))
    assertEquals("Ask by voice", LaunchLogic.label("  Ask \n by   voice "))
    assertEquals(40, LaunchLogic.label("x".repeat(100)).length)
  }
}
