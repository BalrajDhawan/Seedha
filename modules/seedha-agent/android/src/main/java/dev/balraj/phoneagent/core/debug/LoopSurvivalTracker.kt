package dev.balraj.phoneagent.core.debug

/**
 * Records loop ticks for the AGT-9 background test and summarises them.
 * Pure Kotlin so the maths is unit-tested; the native loop feeds it real timestamps.
 */
class LoopSurvivalTracker(
  private val startedAtMs: Long,
  private val durationMs: Long,
  private val intervalMs: Long,
) {
  private var lastTickMs = startedAtMs
  private var maxGapMs = 0L
  var ticks = 0
    private set
  var screenReads = 0
    private set
  private val packagesSeen = LinkedHashSet<String>()

  fun tick(nowMs: Long, screenPackage: String?) {
    ticks++
    maxGapMs = maxOf(maxGapMs, nowMs - lastTickMs)
    lastTickMs = nowMs
    if (screenPackage != null) {
      screenReads++
      if (packagesSeen.size < 20) packagesSeen.add(screenPackage)
    }
  }

  fun isFinished(nowMs: Long) = nowMs - startedAtMs >= durationMs

  /** Survived = ran the full duration and never stalled longer than 5 intervals (min 10 s). */
  fun toJson(finishedAtMs: Long, completed: Boolean): String {
    val expected = (durationMs / intervalMs).toInt()
    val stallLimit = maxOf(10_000L, intervalMs * 5)
    val survived = completed && maxGapMs <= stallLimit
    return buildString {
      append("{\"mode\":\"native\"")
      append(",\"startedAt\":").append(startedAtMs)
      append(",\"finishedAt\":").append(finishedAtMs)
      append(",\"durationMs\":").append(durationMs)
      append(",\"intervalMs\":").append(intervalMs)
      append(",\"ticks\":").append(ticks)
      append(",\"expectedTicks\":").append(expected)
      append(",\"maxGapMs\":").append(maxGapMs)
      append(",\"screenReads\":").append(screenReads)
      append(",\"packagesSeen\":[")
      append(packagesSeen.joinToString(",") { dev.balraj.phoneagent.core.screen.Json.quote(it) })
      append("]")
      append(",\"completed\":").append(completed)
      append(",\"survived\":").append(survived)
      append('}')
    }
  }
}
