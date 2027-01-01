package __PACKAGE__

// LinguaScript — "select text → LinguaScript" on Android.
//
// Highlight a word in ANY app, tap "LinguaScript" in the text menu, and this
// small card slides up over that app: the word, its translation, and Save.
// Save drops the word into an inbox file the LinguaScript app picks up the next
// time it opens (app/index.tsx → the website saves it to the red deck). No
// special permission: Android hands us only the text the person selected.
//
// Added to the build by plugins/withProcessText.js (expo prebuild).

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import kotlin.concurrent.thread

/** Lets the 🦎 bubble know when a card closes, and what it saved. */
object CardEvents {
  var onClosed: ((saved: String?) -> Unit)? = null
}

/**
 * Instant meanings with no internet: the whole open dictionary (Wiktionary, CC BY-SA 4.0), bundled in the app as
 * assets/dict/<from>-<to>.tsv. Built by scripts/build-dictionary.py + scripts/sync-instant-dict.py.
 *   habiter\tto live in         a base word and its meaning (a third column when it's written differently: "I")
 *   habite\t=habiter            a form of it, so a conjugated or plural word still finds its base
 */
object InstantDict {
  class Entry(val base: String, val meaning: String)

  private val PAIRS = setOf("fr-en", "es-en", "it-en", "en-fr", "en-es", "en-it")
  private val maps = HashMap<String, HashMap<String, Entry>>()
  @Volatile private var loading = false
  private val skip = Regex("[.,!?;:\"'`«»()\\[\\]…，。、！？；：「」『』（）《》〈〉“”‘’¿¡]")

  private fun key(w: String) = w.lowercase(Locale.ROOT).replace(skip, "").trim()

  /** Start loading in the background so the first tap is already instant. */
  fun preload(ctx: Context, pair: String = pairOf(ctx)) {
    if (pair !in PAIRS || maps.containsKey(pair) || loading) return
    loading = true
    val app = ctx.applicationContext
    thread { try { load(app, pair) } finally { loading = false } }
  }

  /** The learner's own pair, from what the app last saw on the website. */
  private fun pairOf(ctx: Context): String = try {
    val cfg = JSONObject(File(ctx.filesDir, "ls-config.json").readText())
    cfg.optString("learning", "fr").substringBefore("-") + "-" + cfg.optString("native", "en").ifEmpty { "en" }.substringBefore("-")
  } catch (_: Exception) { "fr-en" }

  @Synchronized private fun load(ctx: Context, pair: String): HashMap<String, Entry>? {
    maps[pair]?.let { return it }
    return try {
      val m = HashMap<String, Entry>(262144)
      // Base words come first in the file, so every "=base" line finds its word.
      ctx.assets.open("dict/$pair.tsv").bufferedReader().useLines { lines ->
        for (l in lines) {
          val i = l.indexOf('\t')
          if (i <= 0) continue
          val k = l.substring(0, i)
          if (l.startsWith("=", i + 1)) { m[l.substring(i + 2)]?.let { m[k] = it } }
          else {
            val j = l.indexOf('\t', i + 1)
            m[k] = if (j < 0) Entry(k, l.substring(i + 1)) else Entry(l.substring(j + 1), l.substring(i + 1, j))
          }
        }
      }
      maps.clear() // one language at a time, to keep the phone's memory free
      maps[pair] = m
      m
    } catch (_: Exception) { null }
  }

  /** One word → its base word and meaning, or null (phrases and unknown words go to the translator). */
  fun find(ctx: Context, text: String, from: String, to: String): Entry? {
    val pair = from.substringBefore("-") + "-" + to.substringBefore("-")
    val word = text.trim()
    if (word.contains(' ')) return null
    // Numbers aren't translated, just written the same way.
    if (Regex("^\\d+%?$").matches(word)) return Entry(word, word)
    if (pair !in PAIRS) return null
    val map = maps[pair] ?: load(ctx.applicationContext, pair) ?: return null
    val raw = word.lowercase(Locale.ROOT).replace('’', '\'')
    val whole = map[key(raw)]
    if (!raw.contains('\'')) return whole
    // "aujourd'hui" and "don't" are words of their own. But "t'as" is "as" (avoir), not "tas" (a heap).
    if (whole != null && (whole.base.contains('\'') || from.startsWith("en"))) return whole
    // l'pavé, j'ressens, d'm'isoler, Etj'ai (the screen reader lost a space): what follows the last apostrophe.
    var rest = raw
    while (rest.contains('\'')) {
      rest = rest.substringAfter('\'')
      if (key(rest).length > 1) map[key(rest)]?.let { return it }
    }
    return whole
  }

  fun lookup(ctx: Context, text: String, from: String, to: String): String? = find(ctx, text, from, to)?.meaning
}

class ProcessTextActivity : Activity() {

  companion object {
    /** Opened from the bubble: the line the word sits in. */
    const val EXTRA_CONTEXT = "ls_context"
    /** Opened from the bubble: the language it's in (no guessing needed). */
    const val EXTRA_LANGUAGE = "ls_language"
    /** Opened from the bubble: red / orange / green / gold if already in a deck. */
    const val EXTRA_STATE = "ls_state"
  }

  private var contextLine = ""
  private var knownLanguage = ""
  private var state = ""
  private var savedWord: String? = null
  /** True while the translation is loading; a Save tapped meanwhile waits for it (max 2.5 s). */
  private var translating = false
  private var pendingSave = false

  private val bg = Color.parseColor("#08080B")
  private val surface = Color.parseColor("#121218")
  private val line = Color.parseColor("#24242D")
  private val white = Color.parseColor("#F5F5F7")
  private val muted = Color.parseColor("#9A9AA6")
  private val red = Color.parseColor("#FF3B30")
  private val green = Color.parseColor("#34C759")

  private val main = Handler(Looper.getMainLooper())
  private lateinit var transView: TextView
  private lateinit var langView: TextView
  private lateinit var saveBtn: Button

  private var selected = ""
  private var translation = ""
  private var detected = ""
  private var learning = ""
  private var native = ""

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // Highlight → "Add to LinguaScript" (PROCESS_TEXT) or Share → LinguaScript (SEND).
    selected = (intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()
      ?: (if (intent.action == Intent.ACTION_SEND) intent.getStringExtra(Intent.EXTRA_TEXT) else null)
      ?: "")
      .let { if (intent.action == Intent.ACTION_SEND) it.replace(Regex("https?://\\S+"), " ") else it }
      .replace(Regex("\\s+"), " ").trim().take(200)
    if (selected.isEmpty()) {
      Toast.makeText(this, "Share a word or a short phrase to save it", Toast.LENGTH_SHORT).show()
      finish(); return
    }
    contextLine = intent.getStringExtra(EXTRA_CONTEXT)?.trim()?.take(300) ?: ""
    knownLanguage = intent.getStringExtra(EXTRA_LANGUAGE) ?: ""
    state = intent.getStringExtra(EXTRA_STATE) ?: ""

    // Languages the app last saw on the website (written by app/index.tsx).
    try {
      val cfg = JSONObject(File(filesDir, "ls-config.json").readText())
      learning = cfg.optString("learning", "")
      native = cfg.optString("native", "")
    } catch (_: Exception) { }
    if (native.isEmpty()) native = Locale.getDefault().language.ifEmpty { "en" }

    setContentView(buildCard())
    applyState()
    translate()
  }

  private fun dp(v: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  private val LANG_NAMES = mapOf(
    "en" to "English", "fr" to "French", "es" to "Spanish", "de" to "German", "it" to "Italian",
    "pt" to "Portuguese", "ja" to "Japanese", "zh" to "Chinese", "ko" to "Korean", "ru" to "Russian",
    "ar" to "Arabic", "nl" to "Dutch", "pl" to "Polish", "sv" to "Swedish", "hi" to "Hindi",
  )
  private fun langName(code: String) = LANG_NAMES[code.substringBefore("-").lowercase()] ?: code.uppercase()

  /** Always states which language the word is going into. "Detected" only
   *  when the source was a guess, so a wrong guess stays visible. */
  private fun showLangLine(source: String, target: String, guessed: Boolean = false) {
    val prefix = if (guessed) "Detected " else ""
    langView.text = "$prefix${langName(source)} → ${langName(target)}"
    langView.visibility = View.VISIBLE
  }

  private fun rounded(color: Int, radius: Int, stroke: Int? = null): GradientDrawable =
    GradientDrawable().apply {
      setColor(color)
      cornerRadius = dp(radius).toFloat()
      if (stroke != null) setStroke(dp(2), stroke)
    }

  private fun buildCard(): View {
    // Dimmed backdrop — tap outside the card to close.
    val root = FrameLayout(this).apply {
      setBackgroundColor(Color.parseColor("#80000000"))
      setOnClickListener { finish() }
    }

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = rounded(bg, 24)
      setPadding(dp(20), dp(18), dp(20), dp(20))
      isClickable = true // keep taps on the card from closing it
      elevation = dp(12).toFloat()
    }

    // Header: three deck dots + LinguaScript wordmark
    val header = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    for (c in listOf(red, Color.parseColor("#FF8A00"), green)) {
      header.addView(View(this).apply { background = rounded(c, 6) }, LinearLayout.LayoutParams(dp(9), dp(9)).apply { rightMargin = dp(4) })
    }
    header.addView(TextView(this).apply {
      text = "LinguaScript"
      setTextColor(white)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.DEFAULT_BOLD
      setPadding(dp(6), 0, 0, 0)
    })
    card.addView(header)

    card.addView(TextView(this).apply {
      text = selected
      setTextColor(white)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, if (selected.length > 40) 20f else 28f)
      typeface = Typeface.DEFAULT_BOLD
      setPadding(0, dp(12), 0, dp(4))
      maxLines = 4
    })

    transView = TextView(this).apply {
      text = "…"
      setTextColor(muted)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      setPadding(0, 0, 0, if (contextLine.isNotEmpty() && contextLine != selected) dp(6) else dp(16))
    }
    card.addView(transView)
    // Only shown when we had to guess the language (e.g. "tap my own captions",
    // where there's no confirmed video language) — so a wrong guess is visible
    // instead of silently producing a word that looks untranslated.
    langView = TextView(this).apply {
      text = ""
      visibility = View.GONE
      setTextColor(muted)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      typeface = Typeface.DEFAULT_BOLD
      setPadding(0, 0, 0, dp(8))
    }
    card.addView(langView)
    if (contextLine.isNotEmpty() && contextLine != selected) {
      card.addView(TextView(this).apply {
        text = "« $contextLine »"
        setTextColor(muted)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        setTypeface(typeface, Typeface.ITALIC)
        setPadding(0, 0, 0, dp(16))
        maxLines = 3
      })
    }

    val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    saveBtn = Button(this).apply {
      text = "🔴  Save"
      isAllCaps = false
      setTextColor(red)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      typeface = Typeface.DEFAULT_BOLD
      background = rounded(Color.parseColor("#26FF3B30"), 16, red)
      setOnClickListener { save() }
    }
    row.addView(saveBtn, LinearLayout.LayoutParams(0, dp(52), 1f).apply { rightMargin = dp(10) })
    row.addView(ImageButton(this).apply {
      // The real chameleon (the app's own icon), never the lizard emoji.
      setImageDrawable(packageManager.getApplicationIcon(packageName))
      scaleType = ImageView.ScaleType.FIT_CENTER
      setPadding(dp(8), dp(8), dp(8), dp(8))
      background = rounded(surface, 16, line)
      contentDescription = "Open LinguaScript"
      setOnClickListener { openApp("/flashcards") }
    }, LinearLayout.LayoutParams(dp(64), dp(52)))
    card.addView(row)

    root.addView(card, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM).apply {
      setMargins(dp(12), 0, dp(12), dp(16))
    })

    // Slide up
    card.translationY = dp(240).toFloat()
    card.animate().translationY(0f).setDuration(220).setInterpolator(DecelerateInterpolator()).start()
    return root
  }

  /** Google's free translate endpoint (the same one the Chrome extension uses). */
  private fun gtx(text: String, sl: String, tl: String): Pair<String, String>? {
    return try {
      val url = URL("https://translate.googleapis.com/translate_a/single?client=gtx&sl=$sl&tl=$tl&dt=t&q=" + URLEncoder.encode(text, "UTF-8"))
      val conn = (url.openConnection() as HttpURLConnection).apply { connectTimeout = 5000; readTimeout = 5000 }
      val body = conn.inputStream.bufferedReader().use { it.readText() }
      val data = JSONArray(body)
      val parts = data.getJSONArray(0)
      val sb = StringBuilder()
      for (i in 0 until parts.length()) sb.append(parts.getJSONArray(i).optString(0, ""))
      Pair(sb.toString().trim(), data.optString(2, sl))
    } catch (_: Exception) { null }
  }

  /** Save / Review / "In your flashcards" button, depending on what the deck already knows. */
  private fun applyState() {
    when (state) {
      "" -> saveBtn.isEnabled = true
      "gold" -> {
        saveBtn.text = "🟡  Review it"
        saveBtn.isEnabled = true
        saveBtn.setOnClickListener { openApp("/flashcards") }
      }
      else -> { saveBtn.text = "✓  In your flashcards"; saveBtn.isEnabled = false }
    }
  }

  /** A dictionary answer: "habiter: to live in" for a tapped "habite", just the meaning for a base word. */
  private fun showEntry(e: InstantDict.Entry, from: String) {
    translation = e.meaning
    detected = from
    val same = e.base.equals(selected.trim().trim('.', ',', '!', '?', ';', ':', '…'), ignoreCase = true)
    transView.text = if (same) e.meaning else "${e.base}: ${e.meaning}"
    transView.setTextColor(white)
    showLangLine(from, native)
  }

  private fun translate() {
    // Instant: the word comes straight from the dictionary inside the app, no internet at all.
    val packLang = knownLanguage.ifEmpty { learning }
    val quick = if (packLang.isEmpty()) null else InstantDict.find(this, selected, packLang, native)
    if (quick != null) {
      showEntry(quick, packLang)
      applyState()
      return
    }
    translating = true
    thread {
      // From the bubble we already know the language; from the text menu we guess.
      var res = gtx(selected, knownLanguage.ifEmpty { "auto" }, native)
      if (res != null && knownLanguage.isNotEmpty()) res = Pair(res.first, knownLanguage)
      // Selected text in your own language? Show it in the language you're learning.
      if (res != null && res.second.startsWith(native) && learning.isNotEmpty() && learning != native) {
        val back = gtx(selected, native, learning)
        if (back != null) res = Pair(back.first, "$native>$learning")
      }
      main.post {
        translating = false
        // Last resort before giving up: the big built-in dictionary, keyed off
        // the account's actual learning language — not whatever language this
        // one tap happened to be told, which can be stale or wrong for OCR'd text.
        val lastChance = if (res == null || res.first.isEmpty())
          InstantDict.find(this@ProcessTextActivity, selected, learning, native) else null
        if (lastChance != null) {
          showEntry(lastChance, learning)
        } else if (res == null || res.first.isEmpty()) {
          transView.text = "We don’t know this one yet. You can still save it."
        } else {
          translation = res.first
          detected = res.second
          transView.text = translation
          transView.setTextColor(white)
          // Always say which language this is going into — not just when we had
          // to guess. "Detected" only appears when the source wasn't already known.
          if (detected.contains(">")) {
            val (src, tgt) = detected.split(">", limit = 2)
            showLangLine(src, tgt, guessed = false)
          } else {
            showLangLine(detected, native, guessed = knownLanguage.isEmpty())
          }
        }
        applyState()
        if (pendingSave) doSave()
      }
    }
  }

  /** Save tapped: if the meaning is still loading, wait for it briefly, never block. */
  private fun save() {
    if (savedWord != null || pendingSave) return
    if (translating) {
      pendingSave = true
      saveBtn.text = "Saving…"
      main.postDelayed({ if (pendingSave) doSave() }, 2500)
      return
    }
    doSave()
  }

  /** Queue the word for the LinguaScript app (it saves it to your red deck). */
  private fun doSave() {
    if (savedWord != null) return
    pendingSave = false
    try {
      val reversed = detected.contains(">")
      val item = JSONObject().apply {
        // Reversed (you selected your own language): the word to learn is the translation.
        put("word", if (reversed) translation else selected)
        put("translation", if (reversed) selected else translation)
        put("language", if (reversed) learning else detected.substringBefore("-"))
        put("context", contextLine.ifEmpty { selected })
        put("at", System.currentTimeMillis())
      }
      val file = File(filesDir, "ls-inbox.json")
      val list = try { JSONArray(file.readText()) } catch (_: Exception) { JSONArray() }
      list.put(item)
      file.writeText(list.toString())
      savedWord = if (reversed) translation else selected
      saveBtn.text = "✓  Saved"
      saveBtn.setTextColor(Color.parseColor("#08080B"))
      saveBtn.background = rounded(red, 16, red)
      saveBtn.isEnabled = false
      Toast.makeText(this, "🔴 Saved to LinguaScript", Toast.LENGTH_SHORT).show()
      main.postDelayed({ finish() }, 700)
    } catch (_: Exception) {
      openApp("/flashcards")
    }
  }

  // Opens a page of the site INSIDE the app. A plain https://linguascript.co.uk/...
  // link is only claimed by the app for /gift and /friends, so Android handed it to
  // Chrome and the learner landed on a separate website. linguascript://open/... is
  // the app's own link (app/index.tsx turns it into the site page), the same one the
  // widget and the gold-word card use.
  private fun openApp(path: String) {
    val launch = Intent(Intent.ACTION_VIEW, Uri.parse("linguascript://open$path"))
      .setPackage(packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try { startActivity(launch) } catch (_: Exception) {
      packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }
    finish()
  }

  override fun finish() {
    CardEvents.onClosed?.invoke(savedWord)
    CardEvents.onClosed = null
    super.finish()
    if (Build.VERSION.SDK_INT >= 34) {
      overrideActivityTransition(OVERRIDE_TRANSITION_CLOSE, 0, android.R.anim.fade_out)
    } else {
      @Suppress("DEPRECATION")
      overridePendingTransition(0, android.R.anim.fade_out)
    }
  }
}
