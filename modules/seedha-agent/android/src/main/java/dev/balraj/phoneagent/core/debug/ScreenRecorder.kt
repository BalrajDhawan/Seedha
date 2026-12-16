package dev.balraj.phoneagent.core.debug

/**
 * Keeps the last [capacity] screen trees (compact JSON) in memory so a debug report
 * can show what the agent saw. Memory only: nothing is written to disk.
 */
class ScreenRecorder(private val capacity: Int = 20) {
  private val buffer = ArrayDeque<String>(capacity)

  @Synchronized
  fun record(json: String) {
    if (buffer.size == capacity) buffer.removeFirst()
    buffer.addLast(json)
  }

  @Synchronized
  fun snapshot(): List<String> = buffer.toList()

  @Synchronized
  fun clear() = buffer.clear()
}
