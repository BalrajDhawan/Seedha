package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.guard.IntentGuard
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** AGT-6: only open / pre-fill intents can ever be started (never CALL or SEND). */
class IntentGuardTest {
  private fun ok(spec: Map<String, Any?>): IntentGuard.Plan {
    val r = IntentGuard.check(spec)
    assertTrue("expected Ok, got $r", r is IntentGuard.Result.Ok)
    return (r as IntentGuard.Result.Ok).plan
  }

  private fun rejected(spec: Map<String, Any?>?) {
    val r = IntentGuard.check(spec)
    assertTrue("expected Rejected, got $r", r is IntentGuard.Result.Rejected)
  }

  @Test fun youtubeSearchWithBrowserFallback() {
    val url = "https://www.youtube.com/results?search_query=guided%20meditation"
    val p = ok(mapOf("action" to "VIEW", "data" to url, "package" to "com.google.android.youtube", "fallback" to mapOf("action" to "VIEW", "data" to url)))
    assertEquals(IntentGuard.ACTION_VIEW, p.action)
    assertEquals("com.google.android.youtube", p.pkg)
    assertEquals(url, p.fallback!!.data)
    assertNull(p.fallback!!.pkg)
  }

  @Test fun dialSmsEmailAreOpenOnly() {
    assertEquals(IntentGuard.ACTION_DIAL, ok(mapOf("action" to "DIAL", "data" to "tel:%2B919876543210")).action)
    val sms = ok(mapOf("action" to "SENDTO", "data" to "smsto:98765", "extras" to mapOf("sms_body" to "late")))
    assertEquals(IntentGuard.ACTION_SENDTO, sms.action)
    assertEquals("late", sms.extras["sms_body"])
    ok(mapOf("action" to "SENDTO", "data" to "mailto:a@b.co?subject=x"))
  }

  @Test fun alarmExtrasAreConvertedToInts() {
    val p = ok(
      mapOf(
        "action" to "SET_ALARM",
        "extras" to mapOf(
          "android.intent.extra.alarm.HOUR" to 6.0,
          "android.intent.extra.alarm.MINUTES" to 30.0,
          "android.intent.extra.alarm.SKIP_UI" to true,
          "android.intent.extra.alarm.MESSAGE" to "Gym",
        ),
      ),
    )
    assertEquals(IntentGuard.ACTION_SET_ALARM, p.action)
    assertEquals(6, p.extras["android.intent.extra.alarm.HOUR"])
    assertEquals(30, p.extras["android.intent.extra.alarm.MINUTES"])
    assertEquals(true, p.extras["android.intent.extra.alarm.SKIP_UI"])
    assertEquals(600, ok(mapOf("action" to "SET_TIMER", "extras" to mapOf("android.intent.extra.alarm.LENGTH" to 600.0))).extras["android.intent.extra.alarm.LENGTH"])
  }

  @Test fun callSendAndUnknownActionsAreRefused() {
    rejected(mapOf("action" to "CALL", "data" to "tel:100"))
    rejected(mapOf("action" to "android.intent.action.CALL", "data" to "tel:100"))
    rejected(mapOf("action" to "SEND", "extras" to mapOf("android.intent.extra.TEXT" to "x")))
    rejected(mapOf("action" to null))
    rejected(null)
  }

  @Test fun dangerousSchemesAreRefused() {
    for (uri in listOf("upi://pay?pa=x@y&am=500", "intent://x#Intent;end", "file:///sdcard/x", "content://x", "javascript:alert(1)", "http://example.com", "tel:100")) {
      rejected(mapOf("action" to "VIEW", "data" to uri))
    }
    rejected(mapOf("action" to "DIAL", "data" to "https://x.y"))
    rejected(mapOf("action" to "SENDTO", "data" to "tel:100"))
    rejected(mapOf("action" to "SET_ALARM", "data" to "https://x.y"))
    rejected(mapOf("action" to "VIEW", "data" to "https://x.y/\nevil"))
  }

  @Test fun extrasAreAllowListedAndTypeChecked() {
    rejected(mapOf("action" to "SENDTO", "data" to "smsto:1", "extras" to mapOf("android.intent.extra.STREAM" to "content://x")))
    rejected(mapOf("action" to "SET_ALARM", "extras" to mapOf("android.intent.extra.alarm.HOUR" to 24.0)))
    rejected(mapOf("action" to "SET_ALARM", "extras" to mapOf("android.intent.extra.alarm.HOUR" to 6.5)))
    rejected(mapOf("action" to "SET_ALARM", "extras" to mapOf("android.intent.extra.alarm.HOUR" to "6")))
    rejected(mapOf("action" to "SET_TIMER", "extras" to mapOf("android.intent.extra.alarm.LENGTH" to 0.0)))
    rejected(mapOf("action" to "SET_ALARM", "extras" to mapOf("android.intent.extra.alarm.SKIP_UI" to "yes")))
    rejected(mapOf("action" to "SENDTO", "data" to "smsto:1", "extras" to mapOf("sms_body" to "x".repeat(1001))))
  }

  @Test fun badPackageOrFallbackIsRefused() {
    rejected(mapOf("action" to "VIEW", "data" to "https://x.y", "package" to "not a package"))
    rejected(mapOf("action" to "VIEW", "data" to "https://x.y", "fallback" to mapOf("action" to "VIEW", "data" to "upi://pay")))
    val u = "https://wa.me/919876543210"
    ok(mapOf("action" to "VIEW", "data" to u, "fallback" to mapOf("action" to "VIEW", "data" to u)))
    val deep = mapOf("action" to "VIEW", "data" to u)
    rejected(mapOf("action" to "VIEW", "data" to u, "fallback" to mapOf("action" to "VIEW", "data" to u, "fallback" to mapOf("action" to "VIEW", "data" to u, "fallback" to deep))))
  }

  @Test fun httpsOnlyToQuickActionHostsAndApps() {
    ok(mapOf("action" to "VIEW", "data" to "https://www.instagram.com/some.creator/", "package" to "com.instagram.android"))
    ok(mapOf("action" to "VIEW", "data" to "https://www.google.com/maps/dir/?api=1&destination=x"))
    rejected(mapOf("action" to "VIEW", "data" to "https://pay.example.com/checkout"))
    rejected(mapOf("action" to "VIEW", "data" to "https://www.google.com/search?q=x"))
    rejected(mapOf("action" to "VIEW", "data" to "https://wa.me@evil.example/x"))
    rejected(mapOf("action" to "VIEW", "data" to "https://wa.me/1", "package" to "com.google.android.apps.nbu.paisa.user"))
  }

  @Test fun noUssdCodes() {
    for (uri in listOf("tel:*99%23", "tel:%2A99%23", "tel:*#06#", "tel:12*3", "smsto:*99#")) {
      val action = if (uri.startsWith("tel")) "DIAL" else "SENDTO"
      rejected(mapOf("action" to action, "data" to uri))
    }
    ok(mapOf("action" to "DIAL", "data" to "tel:+919876543210"))
  }
}
