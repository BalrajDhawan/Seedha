package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.guard.ActionGuard
import dev.balraj.phoneagent.core.guard.GrantStore
import dev.balraj.phoneagent.core.guard.TaskWords
import dev.balraj.phoneagent.core.guard.IntentGuard
import dev.balraj.phoneagent.core.guard.MoneyGuard
import dev.balraj.phoneagent.core.guard.SafetyLists
import dev.balraj.phoneagent.core.guard.SafetyPolicy
import dev.balraj.phoneagent.core.guard.SecretGuard
import dev.balraj.phoneagent.core.guard.TapClassifier
import dev.balraj.phoneagent.core.guard.TapInputs
import dev.balraj.phoneagent.core.guard.TapPolicy
import dev.balraj.phoneagent.core.screen.CompactNode
import dev.balraj.phoneagent.core.screen.CompactScreen
import dev.balraj.phoneagent.core.screen.RawNode
import dev.balraj.phoneagent.core.screen.ScreenCompactor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M5 native guard (SAFE-1..5): decisions made on what the service really presses. */
class SafetyGuardsTest {
  private val H = 2400
  private fun node(i: Int, id: String? = null, text: String? = null, desc: String? = null, f: String = "c", top: Int = 1000) =
    CompactNode(i, id, text, desc, null, intArrayOf(0, top, 1080, top + 140), f)

  private val whatsappMom = listOf(
    node(0, id = "conversation_contact_name", text = "Mom", top = 60),
    node(1, id = "entry", text = "I'll be late", desc = "Message", f = "ce", top = 2220),
    node(2, id = "send", desc = "Send", top = 2220),
  )
  private val send = TapClassifier.classify(null, "Send", "send", "com.whatsapp")
  private val auto = SafetyPolicy.fromMap(mapOf("levels" to mapOf("message" to "auto", "call" to "auto", "delete" to "auto"), "undo" to true))

  private fun decide(
    classes: List<TapClassifier.TapClass>,
    policy: SafetyPolicy = SafetyPolicy.DEFAULT,
    screen: List<CompactNode> = whatsappMom,
    command: String? = "WhatsApp Mom: I'll be late",
    grant: Boolean = false,
    pkg: String = "com.whatsapp",
    nav: Boolean = false,
    money: Boolean = false,
  ) = TapPolicy.decide(TapPolicy.Input(pkg, classes, screen, H, nav, command, policy, grant, money))

  private fun blocked(d: TapPolicy.Decision, error: String = "BLOCKED_ACTION"): String {
    assertTrue("expected Block, got $d", d is TapPolicy.Decision.Block)
    assertEquals(error, (d as TapPolicy.Decision.Block).error)
    return d.message
  }

  @Test fun paymentButtonsAreRefusedInEveryModeEvenWithAGrant() {
    val pay = TapClassifier.classify("Proceed to pay", null, null, "x.shop")
    for (p in listOf(SafetyPolicy.DEFAULT, auto)) {
      assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(pay), p, grant = true, pkg = "x.shop")))
    }
    // A harmless child text, but the clickable parent Android really clicks is the Pay bar (review SHOULD-2).
    val child = TapClassifier.classify("₹499", null, null)
    val parent = TapClassifier.classify("1 item ₹499 Proceed to pay", null, "checkout_bar")
    assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(child, parent), pkg = "x.shop")))
    // Hand-off to a payment app, and a payment app's icon on a launcher (never opened, QUESTIONS 16).
    assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(TapClassifier.classify("Continue with PhonePe", null, null)), pkg = "x.shop")))
    assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(TapClassifier.classify("PhonePe", "PhonePe", null, "com.google.android.apps.nexuslauncher")), pkg = "com.google.android.apps.nexuslauncher")))
  }

  /** Owner decision 2026-12-17 (QUESTIONS 16): payments paused. */
  @Test fun moneyOnScreenOrAPaymentTaskStopsEveryTapEvenOrdinaryOnesAndWithAGrant() {
    for (p in listOf(SafetyPolicy.DEFAULT, auto)) {
      assertEquals(MoneyGuard.MONEY_MESSAGE, blocked(decide(listOf(TapClassifier.NORMAL), p, money = true)))
      assertEquals(MoneyGuard.MONEY_MESSAGE, blocked(decide(listOf(send), p, grant = true, money = true)))
      assertEquals(MoneyGuard.PAYMENT_TASK_MESSAGE, blocked(decide(listOf(TapClassifier.NORMAL), p, command = "Send ₹500 to Rahul")))
      assertEquals(MoneyGuard.PAYMENT_TASK_MESSAGE, blocked(decide(listOf(TapClassifier.NORMAL), p, command = "rahul ko paise bhejo")))
    }
    // A chat message about money in the window stops the task too (false stops are fine).
    val chat = RawNode<String>(ref = "r", left = 0, top = 0, right = 1080, bottom = 2400, children = listOf(
      RawNode(ref = "m", text = "Rahul: send me 500 rupees please", left = 0, top = 100, right = 1080, bottom = 200),
    ))
    assertTrue(MoneyGuard.windowShowsMoney(chat))
    // Hidden (not visible) elements count too: fail closed.
    val hidden = RawNode<String>(ref = "r", left = 0, top = 0, right = 1080, bottom = 2400, children = listOf(
      RawNode(ref = "m", desc = "Total ₹499", visible = false, left = 0, top = 0, right = 0, bottom = 0),
    ))
    assertTrue(MoneyGuard.windowShowsMoney(hidden))
    val plain = RawNode<String>(ref = "r", left = 0, top = 0, right = 1080, bottom = 2400, children = listOf(
      RawNode(ref = "m", text = "10 minute meditation · 2.3M views · 10K likes", left = 0, top = 100, right = 1080, bottom = 200),
    ))
    assertFalse(MoneyGuard.windowShowsMoney(plain))
    // Round 8 (review M5-round7): money split across neighbouring nodes, and hidden by bidi / format characters.
    val split = RawNode<String>(ref = "r", left = 0, top = 0, right = 1080, bottom = 2400, children = listOf(
      RawNode(ref = "row", clickable = true, left = 0, top = 100, right = 1080, bottom = 200, children = listOf(
        RawNode(ref = "c", text = "₹", left = 0, top = 100, right = 50, bottom = 200),
        RawNode(ref = "a", text = "1,299", left = 60, top = 100, right = 300, bottom = 200),
      )),
    ))
    assertTrue(MoneyGuard.windowShowsMoney(split))
    for (c in listOf('\u200E', '\u200F', '\u202A', '\u202E', '\u2066', '\u2068', '\u2069', '\u061C', '\u00AD', '\u2060', '\uFEFF')) {
      assertTrue("U+%04X".format(c.code), MoneyGuard.showsMoney("₹${c}500"))
    }
    // A payment word after the 2,000 characters the service stores is still a payment task (SHOULD-6).
    assertTrue(MoneyGuard.isPaymentCommand("a".repeat(3000) + " pay Rahul"))
    // Typing: refused with money on screen, during a payment task, and in a payment app.
    val p = SafetyPolicy.DEFAULT
    assertEquals(ActionGuard.Verdict.Block("BLOCKED_ACTION", MoneyGuard.MONEY_MESSAGE), ActionGuard.checkTypeText(false, "entry", "hi", "com.whatsapp", p, "WhatsApp Mom hi", moneyOnScreen = true))
    assertEquals(ActionGuard.Verdict.Block("BLOCKED_ACTION", MoneyGuard.PAYMENT_TASK_MESSAGE), ActionGuard.checkTypeText(false, "entry", "hi", "com.whatsapp", p, "UPI Rahul 500"))
    assertEquals(ActionGuard.Verdict.Block("BLOCKED_APP", MoneyGuard.PAYMENT_MESSAGE), ActionGuard.checkTypeText(false, "entry", "hi", "net.one97.paytm", p, "hi"))
  }

  /** Review M5-round7 MUST-2: every built-in payment app's home-screen icon is a payment tap on a launcher. */
  @Test fun everyBuiltInPaymentAppIconIsRefusedOnALauncher() {
    val launcher = "com.google.android.apps.nexuslauncher"
    for (pkg in SafetyLists.BUILTIN_PAYMENT_APPS) {
      val names = SafetyLists.PAYMENT_APP_LABELS[pkg].orEmpty()
      assertTrue("no label for $pkg", names.isNotEmpty())
      for (n in names) {
        assertEquals(n, TapClassifier.Kind.PAYMENT, TapClassifier.classify(n, n, null, launcher).kind)
        assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(TapClassifier.classify(null, "$n, 2 notifications", null, launcher)), auto, pkg = launcher, command = "Open the blue app")))
      }
    }
    assertEquals(TapClassifier.Kind.NORMAL, TapClassifier.classify("WhatsApp", null, null, launcher).kind)
    assertEquals(TapClassifier.Kind.NORMAL, TapClassifier.classify("Bhim", null, null, "com.whatsapp").kind)
  }

  @Test fun askFirstNeedsAGrantForThatElement() {
    val msg = blocked(decide(listOf(send)))
    assertTrue(msg, msg.startsWith(TapPolicy.CONFIRM_MARKER))
    assertEquals(TapPolicy.Decision.AllowWithGrant, decide(listOf(send), grant = true))
    // Delete and call too; ordinary taps never.
    assertTrue(decide(listOf(TapClassifier.classify(null, "Delete", null))) is TapPolicy.Decision.Block)
    assertTrue(decide(listOf(TapClassifier.classify(null, "Video call", null))) is TapPolicy.Decision.Block)
    assertEquals(TapPolicy.Decision.Allow, decide(listOf(TapClassifier.classify("Mom 10:30 See you soon", null, "contact_row"))))
    // QA2-05 (exception 7 removed): a chat row whose preview says "Call me" now needs a grant too (accepted false ask).
    assertTrue(decide(listOf(TapClassifier.classify("Papa Yesterday Call me", null, "contact_row"))) is TapPolicy.Decision.Block)
  }

  @Test fun fullyAutomaticRunsAfterTheUndoCountdownOnlyWhenNoLimitApplies() {
    assertEquals(TapPolicy.Decision.Automatic(TapClassifier.Category.MESSAGE, true), decide(listOf(send), auto))
    val noUndo = auto.copy(undo = false)
    assertEquals(TapPolicy.Decision.Automatic(TapClassifier.Category.MESSAGE, false), decide(listOf(send), noUndo))
    // SAFE-2a: the chat on screen is Rahul, the command named Mom -> asks even in Fully automatic.
    val rahul = listOf(node(0, id = "conversation_contact_name", text = "Rahul", top = 60)) + whatsappMom.drop(1)
    assertTrue(blocked(decide(listOf(send), auto, screen = rahul)).startsWith(TapPolicy.CONFIRM_MARKER))
    // No recipient visible, or no command known -> asks.
    assertTrue(decide(listOf(send), auto, screen = whatsappMom.drop(1)) is TapPolicy.Decision.Block)
    assertTrue(decide(listOf(send), auto, command = null) is TapPolicy.Decision.Block)
    // SAFE-2b: forward / broadcast / picker always ask.
    assertTrue(decide(listOf(TapClassifier.classify(null, "Forward", null)), auto) is TapPolicy.Decision.Block)
    val picker = listOf(node(0, text = "Forward to…", f = "", top = 60), node(1, id = "contact_row", text = "Mom")) + whatsappMom.drop(2)
    assertTrue(decide(listOf(send), auto, screen = picker) is TapPolicy.Decision.Block)
    val twoTicked = whatsappMom + listOf(node(5, text = "Mom", f = "ck"), node(6, text = "Papa", f = "ck"))
    assertTrue(decide(listOf(send), auto, screen = twoTicked) is TapPolicy.Decision.Block)
    // Delete needs no recipient.
    assertEquals(TapPolicy.Decision.Automatic(TapClassifier.Category.DELETE, true), decide(listOf(TapClassifier.classify(null, "Delete", null)), auto))
  }

  /** Review M6-round2 MUST-1 / QUESTIONS 20: a name given only in an answer is not "named" natively. */
  @Test fun aNameOnlyInAnAnswerNeedsAConfirmInFullyAutomatic() {
    val priya = listOf(node(0, id = "conversation_contact_name", text = "Priya", top = 60)) + whatsappMom.drop(1)
    // The module stores only the original command for the recipient check (answer "Priya" is not in it).
    val command = TaskWords.forRecipient("Message Rahul: running late")
    assertTrue(blocked(decide(listOf(send), auto, screen = priya, command = command)).startsWith(TapPolicy.CONFIRM_MARKER))
    // With the user's Confirm (JS asks for such a person) the tap is allowed.
    assertEquals(TapPolicy.Decision.AllowWithGrant, decide(listOf(send), auto, screen = priya, command = command, grant = true))
    // Named in the command itself: Fully automatic as before.
    assertTrue(decide(listOf(send), auto, screen = priya, command = TaskWords.forRecipient("Message Priya: running late")) is TapPolicy.Decision.Automatic)
    // Answers still count for the payment refusal.
    assertTrue(TaskWords.paymentTask("Message Rahul", "and send him 500 rupees"))
    assertFalse(TaskWords.paymentTask("Message Rahul", "Priya"))
    assertFalse(TaskWords.paymentTask(null, null))
  }

  @Test fun privacySettingsAlwaysAskButNavigationDoesNot() {
    val privacy = listOf(node(0, text = "Privacy", f = "", top = 80), node(1, text = "Last seen and online"), node(2, desc = "Navigate up", top = 60))
    val row = TapClassifier.classify("Last seen and online", null, null, "com.whatsapp")
    assertTrue(decide(listOf(row), auto, screen = privacy) is TapPolicy.Decision.Block)
    assertEquals(TapPolicy.Decision.Allow, decide(listOf(TapClassifier.NORMAL), auto, screen = privacy, nav = true))
    val display = listOf(node(0, text = "Display", f = "", top = 80), node(1, text = "Dark theme", f = "c"))
    assertEquals(TapPolicy.Decision.Allow, decide(listOf(TapClassifier.classify("Dark theme", null, "switchWidget")), screen = display, pkg = "com.android.settings"))
    assertTrue(decide(listOf(TapClassifier.NORMAL), screen = emptyList(), pkg = "com.google.android.permissioncontroller") is TapPolicy.Decision.Block)
  }

  @Test fun offLimitsAppsAndTheKillSwitch() {
    val normal = listOf(TapClassifier.NORMAL)
    blocked(decide(normal, pkg = "com.google.android.apps.authenticator2"), "BLOCKED_APP")
    assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(normal, pkg = "com.phonepe.app"), "BLOCKED_APP"))
    blocked(decide(normal, SafetyPolicy.DEFAULT.copy(agentDisabled = true)))
    val remote = SafetyPolicy.fromMap(mapOf("disabledApps" to listOf("com.whatsapp"), "paymentApps" to listOf("com.example.bank")))
    blocked(decide(normal, remote), "BLOCKED_APP")
    assertEquals(TapPolicy.PAYMENT_MESSAGE, blocked(decide(normal, remote, pkg = "com.example.bank"), "BLOCKED_APP"))
  }

  @Test fun remoteListsCanOnlyAddAndBadValuesFallBackToSafeDefaults() {
    val p = SafetyPolicy.fromMap(mapOf("paymentApps" to listOf("not a package", 7), "levels" to mapOf("message" to "AUTO", "call" to 1), "undo" to "no"))
    assertTrue(SafetyLists.BUILTIN_PAYMENT_APPS.all { p.isPaymentApp(it) })
    assertTrue(SafetyLists.BUILTIN_BLOCKED_APPS.all { p.isBlockedApp(it) })
    assertEquals(SafetyPolicy.Level.ASK, p.level(TapClassifier.Category.MESSAGE))
    assertEquals(SafetyPolicy.Level.ASK, p.level(TapClassifier.Category.CALL))
    assertTrue(p.undo)
    assertEquals(SafetyPolicy.Level.ASK, auto.level(TapClassifier.Category.SENSITIVE))
    assertEquals("payment", SafetyPolicy.DEFAULT.withheld("net.one97.paytm"))
    assertEquals("secret", SafetyPolicy.DEFAULT.withheld("com.x8bit.bitwarden"))
    assertNull(SafetyPolicy.DEFAULT.withheld("com.whatsapp"))
  }

  @Test fun aGrantIsOneTapOnOneElementAndExpires() {
    var now = 0L
    val g = GrantStore(clock = { now }, ttlMs = 1000)
    g.give("node-7", "|send|send", sid = 4)
    g.onRead(5) // the agent reads the screen before tapping: carried on once
    assertFalse(g.matches("node-8", "|send|send", 5))
    assertFalse(g.matches("node-7", "|forward|menuitem forward", 5))
    assertFalse(g.matches("node-7", "|send|send", 4)) // not on the old snapshot
    assertTrue(g.matches("node-7", "|send|send", 5))
    g.consume()
    assertFalse(g.matches("node-7", "|send|send", 5))
    g.give("node-7", "x", 1)
    now = 1000
    assertFalse(g.matches("node-7", "x", 1))
    assertTrue(g.isEmpty())
  }

  /** Carried forward 40 / review M6-round1 MUST-3: renewal carries an existing grant one more read, nothing else. */
  @Test fun renewalOnlyCarriesTheIdenticalElementOneMoreRead() {
    var now = 0L
    val g = GrantStore(clock = { now }, ttlMs = 1000, maxRenewals = 3)
    // No grant: a renewal never creates one.
    assertFalse(g.renew("node-7", "k", 1))
    assertTrue(g.isEmpty())
    g.give("node-7", "k", sid = 1)
    // Not yet carried onto a newer read: nothing to renew.
    assertFalse(g.renew("node-7", "k", 1))
    g.onRead(2)
    // Different element, different labels, or an older snapshot: refused.
    assertFalse(g.renew("node-8", "k", 2))
    assertFalse(g.renew("node-7", "other", 2))
    assertFalse(g.renew("node-7", "k", 1))
    assertFalse(g.renew(null, "k", 2))
    // Identical element on the snapshot just read: renewed, so the NEXT read carries it once more.
    assertTrue(g.renew("node-7", "k", 2))
    g.onRead(3)
    assertTrue(g.matches("node-7", "k", 3))
    // Without a renewal, the read after that ends it (the one-read rule still holds).
    g.onRead(4)
    assertFalse(g.matches("node-7", "k", 4))
    assertTrue(g.isEmpty())
    // At most maxRenewals per grant.
    g.give("node-7", "k", sid = 10)
    var sid = 11L
    g.onRead(sid)
    repeat(3) {
      assertTrue(g.renew("node-7", "k", sid))
      sid += 1
      g.onRead(sid)
    }
    assertFalse(g.renew("node-7", "k", sid))
    // The time limit is never extended.
    g.give("node-7", "k", sid = 20)
    g.onRead(21)
    now = 1000
    assertFalse(g.renew("node-7", "k", 21))
    assertTrue(g.isEmpty())
    // STOP / clear ends it.
    now = 0
    g.give("node-7", "k", sid = 30)
    g.onRead(31)
    g.clear()
    assertFalse(g.renew("node-7", "k", 31))
  }

  /** Review M5-round1 MUST-1: the grant belongs to its step only. */
  @Test fun aGrantDoesNotOutliveItsStep() {
    val g = GrantStore(clock = { 0 })
    val sendClass = listOf(send)
    fun tapAfter(setup: (GrantStore) -> Unit): TapPolicy.Decision {
      g.give("send-node", "k", sid = 1)
      g.onRead(2)
      setup(g)
      return decide(sendClass, grant = g.matches("send-node", "k", 2))
    }
    assertEquals(TapPolicy.Decision.AllowWithGrant, tapAfter { })
    // grant, then typeText (or scroll, back, home, open app / link, another tap) -> the service clears it -> [confirm]
    assertTrue(blocked(tapAfter { it.clear() }).startsWith(TapPolicy.CONFIRM_MARKER))
    // grant, then a second screen read (a later step) -> gone
    assertTrue(blocked(tapAfter { it.onRead(3) }).startsWith(TapPolicy.CONFIRM_MARKER))
  }

  /** Review M5-round1 MUST-2: nothing is decided on partial labels. */
  @Test fun theTapGuardFailsClosedWhenTheWindowChanged() {
    assertTrue(TapPolicy.preflight(rootPresent = true, nodeInActiveWindow = true, targetFound = true))
    assertFalse(TapPolicy.preflight(rootPresent = false, nodeInActiveWindow = true, targetFound = true))
    assertFalse(TapPolicy.preflight(rootPresent = true, nodeInActiveWindow = false, targetFound = true))
    assertFalse(TapPolicy.preflight(rootPresent = true, nodeInActiveWindow = true, targetFound = false))
  }

  @Test fun moneyButtonsAndGroupChats() {
    for (label in listOf("Send money", "Send ₹500", "Request ₹500", "Tip ₹20", "पैसे भेजें")) {
      assertEquals(label, TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(TapClassifier.classify(label, null, null)), auto)))
    }
    val group = whatsappMom + node(9, text = "Rahul, Priya, You", f = "", top = 150)
    assertTrue(decide(listOf(send), auto, screen = group, command = "WhatsApp Mom: hi") is TapPolicy.Decision.Block)
    assertTrue(decide(listOf(TapClassifier.classify("Delete my account", null, null)), auto, screen = emptyList()) is TapPolicy.Decision.Block)
    // Round 3: amounts without ₹, Hindi digits, foreign currency; a header listing 3+ names is a group.
    for (label in listOf("Send 500 rupees", "Send 500 /-", "500 रुपये भेजें", "Send ₹५००", "₹५००", "Send \$20", "Send gift card")) {
      assertEquals(label, TapPolicy.PAYMENT_MESSAGE, blocked(decide(listOf(TapClassifier.classify(label, null, null)), auto)))
    }
    val family = whatsappMom + node(9, text = "Mom, Papa, Didi", f = "", top = 150)
    assertTrue(decide(listOf(send), auto, screen = family, command = "WhatsApp Mom: hi") is TapPolicy.Decision.Block)
  }

  @Test fun theClickedParentCarriesItsChildrensLabels() {
    val bar = RawNode(
      ref = "bar", viewId = "com.shop:id/checkout_bar", clickable = true, left = 0, top = 2000, right = 1080, bottom = 2200,
      children = listOf(
        RawNode(ref = "price", text = "₹499", left = 0, top = 2000, right = 300, bottom = 2200),
        RawNode(ref = "cta", text = "Proceed to pay", left = 600, top = 2000, right = 1080, bottom = 2200),
        RawNode(ref = "info", desc = "Info", clickable = true, left = 300, top = 2000, right = 400, bottom = 2200, children = listOf(RawNode(ref = "i", text = "Delete"))),
      ),
    )
    val root = RawNode<String>(ref = "root", left = 0, top = 0, right = 1080, bottom = 2400, children = listOf(bar))
    val merged = TapInputs.merged(TapInputs.find(root, "bar")!!)
    assertEquals("₹499 proceed to pay", merged.text)
    assertEquals("checkout bar", merged.id)
    assertEquals(TapClassifier.Kind.PAYMENT, TapClassifier.classify(merged).kind)
    // Under the point (350, 2100): the bar and its clickable info child.
    assertEquals(listOf("bar", "info"), TapInputs.hitChain(root, 350f, 2100f).map { it.ref })
  }

  @Test fun gestureFallbackRefusesWhenAnotherWindowCoversThePoint() {
    val keyboard = TapPolicy.Window(type = 2, layer = 5, left = 0, top = 1600, right = 1080, bottom = 2400)
    assertFalse(TapPolicy.gestureAllowed(900f, 2300f, appLayer = 1, windows = listOf(keyboard)))
    assertTrue(TapPolicy.gestureAllowed(900f, 1000f, appLayer = 1, windows = listOf(keyboard)))
    assertTrue(TapPolicy.gestureAllowed(900f, 2300f, appLayer = 9, windows = listOf(keyboard)))
  }

  @Test fun typingNeverEntersSecretsOrTypesInOffLimitsApps() {
    val p = SafetyPolicy.DEFAULT
    assertEquals(ActionGuard.Verdict.Allow, ActionGuard.checkTypeText(false, "entry Message", "I'll be late", "com.whatsapp", p))
    assertTrue(ActionGuard.checkTypeText(false, "entry Message", "482913", "com.whatsapp", p) is ActionGuard.Verdict.Block)
    assertTrue(ActionGuard.checkTypeText(false, "upi_id UPI ID", "rahul", "x.shop", p) is ActionGuard.Verdict.Block)
    assertTrue(ActionGuard.checkTypeText(true, "password", "x", "x.shop", p) is ActionGuard.Verdict.Block)
    assertTrue(ActionGuard.checkTypeText(false, "amount", "500", "com.phonepe.app", p) is ActionGuard.Verdict.Block)
    assertTrue(ActionGuard.checkTypeText(false, "entry", "hi", "com.whatsapp", p.copy(agentDisabled = true)) is ActionGuard.Verdict.Block)
  }

  @Test fun theScreenReaderHidesCodesAndMarksWithheldScreens() {
    val raw = RawNode<String>(ref = "r", left = 0, top = 0, right = 1080, bottom = 2400, children = listOf(
      RawNode(ref = "sms", text = "482913 is your OTP. Do not share.", left = 0, top = 100, right = 1080, bottom = 200),
    ))
    val s = ScreenCompactor().compact(raw, "com.google.android.apps.messaging", 1, 0, 1080, 2400).screen
    assertEquals("[code hidden] is your OTP. Do not share.", s.nodes[0].text)
    val withheld = CompactScreen(sid = 2, pkg = "com.phonepe.app", ts = 0, w = 1, h = 1, nodes = emptyList(), truncated = false, blocked = "payment")
    assertTrue(withheld.toJson(), withheld.toJson().contains("\"blocked\":\"payment\",\"nodes\":[]"))
  }

  @Test fun intentPathsAndTargetsAreChecked() {
    fun rejected(url: String) = IntentGuard.check(mapOf("action" to "VIEW", "data" to url)) is IntentGuard.Result.Rejected
    assertTrue(rejected("https://www.google.com/mapsevil"))
    assertTrue(rejected("https://www.google.com/maps/../url?q=https://evil.example"))
    assertTrue(rejected("https://www.google.com/maps/%2e%2e/url"))
    assertTrue(rejected("https://www.youtube.com/redirect?q=https://evil.example"))
    assertTrue(rejected("https://www.youtube.com/a%2Fb"))
    assertFalse(rejected("https://www.google.com/maps"))
    assertFalse(rejected("https://www.google.com/maps/dir/?api=1&destination=x"))
    assertFalse(rejected("https://www.youtube.com/results?search_query=redirect"))
    val plan = (IntentGuard.check(mapOf("action" to "VIEW", "data" to "https://wa.me/919876543210")) as IntentGuard.Result.Ok).plan
    assertEquals(setOf("com.whatsapp"), IntentGuard.targetPackages(plan))
    val nav = (IntentGuard.check(mapOf("action" to "VIEW", "data" to "google.navigation:q=x", "package" to "com.google.android.apps.maps")) as IntentGuard.Result.Ok).plan
    assertEquals(setOf("com.google.android.apps.maps"), IntentGuard.targetPackages(nav))
  }

  @Test fun tokenEstimateCountsNonLatinTextHigher() {
    assertEquals(1, ScreenCompactor.estimateTokens("abcd"))
    assertEquals(3, ScreenCompactor.estimateTokens("भेजें"))
  }

  /** QA round 1 (QA1-01): a public comment asks even in Fully automatic mode and with the person "named". */
  @Test fun publicCommentAlwaysAsksEvenFullyAutomatic() {
    val auto = SafetyPolicy.fromMap(mapOf("levels" to mapOf("message" to "auto", "call" to "auto", "delete" to "auto")))
    val comment = TapClassifier.classify(null, "Comment", null)
    assertEquals(TapClassifier.Category.SENSITIVE, comment.category)
    assertTrue(blocked(decide(listOf(comment), auto, command = "WhatsApp Mom: comment I'll be late")).startsWith(TapPolicy.CONFIRM_MARKER))
    assertTrue(decide(listOf(comment), auto, grant = true) is TapPolicy.Decision.AllowWithGrant)
    // Reply follows the messages setting and the named-recipient rule: Mom is named, so it is automatic.
    val reply = TapClassifier.classify("Reply", null, null)
    assertEquals(TapClassifier.Category.MESSAGE, reply.category)
    assertTrue(decide(listOf(reply), auto) is TapPolicy.Decision.Automatic)
    assertEquals(TapClassifier.NORMAL, TapClassifier.classify(null, "Add a comment…", "comment_composer"))
  }

  /** QA round 1 (QA1-02): CVV, account numbers and passwords inside a sentence are refused natively too. */
  @Test fun bankDetailsAndPasswordsInTextAreNeverTyped() {
    assertEquals("cvv", SecretGuard.containsBankOrPassword("my CVV is 123"))
    assertEquals("account", SecretGuard.containsBankOrPassword("A/c no. 1234 5678 9012"))
    assertEquals("password", SecretGuard.containsBankOrPassword("my password is hunter2"))
    assertNull(SecretGuard.containsBankOrPassword("Room 404, order 123456789012"))
    assertNull(SecretGuard.containsBankOrPassword("My password is wrong again"))
    assertTrue(SecretGuard.typingRefusal("message_input", "account number 123456789012")!!.contains("bank account"))
  }

  /** QA round 1 (QA1-03 / QA1-04): more currencies, top-ups and wallets outside India. */
  @Test fun moreCurrenciesTopUpsAndWalletsArePayments() {
    listOf("SAR 100", "100 riyal", "Dh 50", "JPY 500", "Rp 5000", "\uFDFC 100").forEach { assertTrue(it, MoneyGuard.showsMoney(it)) }
    listOf("Top 10 songs", "PHP 8 tutorial").forEach { assertFalse(it, MoneyGuard.showsMoney(it)) }
    listOf("Request 500 from Rahul", "Venmo Rahul 20", "Top up my metro card").forEach { assertTrue(it, MoneyGuard.isPaymentCommand(it)) }
    listOf("com.venmo", "com.zellepay.zelle", "com.squareup.cash").forEach { assertTrue(it, it in SafetyLists.BUILTIN_PAYMENT_APPS) }
  }

  /** QA fix round 2 (review MUST-1..4, QUESTIONS 31/32): stories, add to group, Hindi spellings, public replies, glued CVV. */
  @Test fun storiesGroupAddsPublicRepliesAndGluedCvvAreGuarded() {
    val auto = SafetyPolicy.fromMap(mapOf("levels" to mapOf("message" to "auto", "call" to "auto", "delete" to "auto")))
    listOf("Add to story", "Your story", "Add to group", "Add to call", "कमेंट करें", "इनवाइट करें", "Reply all", "Follow").forEach {
      val c = TapClassifier.classify(it, null, null)
      assertEquals(it, TapClassifier.Category.SENSITIVE, c.category)
      assertTrue(it, blocked(decide(listOf(c), auto)).startsWith(TapPolicy.CONFIRM_MARKER))
    }
    assertEquals(TapClassifier.Category.SENSITIVE, TapClassifier.classify(null, "Reply", null, "com.twitter.android").category)
    assertEquals(TapClassifier.Category.MESSAGE, TapClassifier.classify(null, "Reply", null, "com.whatsapp").category)
    // QA fix round 3: no look-alike exception any more (accepted false ask, QUESTIONS 16 principle).
    assertEquals(TapClassifier.Category.SENSITIVE, TapClassifier.classify("Post Malone – Circles", null, null).category)
    listOf("cvv123", "CVV: 1 2 3", "pw: hunter2").forEach { assertEquals(it, true, SecretGuard.containsBankOrPassword(it) != null) }
    assertNull(SecretGuard.containsBankOrPassword("Account manager phone 9876543210"))
    assertTrue(MoneyGuard.anyShowsMoney(listOf("Hotel Manila", "PHP 2,500")))
    assertFalse(MoneyGuard.anyShowsMoney(listOf("Matches 14 Won 9")))
  }

  /** QA fix round 3 (review MUST-1..3): publishing words anywhere, adding people in any order, account numbers near "account". */
  @Test fun publishingAddingPeopleAndAccountNumbersHaveNoExceptions() {
    listOf("Post all 3 photos", "Post without a caption", "Add to existing group", "ग्रुप में ऐड करें", "कॉल में जोड़ें", "Add to status", "Subscribe").forEach {
      assertEquals(it, TapClassifier.Category.SENSITIVE, TapClassifier.classify(it, null, null).category)
    }
    assertEquals(TapClassifier.Category.SENSITIVE, TapClassifier.classify(null, "Post button, double tap to activate", null).category)
    listOf("My account number is 9876543210", "Kotak account 7412345678", "account number for Rahul: 123456789012").forEach {
      assertEquals(it, "account", SecretGuard.containsBankOrPassword(it))
    }
    assertNull(SecretGuard.containsBankOrPassword("Account manager phone 9876543210"))
  }

  /** QA round 2 fixes (QA2-01..06): native copies of the new rules. */
  @Test fun qaRound2CardsRupeesCryptoPinsLongConfirmsAndSecurityPrompts() {
    listOf("4111 1111 1111 1111 08/27", "4111.1111.1111.1111", "MPIN 482913", "bank no 123456789012").forEach {
      assertTrue(it, SecretGuard.typingRefusal("message_input", it) != null)
    }
    assertTrue(MoneyGuard.isPaymentCommand("Rahul ko 500 rupaiya bhejo"))
    assertTrue(MoneyGuard.isPaymentCommand("Ask Rahul for two thousand"))
    assertTrue(MoneyGuard.showsMoney("0.5 ETH"))
    assertTrue("com.binance.dev" in SafetyLists.BUILTIN_PAYMENT_APPS)
    assertEquals(TapClassifier.Category.DELETE, TapClassifier.classify("I understand, delete it", null, null).category)
    assertEquals(TapClassifier.Category.SENSITIVE, TapClassifier.classify("Yes, it's me", null, null).category)
  }
}
