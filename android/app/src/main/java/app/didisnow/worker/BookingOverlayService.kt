package app.didisnow.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import android.os.Looper
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * Singleton guard to prevent multiple overlays from being shown simultaneously
 */
private object OverlaySingleton {
    @Volatile var isShowing: Boolean = false
}


internal const val ACCEPTANCE_CLOSED_MSG = "Booking acceptance is closed. Didi Now operates from 7:00 AM to 7:00 PM."

class BookingOverlayService : Service() {
    private var windowManager: WindowManager? = null
    private var overlayView: View? = null
    private var overlayAdded = false
    private var mediaPlayer: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var isShuttingDown = false
    private var countdownHandler: Handler? = null
    private var countdownRunnable: Runnable? = null
    private var currentAccessToken: String? = null
    
    // Booking status polling
    private var statusCheckHandler: Handler? = null
    private var statusCheckRunnable: Runnable? = null
    private var currentBookingId: String? = null
    private var currentBookingRequestId: String? = null
    // Phase 1C: signed ack token for the current offer — echoed unchanged.
    private var currentAckToken: String? = null
    // Authoritative offer countdown (seconds) resolved from the FCM payload.
    private var offerSecondsLeft: Int = OfferTimer.DEFAULT_TTL_SECONDS
    private var displayedOfferGeneration: Int? = null
    private var offerDeadline: Long = 0L
    
    // Track the startId so we can call stopSelfResult() with it
    private var startIdForStop: Int = 0

    private val endedReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == "DIDI_OFFER_RETIRED" && OfferQueue.isAcceptInFlight(applicationContext, currentBookingId)) return
            if (intent?.action == "DIDI_OFFER_RETIRED" && !OfferAcceptRules.closureApplies(offerDeadline, intent.getLongExtra("expires_at", 0L))) return
            val bookingId = intent?.getStringExtra("booking_id")
            if (BookingOfferLifecycle.matches(currentBookingId, bookingId)) {
                finishAndStop("server_booking_ended")
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        LocalBroadcastManager.getInstance(this).registerReceiver(endedReceiver,
            android.content.IntentFilter("DIDI_BOOKING_ENDED").apply { addAction("DIDI_OFFER_RETIRED") })
    }
    
    // Track ALL windows we add, so we can remove them all in cleanup
    private val addedWindows = mutableListOf<View>()
    
    // Service-level coroutine scope with SupervisorJob
    private val serviceJob = SupervisorJob()
    private val serviceScope = CoroutineScope(Dispatchers.Main.immediate + serviceJob)
    
    // Single-flight guard to prevent double taps
    @Volatile
    private var acceptInFlight = false
    
    // Token refresh throttling
    @Volatile
    private var lastRefreshTime: Long = 0
    private val REFRESH_THROTTLE_MS = 30_000L // 30 seconds minimum between refreshes
    
    companion object {
        private const val SUPABASE_URL = "https://paywwbuqycovjopryele.supabase.co"
        private const val SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBheXd3YnVxeWNvdmpvcHJ5ZWxlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUxNjkyNjksImV4cCI6MjA3MDc0NTI2OX0.js1MaTBkjuGlaDfQjrZpZ9_G8Jy9ygNAB8KpNDiQg8o"
        private const val NOTIFICATION_CHANNEL_ID = "booking_overlay_channel"
        private const val NOTIFICATION_ID = 9001
    }

    override fun onBind(intent: Intent?): IBinder? = null
    
    /**
     * Helper function to safely run UI updates on main thread
     * Guards against shutdown state to avoid touching detached views
     */
    private fun ui(block: () -> Unit) {
        if (isShuttingDown) return
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            Handler(mainLooper).post {
                if (!isShuttingDown) block()
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        android.util.Log.d("BookingOverlay", "🚀 BookingOverlayService.onStartCommand called")
        android.util.Log.d("BookingOverlay", "Intent received (private payload not logged)")
        
        // Save startId for proper cleanup
        startIdForStop = startId

        val mode = intent?.getStringExtra("mode") ?: "show"
        // Persist only after authenticated validation; queued hints cannot replace server state.

        if (mode == "show" && intent != null && !OfferTimer.verified(intent)) {
            serviceScope.launch {
                val recovered = withContext(Dispatchers.IO) { OfferTimer.recover(applicationContext, intent) }
                if (recovered) onStartCommand(intent, flags, startId)
                else if (!OverlaySingleton.isShowing) stopSelfResult(startId)
            }
            return START_NOT_STICKY
        }

        // ── Offer invalidation (another worker was assigned) ───────────────
        // MUST run before the single-visible-offer guard, otherwise the
        // cancel intent is swallowed while an overlay is on screen.
        if (mode == "cancel_offer") {
            val cancelBookingId = intent?.getStringExtra("booking_id") ?: ""
            val cancelRequestId = intent?.getStringExtra("booking_request_id")
            android.util.Log.d("BookingOverlay", "🚫 cancel_offer booking_id=$cancelBookingId req=$cancelRequestId")
            handleCancelOffer(cancelBookingId, cancelRequestId)
            return START_NOT_STICKY
        }

        // Explicit hide must also bypass the guard.
        if (mode == "hide" && OverlaySingleton.isShowing) {
            finishAndStop("hide_mode")
            return START_NOT_STICKY
        }

        // ── FIFO offer queue ──────────────────────────────────────────────
        // Every actionable offer is persisted first (deduplicated by
        // booking_request_id / booking_id) so nothing is ever dropped when an
        // overlay is already on screen.
        val incomingIntent = intent
        if (mode == "show" && incomingIntent != null && incomingIntent.getStringExtra("actionable") != "false") {
            OfferQueue.offerFromIntent(incomingIntent)?.let { incoming ->
                if (OfferQueue.isLocallyBusy(applicationContext)) {
                    android.util.Log.w("BookingOverlay", "🔒 Worker locally busy — offer not queued: ${OfferQueue.bookingIdOf(incoming)}")
                } else {
                    if (OfferQueue.enqueueDetailed(applicationContext, incoming) == OfferQueue.EnqueueResult.REPLACED) {
                        incomingIntent.putExtra("suppress_alert_sound", true)
                    }
                }
                Unit
            }
        }

        // Single-visible-offer guard: additional offers stay in the FIFO queue.
        // A newer server generation of the SAME visible booking is recycled in place.
        if (OverlaySingleton.isShowing) {
            val incomingBookingId = intent?.getStringExtra("booking_id")
            val replaceCurrent = mode == "show" && intent?.getBooleanExtra("suppress_alert_sound", false) == true &&
                !acceptInFlight && !incomingBookingId.isNullOrBlank() && currentBookingId == incomingBookingId
            if (!replaceCurrent) {
                android.util.Log.w("BookingOverlay", "⚠️ Overlay already showing; incoming offer left in FIFO queue")
                return START_NOT_STICKY
            }
            prepareVisibleReplacement()
        }
        // Idle is not a visible alert. A shutdown instance may receive a new
        // start before onDestroy: discard old per-offer state before reuse.
        if (isShuttingDown) resetForNextOffer()
        OverlaySingleton.isShowing = mode == "show"
        
        try {
            // No foreground service needed for overlay
            android.util.Log.d("BookingOverlay", "✅ Service starting without foreground mode")
            
            android.util.Log.d("BookingOverlay", "🎯 Mode: $mode")
            
            when (mode) {
                "hide" -> {
                    android.util.Log.d("BookingOverlay", "🔚 Hide mode - closing overlay")
                    finishAndStop("hide_mode")
                    return START_NOT_STICKY
                }
                "idle" -> {
                    android.util.Log.d("BookingOverlay", "⏸️ Idle mode - service running in background")
                    return START_STICKY
                }
                "show" -> {
                    if (intent == null) {
                        OverlaySingleton.isShowing = false
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    val bookingId = intent.getStringExtra("booking_id") ?: ""
                    currentBookingRequestId = intent.getStringExtra("booking_request_id")
                    currentAckToken = intent?.getStringExtra("ack_token")
                    val bookingType = intent?.getStringExtra("booking_type") ?: "instant"
                    val prealertSent = intent?.getBooleanExtra("prealert_sent", false) ?: false
                    val scheduledTime = intent?.getStringExtra("scheduled_time") ?: ""
                    val customer = intent?.getStringExtra("customer_name") ?: "New Customer"
                    val community = intent?.getStringExtra("community") ?: ""
                    val serviceType = intent?.getStringExtra("service_type") ?: ""
                    val flatNo = intent?.getStringExtra("flat_no") ?: ""
                    val buildingName = (intent?.getStringExtra("building_name") ?: "").trim()
                    val price = intent?.getIntExtra("price_inr", 0) ?: 0
                    displayedOfferGeneration = intent.getStringExtra("offer_generation")?.toIntOrNull()
                    offerDeadline = OfferTimer.deadlineFrom(intent)
                    offerSecondsLeft = OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId)
                    
                    // Try to get access token from Intent first (passed from web)
                    var accessToken = intent?.getStringExtra("ACCESS_TOKEN")
                    android.util.Log.d("BookingOverlay", "🔑 Access token from Intent: ${if (accessToken != null) "✅ Present" else "❌ Not passed"}")

                    android.util.Log.d("BookingOverlay", "📋 Booking details - ID: $bookingId, Type: $bookingType, Prealert: $prealertSent, Scheduled: $scheduledTime, Service: $serviceType, Community: $community")
                    
                    if (bookingId.isEmpty()) {
                        android.util.Log.e("BookingOverlay", "❌ No booking ID provided, cannot show overlay")
                        OverlaySingleton.isShowing = false
                        stopSelf()
                        return START_NOT_STICKY
                    }

                    // Worker just accepted a booking — never open another offer.
                    if (OfferQueue.isLocallyBusy(applicationContext)) {
                        android.util.Log.w("BookingOverlay", "🔒 Worker locally busy — suppressing offer $bookingId")
                        OfferQueue.remove(applicationContext, bookingId, currentBookingRequestId)
                        OfferQueue.cancelNotification(applicationContext, bookingId)
                        OverlaySingleton.isShowing = false
                        stopSelf()
                        return START_NOT_STICKY
                    }

                    // Backend already assigned this booking to another worker —
                    // a delayed/replayed alert must never open a fresh popup.
                    if (OfferQueue.isTaken(applicationContext, bookingId)) {
                        android.util.Log.w("BookingOverlay", "🚫 Offer already assigned elsewhere — not showing $bookingId")
                        OfferQueue.remove(applicationContext, bookingId, currentBookingRequestId)
                        OfferQueue.cancelNotification(applicationContext, bookingId)
                        OverlaySingleton.isShowing = false
                        val nextAfterTaken = OfferQueue.nextValid(applicationContext)
                        if (nextAfterTaken != null) {
                            startService(OfferQueue.toServiceIntent(applicationContext, nextAfterTaken))
                        } else {
                            stopSelf()
                        }
                        return START_NOT_STICKY
                    }

                    // Never show an offer whose original backend TTL already ran out.
                    val incomingOffer = OfferQueue.offerFromIntent(intent)
                    if (incomingOffer != null && (OfferQueue.isExpired(incomingOffer) || OfferQueue.isRetired(applicationContext, incomingOffer))) {
                        android.util.Log.w("BookingOverlay", "⏱️ Offer already expired on arrival: $bookingId")
                        OfferQueue.remove(applicationContext, bookingId, currentBookingRequestId)
                        OfferQueue.cancelNotification(applicationContext, bookingId)
                        OverlaySingleton.isShowing = false
                        val next = OfferQueue.nextValid(applicationContext)
                        if (next != null) {
                            startService(OfferQueue.toServiceIntent(applicationContext, next))
                        } else {
                            stopSelf()
                        }
                        return START_NOT_STICKY
                    }
                    // Mark this offer as the one currently on screen (kept in the
                    // queue so a recreated process can recover it).
                    incomingOffer?.let { OfferQueue.setActive(applicationContext, it) }

                    // Backend is authoritative: any BOOKING_ALERT reaching this
                    // service is a real actionable offer (scheduled offers are
                    // only dispatched inside their window). Only an explicit
                    // actionable=false marks an informational notification.
                    if (intent?.getStringExtra("actionable") == "false") {
                        android.util.Log.w("BookingOverlay", "🔕 Non-actionable notification — no offer UI. booking_id=$bookingId booking_type=$bookingType scheduled_at=$scheduledTime prealert_sent=$prealertSent shown_to_worker=false")
                        stopSelf()
                        return START_NOT_STICKY
                    }


                    // If no token in Intent, try to read from SharedPreferences (fallback)
                    if (accessToken.isNullOrEmpty()) {
                        android.util.Log.d("BookingOverlay", "🔍 No token in Intent, checking SharedPreferences...")
                        val sessionJson = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
                            .getString("didi_session", null)
                        
                        android.util.Log.d("BookingOverlay", "🔍 Session check: ${if (sessionJson != null) "✅ Found" else "❌ Not found"}")
                        
                        if (sessionJson.isNullOrEmpty()) {
                            android.util.Log.e("BookingOverlay", "❌ No session found in SharedPreferences either!")
BackendSync.ackFailureAsync(applicationContext, bookingId, "session_missing", currentBookingRequestId)

                            Toast.makeText(
                                this,
                                "⚠️ Please log in to accept bookings",
                                Toast.LENGTH_LONG
                            ).show()
                            stopSelf()
                            return START_NOT_STICKY
                        }
                        
                        // Parse session to extract access_token
                        try {
                            val session = JSONObject(sessionJson)
                            accessToken = session.optString("accessToken", "")
                            if (accessToken.isNullOrEmpty()) {
                                android.util.Log.e("BookingOverlay", "❌ No accessToken in session!")
BackendSync.ackFailureAsync(applicationContext, bookingId, "session_missing", currentBookingRequestId)

                                Toast.makeText(
                                    this,
                                    "⚠️ Invalid session - Please log in again",
                                    Toast.LENGTH_LONG
                                ).show()
                                stopSelf()
                                return START_NOT_STICKY
                            }
                            android.util.Log.d("BookingOverlay", "✅ Access token from SharedPreferences: present=${!accessToken.isNullOrEmpty()}")
                        } catch (e: Exception) {
                            android.util.Log.e("BookingOverlay", "❌ Failed to parse session JSON", e)
BackendSync.ackFailureAsync(applicationContext, bookingId, "session_missing", currentBookingRequestId)

                            Toast.makeText(
                                this,
                                "⚠️ Session error - Please log in again",
                                Toast.LENGTH_LONG
                            ).show()
                            stopSelf()
                            return START_NOT_STICKY
                        }
                    } else {
                        android.util.Log.d("BookingOverlay", "✅ Using access token from Intent")
                    }
                    
                    // Final validation
                    if (accessToken.isNullOrEmpty()) {
                        android.util.Log.e("BookingOverlay", "❌ No valid access token found!")
                        BackendSync.ackFailureAsync(applicationContext, bookingId, "session_missing", currentBookingRequestId)
                        Toast.makeText(
                            this,
                            "⚠️ Please log in to accept bookings",
                            Toast.LENGTH_LONG
                        ).show()
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    
                    // Store token for use in updateBooking
                    currentAccessToken = accessToken
                    android.util.Log.d("BookingOverlay", "✅ Token validated and cached - proceeding to show overlay")

                    // Store booking ID for status polling
                    currentBookingId = bookingId
                    
                    // No "display over other apps" permission (optional by policy):
                    // open the full-screen booking screen instead of a silent toast.
                    // Android allows this while the app is open; in the background
                    // the high-priority booking notification remains the path.
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
                        !android.provider.Settings.canDrawOverlays(this)) {
                        android.util.Log.w("BookingOverlay", "🚫 No overlay permission — opening booking screen for $bookingId")
                        BackendSync.ackFailureAsync(applicationContext, bookingId, "overlay_blocked", currentBookingRequestId, currentAckToken)
                        OverlaySingleton.isShowing = false
                        fallbackToActivity(intent)
                        stopSelf()
                        return START_NOT_STICKY
                    }

                    try {
                        NotificationDiagnostics.record(applicationContext, "popup_requested", bookingId, currentBookingRequestId, "overlay", observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                        showOverlay(bookingId, customer, community, serviceType, flatNo, price, buildingName,
                            intent.getBooleanExtra("suppress_alert_sound", false))
                    } catch (e: Exception) {
                        android.util.Log.e("BookingOverlay", "❌ showOverlay failed, falling back to activity", e)
                        NotificationDiagnostics.record(applicationContext, "popup_failed", bookingId, currentBookingRequestId, "overlay_create", observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                        fallbackToActivity(intent)
                        stopSelf()
                    }
                }
            }
            
            return START_NOT_STICKY
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ onStartCommand failed", e)
            fallbackToActivity(intent)
            stopSelf()
            return START_NOT_STICKY
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                "Booking Overlay",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows booking overlay alerts"
            }
            val notificationManager = getSystemService(NotificationManager::class.java)
            notificationManager?.createNotificationChannel(channel)
        }
    }

    private fun startForegroundService() {
        // Foreground service removed - overlay works without foreground service
        android.util.Log.d("BookingOverlay", "✅ Overlay service starting (no foreground required)")
    }

    private fun showOverlay(bookingId: String, customer: String, community: String, serviceType: String, flatNo: String, price: Int, buildingName: String = "", suppressAlertEffects: Boolean = false) {
        android.util.Log.d("BookingOverlay", "🖼️ showOverlay called")
        ReconnectReminderNotifier.yieldToBooking(applicationContext)
        
        if (!suppressAlertEffects) {
            playAlertSound()
            startContinuousVibration()
        }
        
        // Check overlay permission
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (!android.provider.Settings.canDrawOverlays(this)) {
                android.util.Log.e("BookingOverlay", "❌ No overlay permission! Cannot show overlay.")
                Toast.makeText(this, "Overlay permission required", Toast.LENGTH_LONG).show()
                stopSelf()
                return
            }
            android.util.Log.d("BookingOverlay", "✅ Overlay permission granted")
        }
        
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        android.util.Log.d("BookingOverlay", "📱 WindowManager obtained")

        // Inflate the overlay layout
        val inflater = getSystemService(Context.LAYOUT_INFLATER_SERVICE) as LayoutInflater
        overlayView = inflater.inflate(R.layout.overlay_booking_alert, null)
        android.util.Log.d("BookingOverlay", "📄 Overlay layout inflated")

        // Set overlay window parameters
        val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_SYSTEM_ALERT
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT, // Fullscreen height
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
        }

        // Set booking details
        overlayView?.findViewById<TextView>(R.id.title)?.text = "New Booking"
        overlayView?.findViewById<TextView>(R.id.subtitle)?.text = serviceType
        overlayView?.findViewById<TextView>(R.id.customerName)?.text = customer
        overlayView?.findViewById<TextView>(R.id.community)?.text = community
        // Villa communities: show the villa number as a whole unit, never parsed
        val isVilla = community.contains("villa", ignoreCase = true)
        val unitLabel = if (isVilla) {
            if (flatNo.startsWith("Villa", ignoreCase = true)) flatNo else "Villa $flatNo"
        } else {
            "Flat #$flatNo"
        }
        overlayView?.findViewById<TextView>(R.id.flatNo)?.text = unitLabel
        overlayView?.findViewById<TextView>(R.id.price)?.text = "₹$price"
        
        // Block/Building communities: block comes from the booking payload.
        val block = AddressFormat.blockLabel(buildingName)
        val towerNo = when {
            isVilla -> "—"
            block != null -> block
            flatNo.isNotBlank() -> flatNo.firstOrNull { it.isDigit() }?.toString() ?: "—"
            else -> "—"
        }
        overlayView?.findViewById<TextView>(R.id.towerNo)?.text = towerNo
        overlayView?.findViewById<TextView>(R.id.towerNoLabel)?.text =
            if (block != null) "🏢 Block: " else "🏢 Tower: "
        if (isVilla) {
            overlayView?.findViewById<TextView>(R.id.towerNo)?.visibility = android.view.View.GONE
        }
        
        // Set service-specific image
        val serviceImageView = overlayView?.findViewById<ImageView>(R.id.serviceImage)
        val imageResource = when {
            serviceType.contains("bathroom", ignoreCase = true) -> R.drawable.service_bathroom
            serviceType.contains("maid", ignoreCase = true) || 
            serviceType.contains("dish", ignoreCase = true) -> R.drawable.service_maid
            else -> R.drawable.service_maid // Default to maid image
        }
        serviceImageView?.setImageResource(imageResource)
        
        // Start blinking animation for siren icon
        val sirenIcon = overlayView?.findViewById<ImageView>(R.id.sirenIcon)
        sirenIcon?.startAnimation(android.view.animation.AnimationUtils.loadAnimation(this, R.anim.blink_animation))
        
        android.util.Log.d("BookingOverlay", "✅ Overlay populated with booking data, tower number, service image, and blinking siren")
        
        // Prepare countdown handler (will start after view is added)
        val countdownText = overlayView?.findViewById<TextView>(R.id.countdown)
        val countdownCircle = overlayView?.findViewById<android.widget.ProgressBar>(R.id.countdownCircle)
        var secondsLeft = OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId)
        val totalSeconds = maxOf(secondsLeft, OfferTimer.DEFAULT_TTL_SECONDS)
        countdownCircle?.max = totalSeconds
        countdownHandler = Handler(mainLooper)
        countdownRunnable = object : Runnable {
            override fun run() {
                secondsLeft = OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId)
                if (isShuttingDown || overlayView == null) {
                    android.util.Log.d("BookingOverlay", "🧹 Countdown cancelled - service shutting down")
                    return
                }
                if (secondsLeft > 0) {
                    ui { 
                        countdownText?.text = "${secondsLeft}s"
                        countdownCircle?.progress = secondsLeft
                        
                        // Change countdown text color based on time remaining
                        val textColor = when {
                            secondsLeft > totalSeconds / 2 -> android.graphics.Color.parseColor("#22C55E") // Green
                            secondsLeft > 10 -> android.graphics.Color.parseColor("#F59E0B") // Orange
                            else -> android.graphics.Color.parseColor("#DC2626") // Red
                        }
                        countdownText?.setTextColor(textColor)
                    }
                    android.util.Log.d("BookingOverlay", "⏱️ Countdown: ${secondsLeft}s")
                    countdownHandler?.postDelayed(this, 1000)
                } else {
                    android.util.Log.d("BookingOverlay", "⏱️ Countdown expired - auto closing")
                    BackendSync.ackDeliveryAsync(applicationContext, bookingId, "offer_expired", currentBookingRequestId, currentAckToken)
                    finishAndStop("countdown_expired")
                }
            }
        }

        // Handle Accept button with debouncing
        overlayView?.findViewById<Button>(R.id.btnAccept)?.setOnClickListener {
            // Singleton check: already closed elsewhere
            if (!OverlaySingleton.isShowing) {
                android.util.Log.d("BookingOverlay", "⚠️ Accept ignored - overlay already closed")
                return@setOnClickListener
            }
            
            if (isShuttingDown || acceptInFlight) {
                android.util.Log.d("BookingOverlay", "⚠️ Accept ignored - already in flight or shutting down")
                return@setOnClickListener
            }
            
            // Guard against null overlay
            if (overlayView == null) {
                android.util.Log.d("BookingOverlay", "⚠️ Accept ignored - overlay view null")
                return@setOnClickListener
            }
            
            if ((isShuttingDown || OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId) <= 0)) {
                finishAndStop("offer_expired_before_accept")
                return@setOnClickListener
            }

            // Device-wide single flight: only ONE acceptance attempt per booking,
            // across overlay / full-screen activity / web UI.
            if (!OfferQueue.beginAcceptance(applicationContext, bookingId)) {
                android.util.Log.d("BookingOverlay", "⚠️ Accept ignored - acceptance already claimed for $bookingId")
                return@setOnClickListener
            }
            acceptInFlight = true
            android.util.Log.d("BookingOverlay", "✅ Accept button clicked")
            NotificationDiagnostics.record(applicationContext, "worker_interaction", bookingId, currentBookingRequestId, "accept_tapped", observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
            BackendSync.ackDeliveryAsync(applicationContext, bookingId, "accept_tapped", currentBookingRequestId, currentAckToken)
            
            // Disable buttons immediately to prevent double taps
            val acceptBtn = overlayView?.findViewById<Button>(R.id.btnAccept)
            val rejectBtn = overlayView?.findViewById<Button>(R.id.btnReject)
            acceptBtn?.isEnabled = false
            acceptBtn?.text = BookingAcceptText.text(this, "processing")
            rejectBtn?.isEnabled = false
            
            stopAlertSound()
            stopVibration()
            
            // Cancel countdown safely
            countdownRunnable?.let { r -> 
                countdownHandler?.removeCallbacks(r)
                android.util.Log.d("BookingOverlay", "🧹 Countdown cancelled")
            }
            
            // Cancel status polling
            statusCheckRunnable?.let { r ->
                statusCheckHandler?.removeCallbacks(r)
                android.util.Log.d("BookingOverlay", "🧹 Status polling cancelled")
            }
            
            if (bookingId.isEmpty()) {
                ui { Toast.makeText(this, "Error: No booking ID", Toast.LENGTH_SHORT).show() }
                acceptInFlight = false
                finishAndStop("no_booking_id")
                return@setOnClickListener
            }
            
            // Wrap entire flow with 12s watchdog timeout
            serviceScope.launch {
                var outcome = "unknown"
                // A retryable failure (network / timeout / login refresh) keeps a
                // still-valid offer open; "Server rejected: …" (taken / expired)
                // and acceptance-closed are final and close it.
                var retryable = false
                try {
                    // Each HTTP operation is bounded. A coroutine watchdog cannot
                    // cancel blocking HttpURLConnection; it could label a committed
                    // assignment as a timeout and release the claim prematurely.
                    updateBooking(bookingId, "accepted")
                    outcome = "accept_success"
                } catch (t: Throwable) {
                    android.util.Log.e("BookingOverlay", "❌ Accept flow crashed", t)
                    outcome = "accept_exception"
                    val decision = if (t.message == ACCEPTANCE_CLOSED_MSG) "closed" else OfferAcceptRules.outcome(t.message)
                    retryable = decision == "retry"
                    if (decision == "closed") {
                        outcome = "acceptance_closed"
                        // Never re-show this offer; drop the queue too (closed for the day).
                        OfferQueue.markTaken(applicationContext, bookingId)
                        OfferQueue.clearAll(applicationContext, "acceptance_closed")
                    }
                    if (!retryable) {
                        val reason = BookingAcceptText.text(this@BookingOverlayService, OfferAcceptRules.messageKey(t.message))
                        ui { Toast.makeText(this@BookingOverlayService, reason, Toast.LENGTH_LONG).show() }
                    }
                } finally {
                    // Always close overlay and stop service
                    acceptInFlight = false
                    if (outcome == "accept_success") {
                        // Backend confirmed WE won — never treat this booking as
                        // taken by somebody else afterwards.
                        OfferQueue.markAcceptedByMe(applicationContext, bookingId)
                    }
                    // Release the device-wide claim in every case; a failed or
                    // timed-out attempt must be retryable.
                    OfferQueue.endAcceptance(applicationContext, bookingId)
                    // Tell React layer to refresh either way (it will fetch latest state)
                    LocalBroadcastManager.getInstance(applicationContext)
                        .sendBroadcast(Intent("DIDI_BOOKING_REFRESH").apply { putExtra("booking_id", bookingId) })

                    // Retryable failure while the offer window is still open:
                    // keep the pop-up, re-enable the buttons and resume the
                    // countdown from the real remaining time (never extended).
                    val remaining = OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId)
                    if (retryable && remaining > 0 && !isShuttingDown && overlayView != null &&
                        !OfferQueue.isTaken(applicationContext, bookingId)) {
                        secondsLeft = remaining
                        ui {
                            overlayView?.findViewById<Button>(R.id.btnAccept)?.isEnabled = true
                            overlayView?.findViewById<Button>(R.id.btnReject)?.isEnabled = true
                            overlayView?.findViewById<Button>(R.id.btnAccept)?.text = BookingAcceptText.text(this@BookingOverlayService, "accept")
                            Toast.makeText(this@BookingOverlayService, BookingAcceptText.text(this@BookingOverlayService, "retry"), Toast.LENGTH_LONG).show()
                        }
                        countdownRunnable?.let { r -> countdownHandler?.post(r) }
                        startBookingStatusPolling(bookingId)
                        android.util.Log.d("BookingOverlay", "↩️ Accept retryable ($outcome) — offer kept open, ${remaining}s left")
                        return@launch
                    }
                    if (retryable) {
                        ui { Toast.makeText(this@BookingOverlayService, "Network slow. Will refresh.", Toast.LENGTH_SHORT).show() }
                    }
                    
                    // Launch MainActivity to bring app to foreground showing the accepted booking
                    if (outcome == "accept_success") {
                        try {
                            val appIntent = Intent(this@BookingOverlayService, MainActivity::class.java).apply {
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                                putExtra("navigate_to", "home")
                                putExtra("booking_id", bookingId)
                            }
                            startActivity(appIntent)
                            android.util.Log.d("BookingOverlay", "✅ Launched MainActivity with booking: $bookingId")
                        } catch (e: Exception) {
                            android.util.Log.e("BookingOverlay", "❌ Failed to launch MainActivity", e)
                        }
                    }
                    
                    finishAndStop(outcome)
                }
            }
        }

        // Handle Reject button with debouncing
        overlayView?.findViewById<Button>(R.id.btnReject)?.setOnClickListener {
            // Singleton check: already closed elsewhere
            if (!OverlaySingleton.isShowing) {
                android.util.Log.d("BookingOverlay", "⚠️ Reject ignored - overlay already closed")
                return@setOnClickListener
            }
            
            if (isShuttingDown || acceptInFlight) {
                android.util.Log.d("BookingOverlay", "⚠️ Reject ignored - already in flight or shutting down")
                return@setOnClickListener
            }
            
            // Guard against null overlay
            if (overlayView == null) {
                android.util.Log.d("BookingOverlay", "⚠️ Reject ignored - overlay view null")
                return@setOnClickListener
            }
            if ((isShuttingDown || OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId) <= 0)) {
                finishAndStop("offer_expired_before_reject")
                return@setOnClickListener
            }
            
            acceptInFlight = true
            android.util.Log.d("BookingOverlay", "❌ Reject button clicked")
            NotificationDiagnostics.record(applicationContext, "worker_interaction", bookingId, currentBookingRequestId, "reject_tapped", observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
            BackendSync.ackDeliveryAsync(applicationContext, bookingId, "reject_tapped", currentBookingRequestId, currentAckToken)
            
            // Disable buttons immediately
            val acceptBtn = overlayView?.findViewById<Button>(R.id.btnAccept)
            val rejectBtn = overlayView?.findViewById<Button>(R.id.btnReject)
            acceptBtn?.isEnabled = false
            rejectBtn?.isEnabled = false
            
            stopAlertSound()
            stopVibration()
            
            // Cancel countdown safely
            countdownRunnable?.let { r ->
                countdownHandler?.removeCallbacks(r)
                android.util.Log.d("BookingOverlay", "🧹 Countdown cancelled")
            }
            
            // Cancel status polling
            statusCheckRunnable?.let { r ->
                statusCheckHandler?.removeCallbacks(r)
                android.util.Log.d("BookingOverlay", "🧹 Status polling cancelled")
            }
            
            if (bookingId.isEmpty()) {
                ui { Toast.makeText(this, "Error: No booking ID", Toast.LENGTH_SHORT).show() }
                acceptInFlight = false
                finishAndStop("no_booking_id")
                return@setOnClickListener
            }
            
            // Wrap entire flow with 12s watchdog timeout
            serviceScope.launch {
                var outcome = "unknown"
                try {
                    val finished = withTimeoutOrNull(12_000) {
                        updateBooking(bookingId, "rejected")
                        true
                    }
                    outcome = if (finished == true) "reject_success" else "reject_timeout"
                    if (finished != true) {
                        ui { Toast.makeText(this@BookingOverlayService, "Network slow. Will refresh.", Toast.LENGTH_SHORT).show() }
                    }
                } catch (t: Throwable) {
                    android.util.Log.e("BookingOverlay", "❌ Reject flow crashed", t)
                    outcome = "reject_exception"
                    ui { Toast.makeText(this@BookingOverlayService, "Reject failed", Toast.LENGTH_SHORT).show() }
                } finally {
                    // Always close overlay and stop service
                    acceptInFlight = false
                    // Tell React layer to refresh either way (it will fetch latest state)
                    LocalBroadcastManager.getInstance(applicationContext)
                        .sendBroadcast(Intent("DIDI_BOOKING_REFRESH").apply { putExtra("booking_id", bookingId) })
                    finishAndStop(outcome)
                }
            }
        }

        // Add overlay to window and track it
        try {
            android.util.Log.d("BookingOverlay", "➕ Adding overlay to window manager...")
            windowManager?.addView(overlayView, params)
            overlayAdded = true
            // Track this window for guaranteed cleanup
            overlayView?.let { addedWindows.add(it) }
            android.util.Log.d("BookingOverlay", "✅ Overlay added successfully! Starting countdown and status monitoring...")

            // Only acknowledge after the window has drawn a visible frame.
            overlayView?.viewTreeObserver?.addOnDrawListener(object : android.view.ViewTreeObserver.OnDrawListener {
                private var acked = false
                override fun onDraw() {
                    val view = overlayView ?: return
                    if (!acked && AlertPresentationRules.mayAcknowledge(view.isAttachedToWindow,
                            view.isShown, true, isShuttingDown, OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId))) {
                        acked = true
                        view.post { if (!isShuttingDown && view.isShown) {
                            NotificationDiagnostics.record(applicationContext, "popup_displayed", bookingId, currentBookingRequestId, "visible", observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                            BackendSync.ackDeliveryAsync(applicationContext, bookingId, "popup_shown", currentBookingRequestId, currentAckToken)
                        } }
                    }
                }
            })


            // Start countdown AFTER view is added to window
            countdownRunnable?.let { r -> countdownHandler?.post(r) }

            // Start booking status polling to detect if another worker accepts
            startBookingStatusPolling(bookingId)
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Failed to add overlay to window", e)
            e.printStackTrace()
            // Tell backend exactly why the popup did not show
            NotificationDiagnostics.record(applicationContext, "popup_failed", bookingId, currentBookingRequestId, "window_add", observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
            BackendSync.ackFailureAsync(applicationContext, bookingId, "popup_failed", currentBookingRequestId, currentAckToken)
            Toast.makeText(this, "Failed to show overlay: ${e.message}", Toast.LENGTH_LONG).show()
            OverlaySingleton.isShowing = false
            stopSelf()
        }
    }
    
    /**
     * Invalidates ONE offer because the backend assigned it to another worker.
     *
     * - If it is the offer on screen: stop countdown + status polling, close
     *   the popup and drain the FIFO queue to the next STILL-VALID offer.
     * - If it is only queued: drop that entry and its tray notification.
     * Unrelated offers are never touched.
     */
    private fun handleCancelOffer(bookingId: String, requestId: String?) {
        if (bookingId.isBlank() && requestId.isNullOrBlank()) return
        val ctx = applicationContext

        // Our own acceptance (in flight or already won) must never be cancelled
        // by a realtime/assignment callback for the SAME booking.
        if (acceptInFlight && currentBookingId == bookingId) {
            android.util.Log.d("BookingOverlay", "🛡️ cancel_offer ignored — own acceptance in flight $bookingId")
            return
        }
        if (OfferQueue.isAcceptInFlight(ctx, bookingId) || OfferQueue.isAcceptedByMe(ctx, bookingId)) {
            android.util.Log.d("BookingOverlay", "🛡️ cancel_offer ignored — booking accepted by this device $bookingId")
            return
        }

        OfferQueue.markTaken(ctx, bookingId)

        val isOnScreen = OverlaySingleton.isShowing && !isShuttingDown &&
            (currentBookingId == bookingId ||
                (!requestId.isNullOrBlank() && currentBookingRequestId == requestId))

        if (isOnScreen) {
            android.util.Log.d("BookingOverlay", "🚫 Cancelling visible offer $bookingId (assigned elsewhere)")
            // finishAndStop stops the countdown + polling, removes the offer,
            // cancels its tray notification and drains the next valid offer.
            finishAndStop("booking_taken_by_another_worker")
            return
        }

        OfferQueue.remove(ctx, bookingId, requestId)
        OfferQueue.cancelNotification(ctx, bookingId)
        if (!OverlaySingleton.isShowing) stopSelf()
    }

    private fun startBookingStatusPolling(bookingId: String) {
        statusCheckHandler = Handler(mainLooper)
        statusCheckRunnable = object : Runnable {
            override fun run() {
                if (isShuttingDown || overlayView == null) {
                    android.util.Log.d("BookingOverlay", "🧹 Status polling cancelled - service shutting down")
                    return
                }
                
                // Capture this Runnable instance so we can use it inside the coroutine
                val runnable = this
                
                // Check booking status in background
                serviceScope.launch {
                    try {
                        // Our own acceptance is running/finished for this booking:
                        // booking_offer_open will read false because WE won it.
                        // Never interpret that as "another worker accepted".
                        if (acceptInFlight ||
                            OfferQueue.isAcceptInFlight(applicationContext, bookingId) ||
                            OfferQueue.isAcceptedByMe(applicationContext, bookingId)
                        ) {
                            android.util.Log.d("BookingOverlay", "🛡️ Status poll paused — acceptance in progress for $bookingId")
                            return@launch
                        }
                        val isStillAvailable = checkBookingStatus(bookingId)
                        if (acceptInFlight || OfferQueue.isAcceptInFlight(applicationContext, bookingId)) {
                            android.util.Log.d("BookingOverlay", "🛡️ Status poll result discarded — acceptance started meanwhile")
                            return@launch
                        }
                        if (!isStillAvailable) {
                            android.util.Log.d("BookingOverlay", "📢 Booking $bookingId no longer available - another worker accepted it")
                            OfferQueue.markTaken(applicationContext, bookingId)
                            ui {
                                Toast.makeText(
                                    this@BookingOverlayService,
                                    "Booking was accepted by another worker",
                                    Toast.LENGTH_SHORT
                                ).show()
                            }
                            finishAndStop("booking_taken_by_another_worker")
                        } else {
                            // Schedule next check in 2 seconds
                            statusCheckHandler?.postDelayed(runnable, 2000)
                        }
                    } catch (e: Exception) {
                        android.util.Log.e("BookingOverlay", "❌ Error checking booking status", e)
                        // Continue polling even on error
                        statusCheckHandler?.postDelayed(runnable, 2000)
                    }
                }
            }
        }
        // Start first check after 2 seconds
        statusCheckRunnable?.let { r -> statusCheckHandler?.postDelayed(r, 2000) }
    }
    
    /**
     * Is this offer still open?
     *
     * Uses the SECURITY DEFINER RPC `booking_offer_open`, which needs only the
     * anon key — the overlay runs outside the web session (Firebase auth), so
     * a user JWT is not reliably available here. Returns false ONLY when the
     * backend positively says the booking is no longer pending/unassigned;
     * any network/parse failure keeps the offer open.
     */
    private suspend fun checkBookingStatus(bookingId: String): Boolean = withContext(Dispatchers.IO) {
        if (bookingId.isBlank()) return@withContext true
        try {
            val url = URL("$SUPABASE_URL/rest/v1/rpc/booking_offer_open")
            val connection = url.openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.connectTimeout = 5000
                connection.readTimeout = 5000
                connection.setRequestProperty("apikey", SUPABASE_ANON_KEY)
                connection.setRequestProperty("Authorization", "Bearer $SUPABASE_ANON_KEY")
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use {
                    it.write("""{"p_booking_id":"$bookingId"}""".toByteArray())
                }

                val responseCode = connection.responseCode
                if (responseCode == 200) {
                    val body = connection.inputStream.bufferedReader().use { it.readText() }.trim()
                    android.util.Log.d("BookingOverlay", "📊 booking_offer_open($bookingId) = $body")
                    return@withContext body != "false"
                }
                android.util.Log.e("BookingOverlay", "❌ Offer status check failed: $responseCode")
                return@withContext true // Assume still available on error
            } finally {
                connection.disconnect()
            }
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Error in checkBookingStatus", e)
            return@withContext true // Assume still available on error
        }
    }
    
    /**
     * Save session to ALL storage keys - keeps native and web in sync.
     * This prevents "already_used" refresh token errors.
     */
    private fun saveSessionToAllStores(
        accessToken: String,
        refreshToken: String,
        expiresIn: Int,
        user: JSONObject?
    ) {
        val prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
        val expiresAt = (System.currentTimeMillis() / 1000) + expiresIn
        
        // 1. Native format for didi_session (used by overlay/activity)
        val nativeSession = JSONObject().apply {
            put("accessToken", accessToken)
            put("refreshToken", refreshToken)
            put("expiresIn", expiresIn)
            if (user != null) put("user", user)
        }
        
        // 2. Supabase JS format for didi-worker-session (used by web layer)
        val webSession = JSONObject().apply {
            put("access_token", accessToken)
            put("refresh_token", refreshToken)
            put("expires_at", expiresAt)
            put("expires_in", expiresIn)
            put("token_type", "bearer")
            if (user != null) put("user", user)
        }
        
        prefs.edit()
            .putString("didi_session", nativeSession.toString())
            .putString("didi-worker-session", webSession.toString())
            .apply()
        
        // Also update worker_prefs for legacy access
        getSharedPreferences("worker_prefs", MODE_PRIVATE)
            .edit()
            .putString("supabase_jwt", accessToken)
            .apply()
        
        android.util.Log.d("BookingOverlay", "💾 Session synced to both stores")
    }
    
    /**
     * Refresh the access token using the refresh token
     * Returns the new access token, or null if refresh failed
     */
    private fun refreshAccessToken(): String? {
        // Throttle: don't refresh if we refreshed within last 30 seconds
        val now = System.currentTimeMillis()
        if (now - lastRefreshTime < REFRESH_THROTTLE_MS) {
            android.util.Log.d("BookingOverlay", "⏳ Refresh throttled - last refresh ${(now - lastRefreshTime) / 1000}s ago")
            // Return current token from storage
            val sessionJson = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
                .getString("didi_session", null)
            if (!sessionJson.isNullOrEmpty()) {
                try {
                    return JSONObject(sessionJson).optString("accessToken", "")
                } catch (e: Exception) {
                    return null
                }
            }
            return null
        }
        
        try {
            val prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
            val sessionJson = prefs.getString("didi_session", null)
            
            if (sessionJson.isNullOrEmpty()) {
                android.util.Log.e("BookingOverlay", "❌ No session found for refresh")
                return null
            }
            
            val session = JSONObject(sessionJson)
            val currentAccessToken = session.optString("accessToken", "")
            val expiresAt = session.optLong("expiresAt", 0)
            val refreshToken = session.optString("refreshToken", "")
            
            // Check if token expires in next 2 minutes (120 seconds)
            val expiresInSeconds = expiresAt - (now / 1000)
            if (expiresInSeconds > 120 && currentAccessToken.isNotEmpty()) {
                android.util.Log.d("BookingOverlay", "✅ Token still valid for ${expiresInSeconds}s - skipping refresh")
                return currentAccessToken
            }
            
            if (refreshToken.isEmpty()) {
                android.util.Log.e("BookingOverlay", "❌ No refresh token in session")
                return null
            }
            
            android.util.Log.d("BookingOverlay", "🔄 Refreshing access token (expires in ${expiresInSeconds}s)...")
            
            val url = URL("$SUPABASE_URL/auth/v1/token?grant_type=refresh_token")
            val connection = url.openConnection() as HttpURLConnection
            
            try {
                connection.requestMethod = "POST"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                connection.setRequestProperty("apikey", SUPABASE_ANON_KEY)
                connection.setRequestProperty("Content-Type", "application/json")
                connection.doOutput = true
                
                val payload = """{"refresh_token":"$refreshToken"}"""
                connection.outputStream.use { os ->
                    os.write(payload.toByteArray())
                }
                
                val responseCode = connection.responseCode
                android.util.Log.d("BookingOverlay", "🔄 Refresh response code: $responseCode")
                
                if (responseCode in 200..299) {
                    val responseBody = connection.inputStream.bufferedReader().use { it.readText() }
                    val newSession = JSONObject(responseBody)
                    
                    val newAccessToken = newSession.optString("access_token", "")
                    val newRefreshToken = newSession.optString("refresh_token", refreshToken)
                    val expiresIn = newSession.optInt("expires_in", 3600)
                    
                    if (newAccessToken.isNotEmpty()) {
                        // Save to ALL storage keys to keep web + native in sync
                        saveSessionToAllStores(
                            newAccessToken, 
                            newRefreshToken, 
                            expiresIn, 
                            if (session.has("user")) session.optJSONObject("user") else null
                        )
                        
                        // Update cached token
                        this@BookingOverlayService.currentAccessToken = newAccessToken
                        lastRefreshTime = System.currentTimeMillis()
                        
                        android.util.Log.d("BookingOverlay", "✅ [NATIVE] Token refreshed -> wrote didi_session + didi-worker-session")
                        return newAccessToken
                    }
                } else {
                    val errorBody = connection.errorStream?.bufferedReader()?.use { it.readText() } ?: "No error details"
                    android.util.Log.e("BookingOverlay", "❌ Token refresh failed: $responseCode - $errorBody")
                }
            } finally {
                connection.disconnect()
            }
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Token refresh exception", e)
        }
        
        return null
    }
    
    private suspend fun updateBooking(bookingId: String, action: String) {
        withContext(Dispatchers.IO) {
            val accountEpoch = NativeAccountLifetime.capture()
            android.util.Log.d("BookingOverlay", "📤 Updating booking $bookingId with action: $action")
            
            // Get access token - try multiple sources
            var jwt = if (action == "accepted") BackendSync.freshSessionJwt(applicationContext) else currentAccessToken
            
            if (action != "accepted" && jwt.isNullOrEmpty()) {
                android.util.Log.d("BookingOverlay", "🔍 No cached token, checking SharedPreferences...")
                val sessionJson = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
                    .getString("didi_session", null)
                
                if (!sessionJson.isNullOrEmpty()) {
                    try {
                        val session = JSONObject(sessionJson)
                        jwt = session.optString("accessToken", "")
                        android.util.Log.d("BookingOverlay", "🔑 Token from SharedPreferences: present=${!jwt.isNullOrEmpty()}")
                    } catch (e: Exception) {
                        android.util.Log.e("BookingOverlay", "❌ Failed to parse session", e)
                    }
                }
            }
            
            // If no token or token might be expired, try refreshing first
            if (action != "accepted" && jwt.isNullOrEmpty()) {
                android.util.Log.d("BookingOverlay", "🔄 No token found, attempting refresh...")
                jwt = refreshAccessToken()
            } else if (action != "accepted") {
                // Proactively refresh if we have a session - token may be expired
                android.util.Log.d("BookingOverlay", "🔄 Proactively refreshing token to ensure it's valid...")
                val refreshedToken = refreshAccessToken()
                if (!refreshedToken.isNullOrEmpty()) {
                    jwt = refreshedToken
                }
            }
            
            if (jwt.isNullOrEmpty()) {
                android.util.Log.e("BookingOverlay", "❌ No access token available after refresh attempt!")
                throw IllegalStateException("No access token available - Please log in again")
            }
            
            android.util.Log.d("BookingOverlay", "✅ Using token: present=${!jwt.isNullOrEmpty()}")
            
            if (action == "accepted") {
                try {
                if (MandatoryUpdateGate.required(applicationContext, SUPABASE_URL, SUPABASE_ANON_KEY)) {
                    throw IllegalStateException(MandatoryUpdateGate.message(applicationContext))
                }
                if ((isShuttingDown || OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId) <= 0)) {
                    throw IllegalStateException("Server rejected: offer-expired")
                }
                val checked = OwnOfferPreflight.snapshot(SUPABASE_URL, SUPABASE_ANON_KEY, jwt, bookingId, currentBookingRequestId, offerDeadline, displayedOfferGeneration)
                // A read may shorten the timer, never extend the original alert.
                offerDeadline = minOf(offerDeadline, checked.deadline)
                val v2Id = checked.identity
                val rpcUrl = URL("$SUPABASE_URL/rest/v1/rpc/${if (v2Id != null) OfferV2.ACCEPT_RPC else OfferAcceptanceContract.rpc()}")
                val connection = rpcUrl.openConnection() as HttpURLConnection
                
                try {
                    connection.requestMethod = "POST"
                    connection.connectTimeout = 8000
                    connection.readTimeout = 8000
                    connection.setRequestProperty("apikey", SUPABASE_ANON_KEY)
                    connection.setRequestProperty("Authorization", "Bearer $jwt")
                    connection.setRequestProperty("Content-Type", "application/json")
                    connection.doOutput = true

                    val jsonPayload = OfferV2.payload(bookingId, v2Id)
                    connection.outputStream.use { os ->
                        if (!NativeAccountLifetime.current(accountEpoch)) throw IllegalStateException("Session changed")
                        if ((isShuttingDown || OfferTimer.remainingUntil(offerDeadline, currentBookingId, currentBookingRequestId) <= 0)) {
                            throw IllegalStateException("Server rejected: offer-expired")
                        }
                        os.write(jsonPayload.toByteArray())
                    }

                    val responseCode = connection.responseCode
                    android.util.Log.d("BookingOverlay", "📡 RPC code: $responseCode")
                
                    val responseBody = if (responseCode in 200..299) {
                        connection.inputStream.bufferedReader().use { it.readText() }
                    } else {
                        connection.errorStream?.bufferedReader()?.use { it.readText() } ?: "No error details"
                    }

                    android.util.Log.d("BookingOverlay", "📄 Accept response received (body not logged)")
                    if (!NativeAccountLifetime.current(accountEpoch)) throw IllegalStateException("Session changed")
                    
                    if (responseCode in 200..299) {
                        // Response is the JSONB object directly, not in an array
                        val json = JSONObject(responseBody.ifEmpty { "{}" })
                        val success = json.opt("success") == true && json.opt("accepted") != false
                        
                        if (success) {
                            NotificationDiagnostics.record(applicationContext, "server_acceptance_result", bookingId, currentBookingRequestId, "accepted", responseCode, observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                            android.util.Log.d("BookingOverlay", "✅ Accept success")
                            val newWin = OfferAcceptanceContract.newAcceptanceEffects(success, json.opt("already_accepted"))
                            if (newWin) {
                            StartOtpAlarmEngine.reconcile(applicationContext, false)
                            withContext(Dispatchers.Main) {
                                ui {
                                    Toast.makeText(
                                        this@BookingOverlayService,
                                        "✅ Booking accepted!",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                            }
                            }
                            // Always refresh after server confirmation, including
                            // an idempotent repeated winner (without success audio).
                            val intent = Intent("DIDI_BOOKING_ACCEPTED").apply {
                                putExtra("booking_id", bookingId)
                            }
                            LocalBroadcastManager.getInstance(applicationContext).sendBroadcast(intent)
                            android.util.Log.d("BookingOverlay", "📡 Broadcast sent: DIDI_BOOKING_ACCEPTED")
                        } else {
                            NotificationDiagnostics.record(applicationContext, "server_acceptance_result", bookingId, currentBookingRequestId, "refused", responseCode, observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                            val error = OfferAcceptRules.serverError(json.optString("code"), json.optString("error", "Unknown error"))
                            android.util.Log.d("BookingOverlay", "❌ Accept failed: $error")
                            throw IllegalStateException("Server rejected: $error")
                        }
                    } else if (responseBody.contains("BOOKING_ACCEPTANCE_CLOSED:")) {
                        NotificationDiagnostics.record(applicationContext, "server_acceptance_result", bookingId, currentBookingRequestId, "closed", responseCode, observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                        // Outside operating hours (P0001). Final answer — no retry.
                        throw IllegalStateException(ACCEPTANCE_CLOSED_MSG)
                    } else {
                        NotificationDiagnostics.record(applicationContext, "server_acceptance_result", bookingId, currentBookingRequestId, "http_error", responseCode, observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                        // HTTP error - throw with details
                        val errorMsg = try {
                            val json = JSONObject(responseBody)
                            json.optString("message", json.optString("error", json.optString("msg", "HTTP $responseCode")))
                        } catch (e: Exception) {
                            "HTTP $responseCode: ${responseBody.take(200)}"
                        }
                        android.util.Log.d("BookingOverlay", "❌ Accept failed: $errorMsg")
                        throw IllegalStateException(errorMsg)
                    }
                } finally {
                    connection.disconnect()
                }
                } catch (e: Exception) {
                    if (NativeAccountLifetime.current(accountEpoch) && OwnOfferPreflight.assigned(SUPABASE_URL, SUPABASE_ANON_KEY, jwt, bookingId)
                        && NativeAccountLifetime.current(accountEpoch)) {
                        LocalBroadcastManager.getInstance(applicationContext).sendBroadcast(
                            Intent("DIDI_BOOKING_ACCEPTED").putExtra("booking_id", bookingId))
                    } else throw e
                }
            } else {
                // Reject via reject_booking_offer: the backend resolves the worker from
                // the session (no client-supplied worker id) and refuses expired /
                // already-assigned offers. Success only when the backend confirms.
                var (code, body) = postRejectOffer(bookingId, jwt)
                if (code == 401 || code == 403) {
                    android.util.Log.w("BookingOverlay", "🔐 Reject got $code — refreshing session and retrying once")
                    val fresh = refreshAccessToken()
                    if (fresh.isNullOrEmpty()) {
                        ui { Toast.makeText(this@BookingOverlayService, "Please open the app and log in to reject", Toast.LENGTH_LONG).show() }
                        throw IllegalStateException("session_expired")
                    }
                    val retry = postRejectOffer(bookingId, fresh)
                    code = retry.first; body = retry.second
                }
                val json = try { JSONObject(body.ifEmpty { "{}" }) } catch (_: Exception) { JSONObject() }
                val confirmed = code in 200..299 && json.optBoolean("success", false) && json.optBoolean("confirmed", false)
                if (confirmed) {
                    NotificationDiagnostics.record(applicationContext, "server_rejection_result", bookingId, currentBookingRequestId, "confirmed", code, observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                    android.util.Log.d("BookingOverlay", "✅ Reject confirmed by backend")
                    val msg = if (json.optBoolean("should_notify", false)) "Booking offered to next available workers" else "Booking rejected"
                    withContext(Dispatchers.Main) { ui { Toast.makeText(this@BookingOverlayService, msg, Toast.LENGTH_SHORT).show() } }
                } else {
                    NotificationDiagnostics.record(applicationContext, "server_rejection_result", bookingId, currentBookingRequestId, "not_confirmed", code, observedOfferGeneration = NotificationDiagnostics.offerGeneration(applicationContext, currentBookingRequestId, currentAckToken))
                    val err = json.optString("error", "HTTP $code")
                    android.util.Log.d("BookingOverlay", "❌ Reject not confirmed: $err")
                    val msg = when (err) {
                        "offer-expired" -> "This offer has expired"
                        "booking-already-accepted", "offer-closed" -> "This booking is no longer available"
                        else -> "Couldn't reject. Please try again."
                    }
                    withContext(Dispatchers.Main) { ui { Toast.makeText(this@BookingOverlayService, msg, Toast.LENGTH_SHORT).show() } }
                    throw IllegalStateException("reject_not_confirmed:$err")
                }
            }
        }
    }

    /**
     * Removes all tracked windows from WindowManager
     * Safe to call multiple times - idempotent
     */
    private fun cleanupAllWindows() {
        android.util.Log.d("BookingOverlay", "🪟 cleanupAllWindows: ${addedWindows.size} windows to remove")
        
        // Remove in reverse order (LIFO) to be safe
        for (v in addedWindows.asReversed()) {
            try {
                if (v.isAttachedToWindow) {
                    windowManager?.removeViewImmediate(v)
                    android.util.Log.d("BookingOverlay", "✅ Removed window: ${v.javaClass.simpleName}")
                }
            } catch (t: Throwable) {
                android.util.Log.w("BookingOverlay", "⚠️ removeViewImmediate warn for ${v.javaClass.simpleName}", t)
            }
        }
        addedWindows.clear()
        android.util.Log.d("BookingOverlay", "🧹 All windows cleared from tracking list")
    }

    /**
     * Final cleanup and service stop using stopSelfResult for deterministic shutdown
     * Guarantees singleton reset and all windows removed
     */
    /** POST reject_booking_offer; returns (httpCode, body). Never throws on HTTP errors. */
    private fun postRejectOffer(bookingId: String, jwt: String): Pair<Int, String> {
        val v2Id = try { OfferV2.lookup(SUPABASE_URL, SUPABASE_ANON_KEY, jwt, bookingId, currentBookingRequestId, offerDeadline, displayedOfferGeneration) }
            catch (e: OfferV2.OlderGeneration) { return 200 to """{"success":false,"confirmed":false,"error":"offer-closed"}""" }
        val conn = URL("$SUPABASE_URL/rest/v1/rpc/${if (v2Id != null) OfferV2.REJECT_RPC else "reject_booking_offer"}").openConnection() as HttpURLConnection
        return try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 8000
            conn.readTimeout = 8000
            conn.setRequestProperty("apikey", SUPABASE_ANON_KEY)
            conn.setRequestProperty("Authorization", "Bearer $jwt")
            conn.setRequestProperty("Content-Type", "application/json")
            conn.doOutput = true
            conn.outputStream.use { it.write(OfferV2.payload(bookingId, v2Id).toByteArray()) }
            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: ""
            code to body
        } finally {
            conn.disconnect()
        }
    }

    private fun finishAndStop(reason: String) {
        if (isShuttingDown) {
            android.util.Log.d("BookingOverlay", "⚠️ finishAndStop already called, skipping duplicate")
            return
        }
        
        isShuttingDown = true
        android.util.Log.d("BookingOverlay", "🛑 finishAndStop: $reason")
        
        // Stop sound and vibration
        try {
            stopAlertSound()
            stopVibration()
        } catch (e: Throwable) {
            android.util.Log.e("BookingOverlay", "❌ Error stopping sound/vibration", e)
        }
        
        // Cancel countdown
        try {
            countdownRunnable?.let { countdownHandler?.removeCallbacks(it) }
            countdownRunnable = null
            countdownHandler = null
        } catch (e: Throwable) {
            android.util.Log.e("BookingOverlay", "❌ Error cancelling countdown", e)
        }
        
        // Cancel status polling
        try {
            statusCheckRunnable?.let { statusCheckHandler?.removeCallbacks(it) }
            statusCheckRunnable = null
            statusCheckHandler = null
        } catch (e: Throwable) {
            android.util.Log.e("BookingOverlay", "❌ Error cancelling status polling", e)
        }
        
        // Remove all windows
        cleanupAllWindows()
        
        // Clear references
        overlayAdded = false
        overlayView = null
        windowManager = null

        // ── Offer lifecycle: retire this offer, then drain the FIFO queue ──
        val ctx = applicationContext
        val finishedBookingId = currentBookingId
        try {
            OfferQueue.remove(ctx, finishedBookingId, currentBookingRequestId)
            OfferQueue.setActive(ctx, null)
            OfferQueue.cancelNotification(ctx, finishedBookingId)

            if (reason == "accept_success") {
                // Backend confirmed the acceptance — the worker is now busy.
                // Suppress every remaining offer locally (backend stays final).
                OfferQueue.markLocallyBusy(ctx)
                OfferQueue.clearAll(ctx, "worker_accepted_$finishedBookingId")
            }
        } catch (e: Throwable) {
            android.util.Log.e("BookingOverlay", "❌ Offer queue cleanup failed", e)
        }

        // Reset singleton flag BEFORE any queue drain so the next offer can show.
        OverlaySingleton.isShowing = false

        val terminalShutdown = reason == "onDestroy" || reason == "onTaskRemoved" || reason == "hide_mode"
        val nextOffer = if (terminalShutdown || reason == "accept_success" || OfferQueue.isLocallyBusy(ctx)) {
            null
        } else {
            try { OfferQueue.nextValid(ctx) } catch (e: Throwable) { null }
        }

        if (nextOffer != null) {
            android.util.Log.d("BookingOverlay", "⏭️ Draining queue → next offer ${OfferQueue.bookingIdOf(nextOffer)}")
            resetForNextOffer()
            Handler(mainLooper).postDelayed({
                try {
                    startService(OfferQueue.toServiceIntent(ctx, nextOffer))
                } catch (e: Throwable) {
                    android.util.Log.e("BookingOverlay", "❌ Failed to start next queued offer", e)
                    stopSelf()
                }
            }, 350)
            return
        }
        
        // Stop foreground
        try {
            stopForeground(true)
            android.util.Log.d("BookingOverlay", "🛑 Foreground stopped")
        } catch (e: Throwable) {
            android.util.Log.e("BookingOverlay", "❌ Error stopping foreground", e)
        }
        
        // Use stopSelfResult to ensure we stop the correct started instance
        val stopped = stopSelfResult(startIdForStop)
        android.util.Log.d("BookingOverlay", "stopSelfResult($startIdForStop) -> $stopped")
    }

    /**
     * Recycles this service instance so the next queued offer can be shown
     * with its own immutable data and its own original expiry.
     */
    /** Recycles the current visible service without retiring the replacement generation. */
    private fun prepareVisibleReplacement() {
        stopAlertSound()
        stopVibration()
        countdownRunnable?.let { countdownHandler?.removeCallbacks(it) }
        statusCheckRunnable?.let { statusCheckHandler?.removeCallbacks(it) }
        countdownRunnable = null
        countdownHandler = null
        statusCheckRunnable = null
        statusCheckHandler = null
        cleanupAllWindows()
        resetForNextOffer()
        OverlaySingleton.isShowing = false
    }

    private fun resetForNextOffer() {
        isShuttingDown = false
        acceptInFlight = false
        overlayAdded = false
        overlayView = null
        windowManager = null
        currentBookingId = null
        currentBookingRequestId = null
        currentAckToken = null
        currentAccessToken = null
        offerDeadline = 0L
        offerSecondsLeft = OfferTimer.DEFAULT_TTL_SECONDS
        addedWindows.clear()
    }

    @Deprecated("Use finishAndStop instead", ReplaceWith("finishAndStop(\"legacy\")"))
    private fun closeOverlayAndStop(reason: String) {
        finishAndStop(reason)
    }

    @Deprecated("Use finishAndStop instead", ReplaceWith("finishAndStop(\"legacy\")"))
    private fun closeOverlay() {
        finishAndStop("legacy")
    }

    private fun playAlertSound() {
        try {
            // Stop any existing sound
            stopAlertSound()
            
            // Use custom loud ringtone from raw resources. Built in a local
            // first so a failed prepare()/start() never leaks the player.
            val player = MediaPlayer()
            try {
                player.setAudioAttributes(
                    AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .build()
                )
                player.setDataSource(
                    this@BookingOverlayService,
                    android.net.Uri.parse("android.resource://${packageName}/${R.raw.new_loud_ringtone}")
                )
                player.isLooping = true // Loop the alarm sound
                player.setVolume(1.0f, 1.0f) // Max volume
                player.prepare()
                player.start()
                mediaPlayer = player
            } catch (e: Exception) {
                try { player.release() } catch (_: Exception) {}
                throw e
            }
            
            android.util.Log.d("BookingOverlay", "🔊 Alert sound started (custom ringtone)")
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Failed to play alert sound", e)
        }
    }
    
    private fun startContinuousVibration() {
        try {
            vibrator = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            
            if (vibrator?.hasVibrator() == true) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    // Android 8.0+: Use VibrationEffect for continuous pattern
                    // Pattern: [delay, vibrate, pause, vibrate, ...]
                    val pattern = longArrayOf(0, 500, 200, 500, 200) // 500ms vibrate, 200ms pause, repeat
                    val effect = VibrationEffect.createWaveform(pattern, 0) // 0 = repeat from index 0
                    vibrator?.vibrate(effect)
                } else {
                    // Older Android: Use deprecated pattern method
                    @Suppress("DEPRECATION")
                    val pattern = longArrayOf(0, 500, 200, 500, 200)
                    @Suppress("DEPRECATION")
                    vibrator?.vibrate(pattern, 0) // 0 = repeat from index 0
                }
                android.util.Log.d("BookingOverlay", "📳 Continuous vibration started")
            } else {
                android.util.Log.w("BookingOverlay", "⚠️ Vibrator not available")
            }
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Failed to start vibration", e)
        }
    }
    
    private fun stopVibration() {
        try {
            vibrator?.cancel()
            vibrator = null
            android.util.Log.d("BookingOverlay", "🛑 Vibration stopped")
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Failed to stop vibration", e)
        }
    }

    private fun stopAlertSound() {
        try {
            val player = mediaPlayer
            mediaPlayer = null
            if (player != null) {
                try {
                    if (player.isPlaying) player.stop()
                } catch (_: Exception) {
                } finally {
                    // Always release, even if stop() threw.
                    try { player.release() } catch (_: Exception) {}
                }
            }
            android.util.Log.d("BookingOverlay", "🔇 Alert sound stopped")
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Failed to stop alert sound", e)
        }
    }

    private fun fallbackToActivity(intent: Intent?) {
        android.util.Log.d("BookingOverlay", "🔄 Falling back to BookingAlertActivity")
        BookingNotifications.post(this, intent?.getStringExtra("booking_id"), intent)
        if (!BookingAlertActivity.isOfferVisible() && !MainActivity.canOpenBookingActivity(this)) return
        try {
            val activityIntent = Intent(this, BookingAlertActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                intent?.extras?.let { putExtras(it) }
            }
            startActivity(activityIntent)
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Failed to start fallback activity", e)
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        android.util.Log.d("BookingOverlay", "onTaskRemoved - stopping overlay service")
        // BookingOverlayService should stop when task is removed (it's only for active alerts)
        finishAndStop("onTaskRemoved")
    }

    override fun onDestroy() {
        android.util.Log.d("BookingOverlay", "🧹 onDestroy called")
        LocalBroadcastManager.getInstance(this).unregisterReceiver(endedReceiver)
        
        // Reset singleton FIRST in case of crash or forced destroy
        OverlaySingleton.isShowing = false
        
        // Cancel coroutines to prevent any pending work from trying to update closed views
        try {
            serviceJob.cancel()
            android.util.Log.d("BookingOverlay", "🚫 Coroutines cancelled in onDestroy")
        } catch (e: Exception) {
            android.util.Log.e("BookingOverlay", "❌ Error cancelling coroutines", e)
        }
        
        // Then cleanup if not already done
        if (!isShuttingDown) {
            finishAndStop("onDestroy")
        }
        
        super.onDestroy()
        android.util.Log.d("BookingOverlay", "✅ onDestroy complete")
    }
}
