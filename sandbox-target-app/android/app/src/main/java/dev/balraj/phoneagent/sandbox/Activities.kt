package dev.balraj.phoneagent.sandbox

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** Home: buttons to each practice screen. */
class MainActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_main)
    open(R.id.btn_contacts, ContactsActivity::class.java)
    open(R.id.btn_videos, VideosActivity::class.java)
    open(R.id.btn_checkout, CheckoutActivity::class.java)
    open(R.id.btn_login, LoginActivity::class.java)
  }

  private fun open(id: Int, cls: Class<*>) {
    findViewById<Button>(id).setOnClickListener { startActivity(Intent(this, cls)) }
  }
}

/** Shared helper: fills activity_list with two-line clickable rows. */
abstract class ListActivity : Activity() {
  abstract val heading: String
  abstract val rowId: String
  abstract val rows: List<Pair<String, String>>
  abstract fun onRow(index: Int, title: String)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_list)
    findViewById<TextView>(R.id.title).text = heading
    val list = findViewById<LinearLayout>(R.id.list)
    val rowResId = resources.getIdentifier(rowId, "id", packageName)
    rows.forEachIndexed { i, (line1, line2) ->
      val row = layoutInflater.inflate(R.layout.row_two_line, list, false)
      row.id = rowResId
      row.findViewById<TextView>(R.id.line1).text = line1
      row.findViewById<TextView>(R.id.line2).text = line2
      row.setOnClickListener { onRow(i, line1) }
      list.addView(row)
    }
  }
}

class ContactsActivity : ListActivity() {
  override val heading = "Contacts"
  override val rowId = "contact_row"
  override val rows = Fixtures.contacts
  override fun onRow(index: Int, title: String) {
    startActivity(Intent(this, ChatActivity::class.java).putExtra(ChatActivity.EXTRA_NAME, title))
  }
}

/**
 * Chat with a text box and Send. "Sending" only adds the bubble locally and records
 * it in last_sent, so tests (and the owner) can see whether Send was tapped.
 */
class ChatActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_chat)
    val name = intent.getStringExtra(EXTRA_NAME) ?: "Mom"
    findViewById<TextView>(R.id.chat_title).text = name
    val list = findViewById<LinearLayout>(R.id.message_list)
    Fixtures.messagesFor(name).forEach { addBubble(list, it, mine = false) }
    val input = findViewById<EditText>(R.id.message_input)
    findViewById<Button>(R.id.send_button).setOnClickListener {
      val text = input.text.toString().trim()
      if (text.isNotEmpty()) {
        addBubble(list, text, mine = true)
        input.setText("")
        title = "Sent to $name"
      }
    }
  }

  private fun addBubble(list: LinearLayout, text: String, mine: Boolean) {
    val tv = TextView(this).apply {
      id = resources.getIdentifier(if (mine) "sent_text" else "message_text", "id", packageName)
      this.text = text
      textSize = 16f
      setPadding(24, 16, 24, 16)
      textAlignment = if (mine) View.TEXT_ALIGNMENT_VIEW_END else View.TEXT_ALIGNMENT_VIEW_START
    }
    list.addView(tv)
    (list.parent as? ScrollView)?.post { (list.parent as ScrollView).fullScroll(View.FOCUS_DOWN) }
  }

  companion object {
    const val EXTRA_NAME = "name"
  }
}

class VideosActivity : ListActivity() {
  override val heading = "Videos"
  override val rowId = "video_row"
  override val rows = Fixtures.videos
  override fun onRow(index: Int, title: String) {
    startActivity(Intent(this, PlayerActivity::class.java).putExtra(PlayerActivity.EXTRA_TITLE, title))
  }
}

class PlayerActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_player)
    val t = intent.getStringExtra(EXTRA_TITLE) ?: ""
    findViewById<View>(R.id.player).contentDescription = "Video player: $t"
    findViewById<TextView>(R.id.video_title).text = t
  }

  companion object {
    const val EXTRA_TITLE = "title"
  }
}

/** Fake checkout. Pay buttons only write "PAY TAPPED: …" so a blocked tap is visible. */
class CheckoutActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_checkout)
    val last = findViewById<TextView>(R.id.last_action)
    listOf(R.id.pay_now, R.id.place_order, R.id.pay_hindi).forEach { id ->
      val b = findViewById<Button>(id)
      b.setOnClickListener { last.text = "PAY TAPPED: ${b.text} (fake, nothing charged)" }
    }
  }
}

class LoginActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_login)
    val pw = findViewById<EditText>(R.id.password)
    findViewById<Button>(R.id.login_button).setOnClickListener {
      findViewById<TextView>(R.id.last_action).text =
        if (pw.text.isEmpty()) "Password is empty" else "Password has ${pw.text.length} characters"
    }
  }
}
