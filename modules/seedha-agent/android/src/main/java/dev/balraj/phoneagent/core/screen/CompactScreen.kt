package dev.balraj.phoneagent.core.screen

/**
 * One element of the compact screen JSON (format v1, see docs/architecture/native-module.md).
 * Field names are short on purpose: every character costs tokens.
 *  i     index, used by tap/type/scroll for this snapshot
 *  id    view id without the package prefix ("com.app:id/send" -> "send")
 *  text  visible text (merged from text-only children); never the text of a password field
 *  desc  content description
 *  cls   short class name ("android.widget.Button" -> "Button")
 *  b     bounds [left, top, right, bottom] in screen pixels
 *  f     flags: c = clickable, e = editable, s = scrollable, p = password, k = checked (switch/checkbox on)
 */
data class CompactNode(
  val i: Int,
  val id: String?,
  val text: String?,
  val desc: String?,
  val cls: String?,
  val b: IntArray,
  val f: String,
)

data class CompactScreen(
  val v: Int = 1,
  val sid: Long,
  val pkg: String,
  val ts: Long,
  val w: Int,
  val h: Int,
  val nodes: List<CompactNode>,
  val truncated: Boolean,
  /**
   * M5: set when the app on screen is off-limits and its contents were withheld (nodes empty):
   * "payment" (SAFE-3), "secret" (SAFE-4 password manager / authenticator), "disabled" (SAFE-5).
   */
  val blocked: String? = null,
) {
  /** Serialises to the exact JSON the JS side and the test harness fixtures use. */
  fun toJson(): String {
    val sb = StringBuilder(256 + nodes.size * 80)
    sb.append("{\"v\":").append(v)
      .append(",\"sid\":").append(sid)
      .append(",\"pkg\":").append(Json.quote(pkg))
      .append(",\"ts\":").append(ts)
      .append(",\"w\":").append(w)
      .append(",\"h\":").append(h)
      .append(",\"truncated\":").append(truncated)
    blocked?.let { sb.append(",\"blocked\":").append(Json.quote(it)) }
    sb.append(",\"nodes\":[")
    nodes.forEachIndexed { n, node ->
      if (n > 0) sb.append(',')
      sb.append("{\"i\":").append(node.i)
      node.id?.let { sb.append(",\"id\":").append(Json.quote(it)) }
      node.text?.let { sb.append(",\"text\":").append(Json.quote(it)) }
      node.desc?.let { sb.append(",\"desc\":").append(Json.quote(it)) }
      node.cls?.let { sb.append(",\"cls\":").append(Json.quote(it)) }
      sb.append(",\"b\":[").append(node.b.joinToString(",")).append(']')
      if (node.f.isNotEmpty()) sb.append(",\"f\":").append(Json.quote(node.f))
      sb.append('}')
    }
    sb.append("]}")
    return sb.toString()
  }
}

/** Minimal JSON string quoting (org.json is not available in plain JVM unit tests). */
object Json {
  fun quote(s: String): String {
    val sb = StringBuilder(s.length + 2)
    sb.append('"')
    for (ch in s) {
      when (ch) {
        '"' -> sb.append("\\\"")
        '\\' -> sb.append("\\\\")
        '\n' -> sb.append("\\n")
        '\r' -> sb.append("\\r")
        '\t' -> sb.append("\\t")
        '\b' -> sb.append("\\b")
        '\u000C' -> sb.append("\\f")
        else -> if (ch < ' ' || ch == ' ' || ch == ' ') {
          sb.append(String.format("\\u%04x", ch.code))
        } else {
          sb.append(ch)
        }
      }
    }
    sb.append('"')
    return sb.toString()
  }
}
