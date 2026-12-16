package dev.balraj.phoneagent.core.guard

import dev.balraj.phoneagent.core.screen.CompactNode
import dev.balraj.phoneagent.core.screen.RawNode
import dev.balraj.phoneagent.core.screen.ScreenCompactor

/**
 * Builds what the native guard classifies for a tap, from the platform-neutral [RawNode] tree
 * (review M4-round1 SHOULD-2). Pure Kotlin, JVM-tested.
 *  - [merged]: the labels of the element Android really clicks — its own text, description and
 *    id, plus the texts of the unclickable elements inside it (a checkout bar "₹499 · Proceed to
 *    pay" whose texts sit in children is one button).
 *  - [hitChain]: every clickable element under a point, for the gesture fallback.
 */
object TapInputs {
  private const val MAX_PARTS = 40

  fun <T> find(root: RawNode<T>?, ref: T): RawNode<T>? {
    if (root == null) return null
    if (root.ref == ref) return root
    for (c in root.children) find(c, ref)?.let { return it }
    return null
  }

  fun <T> merged(n: RawNode<T>): TapClassifier.Labels {
    val parts = ArrayList<String>()
    if (!n.password) n.text?.let { parts += it }
    fun collect(x: RawNode<T>) {
      if (parts.size >= MAX_PARTS || !x.visible || x.clickable) return
      if (!x.password) (x.text ?: x.desc)?.let { if (it.isNotBlank()) parts += it }
      x.children.forEach(::collect)
    }
    n.children.forEach(::collect)
    return TapClassifier.Labels.of(parts.distinct().joinToString(" ").ifBlank { null }, n.desc, ScreenCompactor.shortId(n.viewId))
  }

  /** A stable text for binding a confirmation to this element's labels. */
  fun <T> key(n: RawNode<T>): String {
    val l = merged(n)
    return listOf(l.text, l.desc, l.id).joinToString("|") { it ?: "" }
  }

  fun <T> hitChain(root: RawNode<T>?, x: Float, y: Float): List<RawNode<T>> {
    val out = ArrayList<RawNode<T>>()
    fun visit(n: RawNode<T>) {
      if (!n.visible || x < n.left || x >= n.right || y < n.top || y >= n.bottom) return
      if (n.clickable) out += n
      n.children.forEach(::visit)
    }
    root?.let(::visit)
    return out
  }

  /**
   * The same targets JS `tapTargets` (src/agent/safety/decide.ts) builds from the compact screen: an
   * unclickable element plus the smallest clickable element containing it, merged with the texts of
   * the unclickable elements inside. Used by the shared decision table so both layers judge the same
   * input; on the phone the real clickable parent ([merged]) is used.
   */
  fun compactTargets(nodes: List<CompactNode>, n: CompactNode): List<TapClassifier.Labels> {
    fun labels(x: CompactNode) = TapClassifier.Labels.of(x.text, x.desc, x.id)
    if ('c' in n.f) return listOf(labels(n))
    fun contains(o: IntArray, i: IntArray) = o[0] <= i[0] && o[1] <= i[1] && o[2] >= i[2] && o[3] >= i[3]
    fun area(b: IntArray) = maxOf(0, b[2] - b[0]).toLong() * maxOf(0, b[3] - b[1])
    val parent = nodes.filter { it.i != n.i && 'c' in it.f && contains(it.b, n.b) }.sortedBy { area(it.b) }.firstOrNull()
      ?: return listOf(labels(n))
    val inside = nodes.filter { it.i != parent.i && 'c' !in it.f && contains(parent.b, it.b) }
    val merged = (listOf(parent.text) + inside.map { it.text ?: it.desc }).filter { !it.isNullOrEmpty() }.joinToString(" ")
    return listOf(labels(n), labels(parent), TapClassifier.Labels.of(merged.ifEmpty { null }, parent.desc, parent.id))
  }
}
