package __PACKAGE__

// The 🦎 bubble. Floats over every app. Tap it → Android asks to capture the
// screen (once per tap) → one screenshot → the words are found on the phone →
// your deck words light up over that screen (Colour or Rings style). Tap ANY
// word (deck or not — e.g. YouTube subtitles) for its meaning and Save; tap
// anywhere else to close. Drag to move (drop it on the ✕ at the bottom to turn
// it off). HOLD it for a menu: Colour this screen · 🔴 Live colours · Open app.
//
// 🔴 Live colours: one "share your screen?" yes, then the projection stays on.
// Android only sends a frame when the screen changes, so a still screen costs
// nothing. Each frame is read with ML Kit, one read at a time, as often as the
// phone keeps up (gap = half the last read time, ≥120 ms; quicker for 3 s after
// a subtitle change, slower when nothing changes). Only a CHANGED line redraws.
// Words get deck-coloured UNDERLINES (the real subtitle stays visible, or the
// next read would see our paint), and the overlay lets taps through to the
// video. Tap the bubble → pause on this line and tap words; hold → Stop.
// Stops by itself after 20 min without a new line.
//
// Turned on and off from the app (BubbleStartActivity). Started by
// plugins/withWordBubble.js.

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import kotlin.math.abs

class BubbleService : Service() {

  companion object {
    const val ACTION_START = "ls.bubble.START"
    const val ACTION_STOP = "ls.bubble.STOP"
    const val ACTION_CAPTURE = "ls.bubble.CAPTURE"
    const val EXTRA_STYLE = "style"
    const val EXTRA_READ_NOW = "readNow"
    const val EXTRA_RESULT_CODE = "resultCode"
    const val EXTRA_RESULT_DATA = "resultData"
    private const val CHANNEL = "ls-bubble"
    private const val NOTIF_ID = 4471

    /** The running bubble, so the word card can tell it what happened. */
    var instance: BubbleService? = null
      private set
    fun isRunning() = instance != null
  }

  private val main = Handler(Looper.getMainLooper())
  private lateinit var wm: WindowManager
  private var bubble: View? = null
  private var bubbleParams: WindowManager.LayoutParams? = null
  private var overlay: WordOverlayView? = null
  private var hits: List<WordHit> = emptyList()
  private var busy = false
  private var style = "text"
  /** The consent screen was opened for 🔴 Live colours, not one screenshot. */
  private var pendingLive = false
  private var live: Live? = null
  private var menu: View? = null

  private val density get() = resources.displayMetrics.density
  private fun dp(v: Int) = (v * density).toInt()

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    InstantDict.preload(applicationContext)
    wm = getSystemService(WINDOW_SERVICE) as WindowManager
    style = getSharedPreferences("ls-bubble", MODE_PRIVATE).getString("style", "text") ?: "text"
    goForeground(capturing = false)
    showBubble()
    LinguaTileService.refresh(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        // "Turn off" in the notification: stay off after a restart too.
        getSharedPreferences("ls-bubble", MODE_PRIVATE).edit().putBoolean("on", false).apply()
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_START -> {
        intent.getStringExtra(EXTRA_STYLE)?.let { style = it }
        if (intent.getBooleanExtra(EXTRA_READ_NOW, false)) readScreenSoon()
      }
      ACTION_CAPTURE -> {
        val code = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
        @Suppress("DEPRECATION")
        val data: Intent? = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java) else intent.getParcelableExtra(EXTRA_RESULT_DATA)
        if (data == null) { busy = false; pendingLive = false; bubble?.visibility = View.VISIBLE }
        else if (pendingLive) { pendingLive = false; startLive(code, data) }
        else capture(code, data)
      }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    stopLive()
    hideMenu()
    hideCloseTarget()
    closeOverlay()
    bubble?.let { runCatching { wm.removeView(it) } }
    bubble = null
    instance = null
    LinguaTileService.refresh(this)
    super.onDestroy()
  }

  // ── Foreground notification (Android requires one for a floating bubble) ──

  private fun goForeground(capturing: Boolean) {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "LinguaScript bubble", NotificationManager.IMPORTANCE_MIN))
    }
    val stop = PendingIntent.getService(this, 1, Intent(this, BubbleService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
    val notification = builder
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Colour your words")
      .setContentText("Tap the bubble on any screen")
      .setOngoing(true)
      .addAction(Notification.Action.Builder(null, "Turn off", stop).build())
      .build()
    if (Build.VERSION.SDK_INT >= 34) {
      val type = if (capturing) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                 else ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
      startForeground(NOTIF_ID, notification, type)
    } else if (Build.VERSION.SDK_INT >= 29) {
      startForeground(NOTIF_ID, notification, if (capturing) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION else 0)
    } else {
      startForeground(NOTIF_ID, notification)
    }
  }

  private fun overlayType() =
    if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE

  // ── The bubble ──────────────────────────────────────────────────────────────

  @SuppressLint("ClickableViewAccessibility")
  private fun showBubble() {
    val size = dp(56)
    val view = FrameLayout(this).apply {
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#08080B"))
        cornerRadius = size / 2f
        setStroke(dp(2), Color.parseColor("#34C759"))
      }
      elevation = dp(8).toFloat()
      contentDescription = "LinguaScript: colour my words"
      addView(ImageView(context).apply {
        setImageResource(applicationInfo.icon)
        scaleType = ImageView.ScaleType.CENTER_INSIDE
      }, FrameLayout.LayoutParams(dp(40), dp(40), Gravity.CENTER))
    }
    val params = WindowManager.LayoutParams(
      size, size, overlayType(),
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.START
    }
    placeOnScreen(params)

    // Drag to move (snaps to the nearest edge), tap to colour, HOLD for the menu.
    // While dragging, a ✕ shows at the bottom: drop the bubble on it to turn it off.
    var downX = 0f; var downY = 0f; var startX = 0; var startY = 0; var moved = false; var held = false
    val holdRunnable = Runnable { held = true; view.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS); showMenu() }
    view.setOnTouchListener { _, e ->
      when (e.action) {
        MotionEvent.ACTION_DOWN -> {
          downX = e.rawX; downY = e.rawY; startX = params.x; startY = params.y
          moved = false; held = false
          main.postDelayed(holdRunnable, 450)
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = e.rawX - downX; val dy = e.rawY - downY
          if (!moved && !held && (abs(dx) > dp(6) || abs(dy) > dp(6))) { moved = true; main.removeCallbacks(holdRunnable); showCloseTarget() }
          if (moved) {
            params.x = startX + dx.toInt(); params.y = startY + dy.toInt()
            runCatching { wm.updateViewLayout(view, params) }
            highlightCloseTarget(overCloseTarget(e.rawX, e.rawY))
          }
        }
        MotionEvent.ACTION_CANCEL -> { main.removeCallbacks(holdRunnable); hideCloseTarget() }
        MotionEvent.ACTION_UP -> {
          main.removeCallbacks(holdRunnable)
          val dismiss = moved && overCloseTarget(e.rawX, e.rawY)
          hideCloseTarget()
          if (dismiss) {
            turnOff()
          } else if (moved) {
            val left = params.x + size / 2 < resources.displayMetrics.widthPixels / 2
            getSharedPreferences("ls-bubble", MODE_PRIVATE).edit().putBoolean("left", left).putInt("y", params.y).apply()
            placeOnScreen(params)
            runCatching { wm.updateViewLayout(view, params) }
          } else if (!held) {
            onBubbleTap()
          }
        }
      }
      true
    }
    wm.addView(view, params)
    bubble = view
    bubbleParams = params
  }

  /**
   * Put the bubble on its saved side (left/right) at its saved height, kept inside
   * the CURRENT screen. Positions are pixels, so a spot saved upright can be below
   * the bottom edge once a video app turns the phone sideways — and the window is
   * FLAG_LAYOUT_NO_LIMITS, so Android doesn't pull it back: the bubble "vanished".
   */
  private fun placeOnScreen(p: WindowManager.LayoutParams) {
    val size = dp(56)
    val m = resources.displayMetrics
    val prefs = getSharedPreferences("ls-bubble", MODE_PRIVATE)
    // Older versions saved only an x in pixels: a small x meant the left edge.
    val left = prefs.getBoolean("left", prefs.getInt("x", Int.MAX_VALUE) < dp(60))
    p.x = if (left) dp(4) else m.widthPixels - size - dp(4)
    val top = dp(24)
    val bottom = maxOf(top, m.heightPixels - size - dp(24))
    p.y = prefs.getInt("y", m.heightPixels / 2).coerceIn(top, bottom)
  }

  /** Screen turned (e.g. a film went full screen sideways): bring the bubble back on screen. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    // Coloured words were drawn for the old screen shape, so they'd be in the wrong place now.
    closeOverlay()
    hideMenu()
    live?.let { resizeLive(it) }
    val view = bubble ?: return
    val p = bubbleParams ?: return
    placeOnScreen(p)
    runCatching { wm.updateViewLayout(view, p) }
  }

  /** Quick-settings tile: wait for the panel to slide away, then read the screen. */
  fun readScreenSoon() {
    main.postDelayed({ if (overlay == null) onBubbleTap() }, 450)
  }

  // ── Drag to ✕ to turn the bubble off ──────────────────────────────────────

  private var closeTarget: TextView? = null

  private fun showCloseTarget() {
    if (closeTarget != null) return
    val size = dp(64)
    val t = TextView(this).apply {
      text = "✕"
      textSize = 26f
      setTextColor(Color.WHITE)
      gravity = Gravity.CENTER
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#CC08080B"))
        cornerRadius = size / 2f
        setStroke(dp(2), Color.parseColor("#88FFFFFF"))
      }
    }
    val p = WindowManager.LayoutParams(
      size, size, overlayType(),
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
      y = dp(56)
    }
    runCatching { wm.addView(t, p); closeTarget = t }
    // Keep the bubble above the ✕ while it's dragged over it.
    bubble?.let { b -> bubbleParams?.let { bp -> runCatching { wm.removeView(b); wm.addView(b, bp) } } }
  }

  private fun hideCloseTarget() {
    closeTarget?.let { runCatching { wm.removeView(it) } }
    closeTarget = null
  }

  /** Is the finger near the ✕ (bottom centre of the screen)? */
  private fun overCloseTarget(rawX: Float, rawY: Float): Boolean {
    val m = resources.displayMetrics
    return rawY > m.heightPixels - dp(170) && abs(rawX - m.widthPixels / 2f) < dp(110)
  }

  private fun highlightCloseTarget(over: Boolean) {
    val t = closeTarget ?: return
    t.scaleX = if (over) 1.25f else 1f
    t.scaleY = t.scaleX
    (t.background as? GradientDrawable)?.setColor(Color.parseColor(if (over) "#E6FF3B30" else "#CC08080B"))
  }

  /** Dropped on the ✕: bubble off until the tile or the Profile switch turns it on again. */
  private fun turnOff() {
    getSharedPreferences("ls-bubble", MODE_PRIVATE).edit().putBoolean("on", false).apply()
    Toast.makeText(this, "LinguaScript bubble off — turn it on from the quick settings tile", Toast.LENGTH_LONG).show()
    stopSelf()
  }

  private fun onBubbleTap() {
    if (live != null) { pauseLive(); return }
    if (overlay != null) { closeOverlay(); return }
    if (busy) return
    if (!readyToRead()) return
    busy = true
    bubble?.visibility = View.GONE // keep the bubble out of the screenshot
    askScreen()
  }

  private fun askScreen() {
    startActivity(Intent(this, BubbleStartActivity::class.java)
      .setAction(BubbleStartActivity.ACTION_CAPTURE)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  /** The learner's language is known and ML Kit can read it. */
  private fun readyToRead(): Boolean {
    DeckStore.load(this)
    // Any word can be tapped now, so all we need is the learner's language.
    if (DeckStore.language.isEmpty()) {
      Toast.makeText(this, "Open LinguaScript once so the bubble knows your words", Toast.LENGTH_LONG).show()
      return false
    }
    if (!WordFinder.supports(DeckStore.language)) {
      Toast.makeText(this, "The bubble can't read this language yet", Toast.LENGTH_LONG).show()
      return false
    }
    return true
  }

  /** The consent screen was cancelled. */
  fun captureCancelled() {
    busy = false
    pendingLive = false
    bubble?.visibility = View.VISIBLE
  }

  private fun openApp() {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    startActivity(launch)
  }

  // ── One screenshot ──────────────────────────────────────────────────────────

  private fun screenSize(): Triple<Int, Int, Int> {
    val dpi = resources.displayMetrics.densityDpi
    if (Build.VERSION.SDK_INT >= 30) {
      val b = wm.currentWindowMetrics.bounds
      return Triple(b.width(), b.height(), dpi)
    }
    val m = DisplayMetrics()
    @Suppress("DEPRECATION") wm.defaultDisplay.getRealMetrics(m)
    return Triple(m.widthPixels, m.heightPixels, dpi)
  }

  private fun capture(resultCode: Int, data: Intent) {
    // Android 14+: the screen-capture type may only be claimed after consent.
    goForeground(capturing = true)
    val mpm = getSystemService(MediaProjectionManager::class.java)
    val projection: MediaProjection = try {
      mpm.getMediaProjection(resultCode, data) ?: return captureFailed()
    } catch (_: Exception) { return captureFailed() }

    val (w, h, dpi) = screenSize()
    val reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2)
    var display: VirtualDisplay? = null
    var done = false
    val startedAt = SystemClock.uptimeMillis()

    fun finish(bitmap: Bitmap?) {
      if (done) return
      done = true
      runCatching { display?.release() }
      runCatching { projection.stop() }
      runCatching { reader.close() }
      goForeground(capturing = false)
      bubble?.visibility = View.VISIBLE
      if (bitmap == null) { captureFailed(); return }
      // Netflix, Disney+, banking apps… mark their screen "secure", so the
      // screenshot comes back black and there's nothing to read.
      val blocked = looksBlack(bitmap)
      WordFinder.find(bitmap) { found ->
        main.post {
          busy = false
          hits = found
          when {
            found.isEmpty() && blocked ->
              Toast.makeText(this, "This app hides its screen (Netflix does this) — LinguaScript can't read it here", Toast.LENGTH_LONG).show()
            found.isEmpty() ->
              Toast.makeText(this, "No words on this screen — try with subtitles on", Toast.LENGTH_SHORT).show()
            // Any word is tappable (meaning + Save), even before it's in a deck —
            // so YouTube subtitles work from the very first video.
            else -> showOverlay()
          }
        }
      }
    }

    projection.registerCallback(object : MediaProjection.Callback() {
      override fun onStop() { main.post { finish(null) } }
    }, main)

    reader.setOnImageAvailableListener({ r ->
      val image = runCatching { r.acquireLatestImage() }.getOrNull() ?: return@setOnImageAvailableListener
      // Skip the first frames: the consent dialog may still be fading out.
      if (SystemClock.uptimeMillis() - startedAt < 350) { image.close(); return@setOnImageAvailableListener }
      val bmp = toBitmap(image, w, h)
      image.close()
      finish(bmp)
    }, main)

    main.postDelayed({
      display = runCatching {
        projection.createVirtualDisplay("ls-capture", w, h, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.surface, null, main)
      }.getOrNull()
      if (display == null) finish(null)
    }, 250)
    main.postDelayed({ finish(null) }, 4000) // never hang
  }

  private fun toBitmap(image: android.media.Image, w: Int, h: Int): Bitmap {
    val plane = image.planes[0]
    val rowPadding = plane.rowStride - plane.pixelStride * w
    val full = Bitmap.createBitmap(w + rowPadding / plane.pixelStride, h, Bitmap.Config.ARGB_8888)
    full.copyPixelsFromBuffer(plane.buffer)
    return if (full.width != w) Bitmap.createBitmap(full, 0, 0, w, h) else full
  }

  /** True when (almost) every sampled pixel is black — a protected screen. */
  private fun looksBlack(b: Bitmap): Boolean {
    var dark = 0
    var total = 0
    val stepX = (b.width / 24).coerceAtLeast(1)
    val stepY = (b.height / 48).coerceAtLeast(1)
    var y = stepY / 2
    while (y < b.height) {
      var x = stepX / 2
      while (x < b.width) {
        val c = b.getPixel(x, y)
        if (Color.red(c) + Color.green(c) + Color.blue(c) < 24) dark++
        total++
        x += stepX
      }
      y += stepY
    }
    return total > 0 && dark >= total * 0.97
  }

  private fun captureFailed() {
    busy = false
    goForeground(capturing = false)
    bubble?.visibility = View.VISIBLE
    Toast.makeText(this, "Couldn't read this screen", Toast.LENGTH_SHORT).show()
  }

  // ── The coloured words ──────────────────────────────────────────────────────

  private fun showOverlay() {
    closeOverlay()
    val view = WordOverlayView(this, hits, style, ::onWordTap, ::closeOverlay)
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, overlayType(),
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      x = 0; y = 0
      if (Build.VERSION.SDK_INT >= 30) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      else if (Build.VERSION.SDK_INT >= 28) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    wm.addView(view, params)
    overlay = view
    // Keep the bubble on top so it can close colour mode.
    bubble?.let { b -> bubbleParams?.let { p -> runCatching { wm.removeView(b); wm.addView(b, p) } } }
  }

  private fun closeOverlay() {
    overlay?.let { runCatching { wm.removeView(it) } }
    overlay = null
  }

  private fun onWordTap(hit: WordHit) {
    // The card is an activity, which would sit UNDER the overlay — hide it meanwhile.
    overlay?.visibility = View.GONE
    CardEvents.onClosed = { saved -> onCardClosed(saved) }
    startActivity(Intent(this, ProcessTextActivity::class.java)
      .putExtra(Intent.EXTRA_PROCESS_TEXT, hit.text)
      .putExtra(ProcessTextActivity.EXTRA_CONTEXT, hit.context)
      .putExtra(ProcessTextActivity.EXTRA_LANGUAGE, DeckStore.language)
      .putExtra(ProcessTextActivity.EXTRA_STATE, hit.colour?.takeIf { it != DeckStore.COMMON } ?: "")
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  /** Called by the word card when it closes; `saved` = the word it saved, if any. */
  fun onCardClosed(saved: String?) {
    main.post {
      if (saved != null) {
        DeckStore.markSaved(saved)
        hits.filter { DeckStore.key(it.text) == DeckStore.key(saved) && (it.colour == null || it.colour == DeckStore.COMMON) }.forEach { it.colour = DeckStore.RED }
        showOverlay()
      } else {
        overlay?.visibility = View.VISIBLE
      }
    }
  }

  fun setStyle(s: String) {
    style = s
    if (overlay != null) showOverlay()
  }

  // ── Hold menu ───────────────────────────────────────────────────────────────

  @SuppressLint("ClickableViewAccessibility")
  private fun showMenu() {
    hideMenu()
    hideCloseTarget()
    val items: List<Pair<String, () -> Unit>> = if (live != null) listOf(
      "⏸  Pause and tap words" to { pauseLive() },
      "⏹  Stop live colours" to { stopLive(); Toast.makeText(this, "Live colours off", Toast.LENGTH_SHORT).show() },
      liveStyleLabel() to { toggleLiveStyle() },
      "ℹ️  How it reads your screen" to { showExplainer(null) },
      "📱  Open LinguaScript" to { openApp() },
    ) else listOf(
      "🎨  Colour this screen" to { onBubbleTap() },
      "🔴  Live colours" to { if (prefs().getBoolean("explainer_seen", false)) startLiveRequest() else showExplainer { startLiveRequest() } },
      liveStyleLabel() to { toggleLiveStyle() },
      "ℹ️  How it reads your screen" to { showExplainer(null) },
      "📱  Open LinguaScript" to { openApp() },
    )
    val box = android.widget.LinearLayout(this).apply {
      orientation = android.widget.LinearLayout.VERTICAL
      setPadding(dp(6), dp(6), dp(6), dp(6))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#F208080B"))
        cornerRadius = dp(16).toFloat()
        setStroke(dp(1), Color.parseColor("#33FFFFFF"))
      }
      elevation = dp(10).toFloat()
    }
    for ((label, action) in items) {
      box.addView(TextView(this).apply {
        text = label
        textSize = 15f
        setTextColor(Color.parseColor("#F5F5F7"))
        setPadding(dp(14), dp(12), dp(18), dp(12))
        setOnClickListener { hideMenu(); action() }
      })
    }
    val bp = bubbleParams ?: return
    val left = bp.x < resources.displayMetrics.widthPixels / 2
    val p = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, overlayType(),
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or (if (left) Gravity.START else Gravity.END)
      x = dp(68)
      y = (bp.y - dp(40)).coerceAtLeast(dp(24))
    }
    box.setOnTouchListener { _, e -> if (e.action == MotionEvent.ACTION_OUTSIDE) { hideMenu(); true } else false }
    runCatching { wm.addView(box, p); menu = box }
  }

  private fun hideMenu() {
    menu?.let { runCatching { wm.removeView(it) } }
    menu = null
  }

  // ── Live words: colour or underline, and the "how it reads your screen" note ──

  private fun prefs() = getSharedPreferences("ls-bubble", MODE_PRIVATE)
  private fun liveStyle() = prefs().getString("live_style", "underline") ?: "underline"

  private fun liveStyleLabel() =
    if (liveStyle() == "colour") "✏️  Live words: colour (tap to change)" else "✏️  Live words: underline (tap to change)"

  private fun toggleLiveStyle() {
    val next = if (liveStyle() == "colour") "underline" else "colour"
    prefs().edit().putString("live_style", next).apply()
    live?.view?.setLiveStyle(next)
    Toast.makeText(this, if (next == "colour") "Words will be coloured" else "Words will be underlined", Toast.LENGTH_SHORT).show()
  }

  /** Plain-English note on screen reading. [then] runs after "Got it" (the first time, before the screen-share question). */
  private fun showExplainer(then: (() -> Unit)?) {
    val ctx = android.view.ContextThemeWrapper(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
    val dialog = android.app.AlertDialog.Builder(ctx)
      .setTitle("LinguaScript reads the words on your phone")
      .setMessage(
        "When you turn on live colours, LinguaScript looks at the words on your screen and colours the ones in your decks.\n\n" +
        "The words are read on your phone. Nothing is uploaded, and screens are not kept.\n\n" +
        "The red dot in the top bar is Android's sign that the screen is being read. It shows for as long as live colours are on.\n\n" +
        "Tap the chameleon to pause on a line. Hold it to stop.")
      .setPositiveButton("Got it") { d, _ ->
        d.dismiss()
        prefs().edit().putBoolean("explainer_seen", true).apply()
        then?.invoke()
      }
      .create()
    dialog.window?.setType(overlayType())
    dialog.show()
  }

  // ── 🔴 Live colours ─────────────────────────────────────────────────────────

  private inner class Live(val projection: MediaProjection, var reader: ImageReader, var w: Int, var h: Int) {
    var display: VirtualDisplay? = null
    var view: WordOverlayView? = null
    var held: android.media.Image? = null // newest frame not read yet
    var reading = false
    var scheduled = false
    var nextAt = 0L
    var quietUntil = 0L                   // our own toast is on screen: don't read it as subtitles
    var readMs = 250L                     // how long this phone takes to read a frame
    var lastLine = ""
    var lastChangeAt = SystemClock.uptimeMillis()
    var checkedBlack = false
  }

  private fun startLiveRequest() {
    if (overlay != null) closeOverlay()
    if (busy || live != null || !readyToRead()) return
    busy = true
    pendingLive = true
    askScreen()
  }

  private fun startLive(resultCode: Int, data: Intent) {
    goForeground(capturing = true)
    val mpm = getSystemService(MediaProjectionManager::class.java)
    val projection: MediaProjection = try {
      mpm.getMediaProjection(resultCode, data) ?: return captureFailed()
    } catch (_: Exception) { return captureFailed() }
    val (w, h, dpi) = screenSize()
    val s = Live(projection, ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3), w, h)
    live = s
    busy = false
    bubble?.visibility = View.VISIBLE
    setBubbleLive(true)
    projection.registerCallback(object : MediaProjection.Callback() {
      override fun onStop() { main.post { if (live === s) stopLive() } }
    }, main)
    s.reader.setOnImageAvailableListener({ r -> onLiveFrame(s, r) }, main)
    s.display = runCatching {
      projection.createVirtualDisplay("ls-live", w, h, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, s.reader.surface, null, main)
    }.getOrNull()
    if (s.display == null) { stopLive(); captureFailed(); return }
    showLiveOverlay(s)
    s.quietUntil = SystemClock.uptimeMillis() + 2600
    Toast.makeText(this, "🔴 Live colours on. Tap the chameleon to pause and tap a word", Toast.LENGTH_SHORT).show()
    main.postDelayed(liveIdleCheck, 60_000)
  }

  private fun onLiveFrame(s: Live, r: ImageReader) {
    val image = runCatching { r.acquireLatestImage() }.getOrNull() ?: return
    if (live !== s) { image.close(); return }
    s.held?.close()
    s.held = image
    scheduleLiveRead(s)
  }

  private fun scheduleLiveRead(s: Live) {
    if (s.reading || s.scheduled) return
    val now = SystemClock.uptimeMillis()
    val wait = maxOf(0L, maxOf(s.nextAt, s.quietUntil, if (menu != null) now + 300 else 0L) - now)
    s.scheduled = true
    main.postDelayed({ s.scheduled = false; readLive(s) }, wait)
  }

  private fun readLive(s: Live) {
    if (live !== s || s.reading) return
    if (menu != null || SystemClock.uptimeMillis() < s.quietUntil) { scheduleLiveRead(s); return }
    val image = s.held ?: return
    s.held = null
    val bmp = runCatching { toBitmap(image, s.w, s.h) }.getOrNull()
    image.close()
    if (bmp == null) return
    s.reading = true
    val started = SystemClock.uptimeMillis()
    val blocked = !s.checkedBlack && looksBlack(bmp)
    WordFinder.find(bmp) { found ->
      main.post {
        s.reading = false
        if (live !== s) return@post
        val now = SystemClock.uptimeMillis()
        s.readMs = (s.readMs * 2 + (now - started)) / 3
        if (!s.checkedBlack) {
          s.checkedBlack = true
          if (blocked && found.isEmpty()) {
            stopLive()
            Toast.makeText(this, "This app hides its screen (Netflix does this), so LinguaScript can't read it here", Toast.LENGTH_LONG).show()
            return@post
          }
        }
        val words = found.filterNot { overOurOwnUi(it) }
        val line = words.joinToString(" ") { it.text }
        if (line != s.lastLine) {
          s.lastLine = line
          s.lastChangeAt = now
          hits = words
          s.view?.setHits(words)
        }
        // As fast as this phone reads; quicker just after a new line, slower when it's still.
        val gap = maxOf(120L, s.readMs / 2)
        s.nextAt = now + if (now - s.lastChangeAt < 3000) gap else minOf(700L, gap * 3)
        if (s.held != null) scheduleLiveRead(s)
      }
    }
  }

  /** Words inside our own pill or bubble aren't subtitles. */
  private fun overOurOwnUi(h: WordHit): Boolean {
    val r = h.rect
    val m = resources.displayMetrics
    val pill = android.graphics.Rect(m.widthPixels / 2 - dp(170), dp(44), m.widthPixels / 2 + dp(170), dp(94))
    if (android.graphics.Rect.intersects(r, pill)) return true
    val bp = bubbleParams ?: return false
    val size = dp(56)
    return android.graphics.Rect.intersects(r, android.graphics.Rect(bp.x, bp.y, bp.x + size, bp.y + size))
  }

  private fun showLiveOverlay(s: Live) {
    closeOverlay()
    val view = WordOverlayView(this, emptyList(), style, ::onWordTap, ::closeOverlay, live = true)
    view.setLiveStyle(liveStyle())
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, overlayType(),
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      if (Build.VERSION.SDK_INT >= 30) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      else if (Build.VERSION.SDK_INT >= 28) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    runCatching { wm.addView(view, params); s.view = view }
    bubble?.let { b -> bubbleParams?.let { p -> runCatching { wm.removeView(b); wm.addView(b, p) } } }
  }

  /** The phone turned (a film went full screen): read the new screen shape. */
  private fun resizeLive(s: Live) {
    val (w, h, dpi) = screenSize()
    if (w == s.w && h == s.h) return
    s.held?.close(); s.held = null
    val old = s.reader
    s.reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3)
    s.reader.setOnImageAvailableListener({ r -> onLiveFrame(s, r) }, main)
    s.w = w; s.h = h
    runCatching { s.display?.resize(w, h, dpi); s.display?.surface = s.reader.surface }
    runCatching { old.close() }
    s.lastLine = ""
    showLiveOverlay(s)
  }

  /** Tap the bubble while live: keep this line on screen and let the learner tap its words. */
  private fun pauseLive() {
    val words = hits
    stopLive()
    hits = words
    if (words.isEmpty()) Toast.makeText(this, "No words on screen right now", Toast.LENGTH_SHORT).show()
    else showOverlay()
  }

  private fun stopLive() {
    val s = live ?: return
    live = null
    main.removeCallbacks(liveIdleCheck)
    s.held?.close(); s.held = null
    runCatching { s.display?.release() }
    runCatching { s.projection.stop() }
    runCatching { s.reader.close() }
    s.view?.let { runCatching { wm.removeView(it) } }
    s.view = null
    goForeground(capturing = false)
    setBubbleLive(false)
  }

  private val liveIdleCheck: Runnable = object : Runnable {
    override fun run() {
      val s = live ?: return
      if (SystemClock.uptimeMillis() - s.lastChangeAt > 20 * 60_000L) {
        stopLive()
        Toast.makeText(this@BubbleService, "Live colours stopped: no new subtitles for 20 minutes", Toast.LENGTH_LONG).show()
      } else main.postDelayed(this, 60_000)
    }
  }

  /** Red ring while live, green otherwise. */
  private fun setBubbleLive(on: Boolean) {
    (bubble?.background as? GradientDrawable)?.setStroke(dp(if (on) 3 else 2), Color.parseColor(if (on) "#FF3B30" else "#34C759"))
  }
}
