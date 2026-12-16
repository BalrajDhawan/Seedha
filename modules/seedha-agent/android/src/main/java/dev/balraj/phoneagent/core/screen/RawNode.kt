package dev.balraj.phoneagent.core.screen

/**
 * A platform-neutral copy of one accessibility node. The Android service converts
 * AccessibilityNodeInfo into RawNode so the compaction logic stays pure Kotlin and
 * can be tested on the JVM. [ref] carries the original node (or anything else the
 * caller needs to act on it later).
 */
data class RawNode<T>(
  val ref: T?,
  val viewId: String? = null,
  val text: String? = null,
  val desc: String? = null,
  val className: String? = null,
  val left: Int = 0,
  val top: Int = 0,
  val right: Int = 0,
  val bottom: Int = 0,
  val visible: Boolean = true,
  val clickable: Boolean = false,
  val editable: Boolean = false,
  val scrollable: Boolean = false,
  val password: Boolean = false,
  /** A switch / checkbox / radio that is on (AGT-1: the AI must see whether dark mode is already on). */
  val checked: Boolean = false,
  val children: List<RawNode<T>> = emptyList(),
) {
  val width: Int get() = right - left
  val height: Int get() = bottom - top
}
