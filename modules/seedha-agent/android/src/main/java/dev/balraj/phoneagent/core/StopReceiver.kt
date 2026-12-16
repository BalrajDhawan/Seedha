package dev.balraj.phoneagent.core

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** "Stop" action on the task notification. Same effect as the STOP pill. */
class StopReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    AgentRuntime.requestStop()
  }
}
