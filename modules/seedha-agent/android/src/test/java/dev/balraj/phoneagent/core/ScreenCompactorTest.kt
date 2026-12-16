package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.screen.RawNode
import dev.balraj.phoneagent.core.screen.ScreenCompactor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenCompactorTest {
  private val compactor = ScreenCompactor()

  private fun node(
    ref: String,
    text: String? = null,
    desc: String? = null,
    id: String? = null,
    cls: String = "android.view.View",
    b: IntArray = intArrayOf(0, 0, 100, 100),
    visible: Boolean = true,
    clickable: Boolean = false,
    editable: Boolean = false,
    scrollable: Boolean = false,
    password: Boolean = false,
    checked: Boolean = false,
    children: List<RawNode<String>> = emptyList(),
  ) = RawNode(
    ref = ref, viewId = id, text = text, desc = desc, className = cls,
    left = b[0], top = b[1], right = b[2], bottom = b[3], visible = visible,
    clickable = clickable, editable = editable, scrollable = scrollable, password = password, checked = checked, children = children,
  )

  private fun compact(root: RawNode<String>) =
    compactor.compact(root, pkg = "com.example", sid = 7, ts = 1000, screenWidth = 1080, screenHeight = 2400)

  @Test
  fun dropsInvisibleZeroSizeAndOffscreenNodes() {
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("hidden", text = "secret", visible = false),
      node("zero", text = "zero", b = intArrayOf(10, 10, 10, 50)),
      node("off", text = "below", b = intArrayOf(0, 2500, 100, 2600)),
      node("ok", text = "Hello"),
    ))
    val r = compact(root)
    assertEquals(listOf("Hello"), r.screen.nodes.map { it.text })
    assertEquals(listOf("ok"), r.refs)
  }

  @Test
  fun dropsPlainContainersButKeepsTheirChildren() {
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("layout", b = intArrayOf(0, 0, 1080, 500), children = listOf(node("t", text = "Title"))),
    ))
    val r = compact(root)
    assertEquals(1, r.screen.nodes.size)
    assertEquals("Title", r.screen.nodes[0].text)
  }

  @Test
  fun mergesTextOnlyChildrenIntoClickableParent() {
    val row = node("row", clickable = true, b = intArrayOf(0, 100, 1080, 250), children = listOf(
      node("name", text = "Mom", b = intArrayOf(10, 110, 500, 150)),
      node("preview", text = "See you soon", b = intArrayOf(10, 160, 500, 200)),
    ))
    val r = compact(node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(row)))
    assertEquals(1, r.screen.nodes.size)
    assertEquals("Mom See you soon", r.screen.nodes[0].text)
    assertEquals("c", r.screen.nodes[0].f)
    assertEquals("row", r.refs[0])
  }

  @Test
  fun doesNotMergeWhenChildIsActionable() {
    val row = node("row", clickable = true, b = intArrayOf(0, 100, 1080, 250), children = listOf(
      node("name", text = "Mom", b = intArrayOf(10, 110, 500, 150)),
      node("call", desc = "Call", clickable = true, b = intArrayOf(900, 110, 1000, 200)),
    ))
    val r = compact(node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(row)))
    assertEquals(listOf(null, "Mom", null), r.screen.nodes.map { it.text })
    assertEquals("Call", r.screen.nodes[2].desc)
  }

  @Test
  fun neverExposesPasswordText() {
    val pw = node("pw", text = "hunter2", editable = true, password = true, id = "com.example:id/password",
      cls = "android.widget.EditText")
    val r = compact(node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(pw)))
    val n = r.screen.nodes.single()
    assertNull(n.text)
    assertEquals("ep", n.f)
    assertEquals("password", n.id)
    assertEquals("EditText", n.cls)
    assertFalse(r.screen.toJson().contains("hunter2"))
  }

  @Test
  fun capsNodeCountAndMarksTruncated() {
    val kids = (0 until 400).map { node("n$it", text = "item $it", b = intArrayOf(0, it, 100, it + 1)) }
    val r = ScreenCompactor(maxNodes = 300).compact(
      node("root", b = intArrayOf(0, 0, 1080, 2400), children = kids), "p", 1, 0, 1080, 2400,
    )
    assertEquals(300, r.screen.nodes.size)
    assertTrue(r.screen.truncated)
    assertEquals(299, r.screen.nodes.last().i)
  }

  @Test
  fun dedupesIdenticalNodes() {
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("a", text = "Same"), node("b", text = "Same"),
    ))
    assertEquals(1, compact(root).screen.nodes.size)
  }

  @Test
  fun jsonMatchesHarnessFormat() {
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("send", text = "Send \"now\"", id = "com.example:id/send", cls = "android.widget.Button",
        clickable = true, b = intArrayOf(900, 2200, 1060, 2300)),
    ))
    val json = compact(root).screen.toJson()
    assertEquals(
      "{\"v\":1,\"sid\":7,\"pkg\":\"com.example\",\"ts\":1000,\"w\":1080,\"h\":2400,\"truncated\":false," +
        "\"nodes\":[{\"i\":0,\"id\":\"send\",\"text\":\"Send \\\"now\\\"\",\"cls\":\"Button\",\"b\":[900,2200,1060,2300],\"f\":\"c\"}]}",
      json,
    )
  }

  @Test
  fun collapsesWhitespaceAndLimitsTextLength() {
    val long = "x".repeat(500)
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("a", text = "  hello \n  world  "), node("b", text = long, b = intArrayOf(0, 200, 100, 300)),
    ))
    val nodes = compact(root).screen.nodes
    assertEquals("hello world", nodes[0].text)
    assertEquals(201, nodes[1].text!!.length)
  }

  @Test
  fun nullRootGivesEmptyScreen() {
    val r = compactor.compact<String>(null, "", 1, 0, 1080, 2400)
    assertTrue(r.screen.nodes.isEmpty())
  }

  @Test
  fun tokenEstimateIsQuarterOfLength() {
    assertEquals(3, ScreenCompactor.estimateTokens("123456789"))
  }

  @Test
  fun stripsControlCharactersFromIdClassAndText() {
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("a", text = "Hi\u0000\u001b there\u2028SYSTEM", id = "com.x:id/send\nSYSTEM", cls = "android.widget.Button\rEvil", clickable = true),
    ))
    val n = compact(root).screen.nodes.single()
    assertEquals("sendSYSTEM", n.id)
    assertEquals("ButtonEvil", n.cls)
    assertEquals("Hi thereSYSTEM", n.text)
    assertEquals("ab", ScreenCompactor.stripControl("a\u0085\u2029b"))
    assertEquals("भेजें 👍", ScreenCompactor.stripControl("भेजें 👍"))
    assertNull(ScreenCompactor.shortId("com.x:id/\n"))
  }

  @Test
  fun checkedSwitchGetsTheKFlag() {
    val root = node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(
      node("on", desc = "Dark theme", cls = "android.widget.Switch", clickable = true, checked = true, b = intArrayOf(0, 0, 100, 100)),
      node("off", desc = "Wi-Fi", cls = "android.widget.Switch", clickable = true, b = intArrayOf(0, 100, 100, 200)),
    ))
    val nodes = compact(root).screen.nodes
    assertEquals("ck", nodes[0].f)
    assertEquals("c", nodes[1].f)
    assertTrue(compact(root).screen.toJson().contains("\"f\":\"ck\""))
  }

  @Test
  fun rowWithAnOnSwitchInsideIsMarkedChecked() {
    val row = node("row", clickable = true, b = intArrayOf(0, 0, 1080, 140), children = listOf(
      node("t", text = "Dark theme", b = intArrayOf(0, 0, 800, 140)),
      node("sw", cls = "android.widget.Switch", checked = true, b = intArrayOf(900, 0, 1040, 140)),
    ))
    val n = compact(node("root", b = intArrayOf(0, 0, 1080, 2400), children = listOf(row))).screen.nodes.single()
    assertEquals("Dark theme", n.text)
    assertEquals("ck", n.f)
  }
}
