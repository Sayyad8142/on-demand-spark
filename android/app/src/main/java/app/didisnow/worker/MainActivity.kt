package app.didisnow.worker

import android.content.Context
import android.content.BroadcastReceiver
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import androidx.core.content.ContextCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.getcapacitor.BridgeActivity
import com.getcapacitor.Plugin
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "ForegroundService")
class ForegroundServicePlugin : Plugin() {
    @com.getcapacitor.PluginMethod
    fun start(call: com.getcapacitor.PluginCall) {
        // Foreground service removed - FCM handles notifications
        // Save login state to persist across reboots
        val prefs = context.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        prefs.edit().putBoolean("is_logged_in", true).apply()
        
        call.resolve()
    }

    @com.getcapacitor.PluginMethod
    fun stop(call: com.getcapacitor.PluginCall) {
        // Foreground service removed - FCM handles notifications
        // Clear login state
        val prefs = context.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        prefs.edit().putBoolean("is_logged_in", false).apply()
        
        call.resolve()
    }
}

class MainActivity : BridgeActivity() {
    companion object {
        @Volatile private var foreground = false
        @JvmStatic fun appStateForDiagnostics(): String = if (foreground) "foreground" else "background"
        @JvmStatic fun canOpenBookingActivity(ctx: Context): Boolean {
            val locked = (ctx.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager)?.isKeyguardLocked ?: true
            return AlertPresentationRules.mayOpenActivity(foreground, locked)
        }
    }
    private val inAppUpdateManager by lazy { InAppUpdateManager(this) }
    private var payoutPageReady = false
    private var pendingPayoutNavigation: Intent? = null
    private var pendingReconnectNavigation: Intent? = null

    private val payoutReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) { refreshPayoutScreens() }
    }

    private fun refreshPayoutScreens() {
        bridge?.webView?.post {
            bridge?.webView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('payoutSuccess'));", null)
        }
    }

    private val cancellationReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val bookingId = intent?.getStringExtra("booking_id") ?: ""
            dispatchCancellationAlertToWebView(bookingId)
        }
    }

    private val reassignedReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val bookingId = intent?.getStringExtra("booking_id") ?: ""
            dispatchReassignedAlertToWebView(bookingId)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // OTA: Check boot health and restore/rollback BEFORE Capacitor loads the WebView
        handleOtaBootHealth()

        // Register custom Capacitor plugins BEFORE super.onCreate().
        // BridgeActivity loads the WebView/bridge inside super.onCreate(), so
        // registering after super makes JS see custom plugins as "not implemented".
        registerPlugin(ForegroundServicePlugin::class.java)
        registerPlugin(PracticeNotificationsPlugin::class.java)
        registerPlugin(OverlayPlugin::class.java)
        registerPlugin(AuthBridge::class.java)
        registerPlugin(SmsRetrieverPlugin::class.java)
        registerPlugin(LiveUpdatePlugin::class.java) // registered as "DidiLiveUpdate" via annotation
        registerPlugin(BatteryOptimizationPlugin::class.java)
        registerPlugin(CancellationVoicePlugin::class.java)
        registerPlugin(StartOtpAlarmPlugin::class.java)
        registerPlugin(WorkerStorePlugin::class.java)
        registerPlugin(PassbookScannerPlugin::class.java)
        
        // Only payout navigation waits for the real page; booking handling is unchanged.
        bridgeBuilder.addWebViewListener(object : com.getcapacitor.WebViewListener() {
            override fun onPageStarted(webView: android.webkit.WebView) { payoutPageReady = false }
            override fun onPageLoaded(webView: android.webkit.WebView) {
                payoutPageReady = true
                val pending = pendingPayoutNavigation
                pendingPayoutNavigation = null
                if (pending != null) handleNavigationIntent(pending)
                val reminder = pendingReconnectNavigation
                pendingReconnectNavigation = null
                if (reminder != null) handleNavigationIntent(reminder)
            }
        })
        super.onCreate(savedInstanceState)
        
        android.util.Log.d("MainActivity", "🚀 App starting — permissions handled by JS PermissionOnboarding screen")
        
        // NOTE: native AlertDialog removed. The web-side PermissionOnboarding
        // screen now drives the entire permission UX (notifications, overlay,
        // battery optimization, activity recognition) so workers see one
        // unified flow instead of multiple surprise system popups.
        
        // Handle intent if launched from overlay
        handleNavigationIntent(intent)
        deliverPendingCancellationAlert()
        ConfirmedCancellation.recover(this)
        deliverPendingReassignedAlert()

        // Google Play In-App Updates trigger DISABLED: the Admin Panel minimum
        // build (checked in the web layer) is the sole mandatory-update authority.

        // Telemetry — schedule periodic native heartbeat + fire one immediately
        // so the backend sees this device is reachable even before JS layer boots.
        try {
            HeartbeatWorker.schedule(this)
            BackendSync.sendHeartbeatAsync(this, "open")
            AckRetryWorker.flushOpportunistic(this, "open")
        } catch (e: Exception) {
            android.util.Log.w("MainActivity", "Heartbeat schedule failed: ${e.message}")
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && foreground) try { ReconnectReminderNotifier.onForegroundFocus(this) } catch (_: Exception) {}
    }

    override fun onResume() {
        super.onResume()
        foreground = true
        // Genuine foreground open: outdated Stay Connected reminders are discarded after this.
        try { ReconnectReminderNotifier.recordVerifiedOpen(this) } catch (_: Exception) {}
        LocalBroadcastManager.getInstance(this).registerReceiver(payoutReceiver, IntentFilter("PAYOUT_UPDATED"))
        refreshPayoutScreens()
        LocalBroadcastManager.getInstance(this).registerReceiver(
            cancellationReceiver,
            IntentFilter("BOOKING_CANCELLED_ALERT")
        )
        LocalBroadcastManager.getInstance(this).registerReceiver(
            reassignedReceiver,
            IntentFilter("BOOKING_REASSIGNED_ALERT")
        )
        deliverPendingCancellationAlert()
        deliverPendingReassignedAlert()
        // Fire a foreground heartbeat each time worker brings the app back.
        try { BackendSync.sendHeartbeatAsync(this, "foreground") } catch (_: Exception) {}
        // Flush any ACKs that failed to send in the background.
        try { AckRetryWorker.flushOpportunistic(this, "resume") } catch (_: Exception) {}
    }

    @Deprecated("Capacitor still routes legacy startActivityForResult here")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        inAppUpdateManager.handleActivityResult(requestCode, resultCode, data)
    }

    override fun onPause() {
        foreground = false
        LocalBroadcastManager.getInstance(this).unregisterReceiver(payoutReceiver)
        LocalBroadcastManager.getInstance(this).unregisterReceiver(cancellationReceiver)
        LocalBroadcastManager.getInstance(this).unregisterReceiver(reassignedReceiver)
        super.onPause()
    }
    
    // IMPORTANT: must match BridgeActivity/Activity signature (non-null Intent)
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        android.util.Log.d("MainActivity", "🟡 onNewIntent called")
        handleNavigationIntent(intent)
    }
    
    // Accept nullable Intent and guard reads
    private fun handleNavigationIntent(intent: Intent?) {
        val bookingId = intent?.getStringExtra("booking_id") ?: intent?.getStringExtra("bookingId")
        val navigateTo = intent?.getStringExtra("navigate_to")
            ?: intent?.getStringExtra("screen")
            ?: if (!bookingId.isNullOrEmpty()) "bookings" else null
        
        android.util.Log.d("MainActivity", "🧭 Navigation intent: navigateTo=$navigateTo, bookingId=$bookingId")
        
        if (intent?.hasExtra("reconnect_reminder_id") == true) {
            if (!ReconnectReminderNotifier.captureTap(this, intent)) return
            if (!payoutPageReady) { pendingReconnectNavigation = Intent(intent); return }
            val owner = intent.getStringExtra("reconnect_owner") ?: return
            val js = "window.__pendingReconnectNavigation={screen:'home',reconnectOwner:${NativeEventScript.jsonString(owner)}};window.dispatchEvent(new CustomEvent('native:navigate',{detail:window.__pendingReconnectNavigation}));"
            bridge?.webView?.post { bridge?.webView?.evaluateJavascript(js, null) }
            return
        }
        if (navigateTo.isNullOrEmpty()) return
        if (NativeEventScript.safeScreen(navigateTo) == "payouts" && !payoutPageReady) {
            pendingPayoutNavigation = intent
            return
        }

        if (intent?.getStringExtra("alert_type") == "BOOKING_CANCELLED") {
            dispatchCancellationAlertToWebView(bookingId ?: "")
        }
        
        // Allowlisted screen + strict UUIDs, JSON-encoded (never string-interpolated into script).
        val js = NativeEventScript.navigate(navigateTo, bookingId, intent?.getStringExtra("payout_id")) ?: return
        bridge?.webView?.post { bridge?.webView?.evaluateJavascript(js, null) }
    }

    private fun dispatchCancellationAlertToWebView(bookingId: String) {
        val js = NativeEventScript.cancelled(bookingId) ?: return
        bridge?.webView?.post { bridge?.webView?.evaluateJavascript(js, null) }
    }

    private fun deliverPendingCancellationAlert() {
        val prefs = getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        val bookingId = prefs.getString("pending_cancelled_booking_id", null) ?: return
        val createdAt = prefs.getLong("pending_cancelled_booking_at", 0L)
        if (!CancellationSignalRules.isPendingSignalFresh(createdAt, System.currentTimeMillis()) || bookingId.isBlank()) {
            prefs.edit().remove("pending_cancelled_booking_id").remove("pending_cancelled_booking_at").apply()
            return
        }
        dispatchCancellationAlertToWebView(bookingId)
        ConfirmedCancellation.receive(this, bookingId)
        // Retain the bounded hint until JS/native has verified it; page listeners may not be ready yet.
    }

    private fun dispatchReassignedAlertToWebView(bookingId: String) {
        val js = NativeEventScript.reassigned(bookingId) ?: return
        bridge?.webView?.post { bridge?.webView?.evaluateJavascript(js, null) }
    }

    private fun deliverPendingReassignedAlert() {
        val prefs = getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        val bookingId = prefs.getString("pending_reassigned_booking_id", null) ?: return
        val createdAt = prefs.getLong("pending_reassigned_booking_at", 0L)
        if (bookingId.isBlank() || createdAt <= 0L || System.currentTimeMillis() - createdAt > 300000L) {
            prefs.edit().remove("pending_reassigned_booking_id").remove("pending_reassigned_booking_at").apply()
            return
        }
        dispatchReassignedAlertToWebView(bookingId)
        prefs.edit().remove("pending_reassigned_booking_id").remove("pending_reassigned_booking_at").apply()
    }
    
    /**
     * OTA Boot Health Check — runs BEFORE super.onCreate() / WebView load.
     * 
     * Logic:
     * 1. If there is a pending_version and boot was NOT confirmed last run → rollback.
     *    This means the previous OTA bundle crashed before React could call confirmBoot().
     * 2. If there is a confirmed active path with valid index.html → restore it via
     *    CapWebViewSettings so Capacitor loads from the OTA bundle.
     * 3. Otherwise → use built-in APK bundle (default).
     */
    private fun handleOtaBootHealth() {
        try {
            val prefs = getSharedPreferences("didi_live_update_prefs", Context.MODE_PRIVATE)
            val pendingVersion = prefs.getString("pending_bundle_version", null)
            val bootConfirmed = prefs.getBoolean("boot_confirmed", true) // default true = no pending
            val activePath = prefs.getString("active_bundle_path", null)
            val activeVersion = prefs.getString("active_bundle_version", null)
            
            android.util.Log.d("MainActivity", "📦 OTA boot check: pending=$pendingVersion confirmed=$bootConfirmed active=$activeVersion path=$activePath")
            
            // Case 1: Pending version exists but boot was NOT confirmed → ROLLBACK
            if (!pendingVersion.isNullOrEmpty() && !bootConfirmed) {
                android.util.Log.w("MainActivity", "📦 OTA: Boot NOT confirmed for $pendingVersion — ROLLING BACK")
                
                // Remember the failed version (never installed again) and clear OTA state,
                // keeping the failed-version history.
                LiveUpdatePlugin.addFailedVersion(this, pendingVersion, "boot_not_confirmed")
                val failed = prefs.getString(LiveUpdatePlugin.PREF_FAILED_VERSIONS, "[]")
                val reason = prefs.getString(LiveUpdatePlugin.PREF_LAST_ROLLBACK, null)
                prefs.edit().clear()
                    .putString(LiveUpdatePlugin.PREF_FAILED_VERSIONS, failed)
                    .putString(LiveUpdatePlugin.PREF_LAST_ROLLBACK, reason)
                    .commit()
                
                // Delete all downloaded / staged bundles
                java.io.File(filesDir, LiveUpdatePlugin.BUNDLES_DIR).deleteRecursively()
                java.io.File(filesDir, LiveUpdatePlugin.STAGING_DIR).deleteRecursively()
                
                // Clear CapWebViewSettings so Capacitor loads from built-in
                val capPrefs = getSharedPreferences("CapWebViewSettings", Context.MODE_PRIVATE)
                capPrefs.edit().remove("serverBasePath").apply()
                android.util.Log.w("MainActivity", "📦 OTA: Rolled back to built-in bundle")
                return
            }
            
            // Case 2: Active path exists and is valid → restore it
            if (!activePath.isNullOrEmpty()) {
                val bundleDir = java.io.File(activePath)
                val indexFile = java.io.File(bundleDir, "index.html")
                
                if (bundleDir.exists() && indexFile.exists()) {
                    val capPrefs = getSharedPreferences("CapWebViewSettings", Context.MODE_PRIVATE)
                    capPrefs.edit().putString("serverBasePath", activePath).apply()
                    android.util.Log.d("MainActivity", "📦 OTA: Restored bundle path: $activePath")
                } else {
                    // Bundle corrupted/missing → clear (keep failed history) and use built-in
                    val failed = prefs.getString(LiveUpdatePlugin.PREF_FAILED_VERSIONS, "[]")
                    prefs.edit().clear().putString(LiveUpdatePlugin.PREF_FAILED_VERSIONS, failed).apply()
                    val capPrefs = getSharedPreferences("CapWebViewSettings", Context.MODE_PRIVATE)
                    capPrefs.edit().remove("serverBasePath").apply()
                    android.util.Log.w("MainActivity", "📦 OTA: Bundle path invalid, cleared → using built-in")
                }
            }
            // Case 3: No OTA bundle active → Capacitor defaults to built-in (no action needed)
            
        } catch (e: Exception) {
            android.util.Log.e("MainActivity", "📦 OTA: Error in boot health check", e)
        }
    }
}
