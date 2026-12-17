package dev.balraj.phoneagent.core.screen

import dev.balraj.phoneagent.core.guard.SecretGuard

/**
 * Turns a full accessibility tree into the compact element list sent to the AI (AGT-5).
 *
 * Rules:
 *  1. Drop invisible nodes, zero-size nodes and nodes fully outside the screen (with their subtree).
 *  2. Keep a node only if it is actionable (clickable / editable / scrollable) or carries text/desc.
 *     Plain layout containers disappear; their children are promoted.
 *  3. Text-only children of a clickable node are merged into that node's text (a list row
 *     "Mom / Hi there / 10:30" becomes one tappable element) and not emitted separately.
 *  4. Password fields never expose their text, and one-time codes are hidden (SAFE-4).
 *  5. Exact duplicates (same text, desc and bounds) are emitted once.
 *  6. At most [maxNodes] elements; `truncated` tells the AI there was more.
 */
class ScreenCompactor(
  private val maxNodes: Int = 300,
  private val maxTextLength: Int = 200,
) {
  data class Result<T>(val screen: CompactScreen, val refs: List<T?>)

  fun <T> compact(
    root: RawNode<T>?,
    pkg: String,
    sid: Long,
    ts: Long,
    screenWidth: Int,
    screenHeight: Int,
  ): Result<T> {
    val nodes = ArrayList<CompactNode>()
    val refs = ArrayList<T?>()
    val seen = HashSet<String>()
    var truncated = false

    fun visit(node: RawNode<T>) {
      if (truncated) return
      if (!node.visible || node.width <= 0 || node.height <= 0) return
      if (node.right <= 0 || node.bottom <= 0 || node.left >= screenWidth || node.top >= screenHeight) return

      val actionable = node.clickable || node.editable || node.scrollable
      var text = clean(node.text)
      val desc = clean(node.desc)
      var mergedChildren = false
      var checked = node.checked

      if (node.clickable && !node.editable && node.children.isNotEmpty() && node.children.all { isTextOnlySubtree(it) }) {
        val childTexts = node.children.flatMap { collectTexts(it) }
        if (childTexts.isNotEmpty()) {
          text = clean(listOfNotNull(text).plus(childTexts).distinct().joinToString(" "))
        }
        // A settings row whose (non-clickable) switch is on: the row carries the "on" state.
        checked = checked || node.children.any { anyChecked(it) }
        mergedChildren = true
      }
      if (node.password) text = null

      if (actionable || text != null || desc != null) {
        val key = "${text}|${desc}|${node.left},${node.top},${node.right},${node.bottom}"
        if (seen.add(key)) {
          if (nodes.size >= maxNodes) {
            truncated = true
            return
          }
          val flags = buildString {
            if (node.clickable) append('c')
            if (node.editable) append('e')
            if (node.scrollable) append('s')
            if (node.password) append('p')
            if (checked) append('k')
          }
          nodes.add(
            CompactNode(
              i = nodes.size,
              id = shortId(node.viewId),
              text = text,
              desc = desc,
              cls = shortClass(node.className),
              b = intArrayOf(node.left, node.top, node.right, node.bottom),
              f = flags,
            ),
          )
          refs.add(node.ref)
        }
      }
      if (!mergedChildren) node.children.forEach { visit(it) }
    }

    root?.let { visit(it) }
    // SAFE-4 (M5 round 2): on a screen that talks about codes, a bare "4829" element is a code too.
    val codeContext = SecretGuard.hasCodeContext(nodes.flatMap { listOfNotNull(it.text, it.desc, it.id) })
    val safeNodes = if (!codeContext) nodes else nodes.map { n ->
      n.copy(text = n.text?.let { SecretGuard.redactBareCode(it, true) }, desc = n.desc?.let { SecretGuard.redactBareCode(it, true) })
    }
    return Result(
      CompactScreen(sid = sid, pkg = pkg, ts = ts, w = screenWidth, h = screenHeight, nodes = safeNodes, truncated = truncated),
      refs,
    )
  }

  private fun <T> isTextOnlySubtree(node: RawNode<T>): Boolean =
    !node.clickable && !node.editable && !node.scrollable && !node.password &&
      node.children.all { isTextOnlySubtree(it) }

  private fun <T> anyChecked(node: RawNode<T>): Boolean =
    node.visible && (node.checked || node.children.any { anyChecked(it) })

  private fun <T> collectTexts(node: RawNode<T>): List<String> {
    if (!node.visible) return emptyList()
    val own = listOfNotNull(clean(node.text) ?: clean(node.desc))
    return own + node.children.flatMap { collectTexts(it) }
  }

  private fun clean(s: String?): String? {
    if (s == null) return null
    // SAFE-4: one-time codes never leave the phone's screen reader.
    val t = SecretGuard.redactCodes(stripControl(s.replace(Regex("\\s+"), " ")).trim())
    if (t.isEmpty()) return null
    return if (t.length > maxTextLength) t.substring(0, maxTextLength) + "…" else t
  }

  companion object {
    /**
     * Removes control characters (C0, DEL, C1) and line/paragraph separators. Ids, class names
     * and package names are not quoted in the text sent to the AI, so a raw newline there could
     * start a fake instruction line (AGT-8; the JS formatter strips them as well).
     */
    fun stripControl(s: String): String =
      s.filterNot { it.isISOControl() || it == '\u2028' || it == '\u2029' }

    fun shortId(viewId: String?): String? {
      if (viewId.isNullOrBlank()) return null
      val slash = viewId.lastIndexOf('/')
      val id = stripControl(if (slash >= 0) viewId.substring(slash + 1) else viewId)
      return id.ifBlank { null }
    }

    fun shortClass(className: String?): String? {
      if (className.isNullOrBlank()) return null
      val dot = className.lastIndexOf('.')
      val cls = stripControl(if (dot >= 0) className.substring(dot + 1) else className)
      return cls.ifBlank { null }
    }

    /**
     * Rough token estimate, logged for cost tracking (AGT-5): ~4 characters per token for ASCII,
     * ~2 for everything else (Devanagari, emoji) — same rule as src/agent/screen.ts.
     */
    fun estimateTokens(json: String): Int {
      val other = json.count { it.code > 127 }
      return Math.ceil((json.length - other) / 4.0 + other / 2.0).toInt()
    }
  }
}
