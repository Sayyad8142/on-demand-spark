package app.didisnow.worker

import android.content.Context
import com.google.android.gms.tasks.Tasks
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** Read-only preflight, off the UI thread. No cache, auth change, transfer or update trigger. */
object MandatoryUpdateGate {
    fun required(context: Context, baseUrl: String, anonKey: String): Boolean {
        var connection: HttpURLConnection? = null
        return try {
            val build = BuildConfig.VERSION_CODE
            val http = URL("$baseUrl/rest/v1/rpc/get_app_update_decision").openConnection() as HttpURLConnection
            connection = http
            http.requestMethod = "POST"
            http.connectTimeout = 2500
            http.readTimeout = 2500
            http.setRequestProperty("apikey", anonKey)
            http.setRequestProperty("Authorization", "Bearer $anonKey")
            http.setRequestProperty("Content-Type", "application/json")
            http.setRequestProperty("Cache-Control", "no-cache")
            http.doOutput = true
            http.outputStream.use { it.write(JSONObject().put("_app", "worker").put("_platform", "android").put("_build", build).toString().toByteArray()) }
            if (http.responseCode !in 200..299) return false
            val answer = JSONObject(http.inputStream.bufferedReader().use { it.readText() })
            if (answer.optInt("contract_version", -1) != 1 || answer.optString("decision") != "force") return false
            if (answer.optString("store_url") != "https://play.google.com/store/apps/details?id=app.didisnow.worker") return false
            val info = Tasks.await(AppUpdateManagerFactory.create(context).appUpdateInfo, 2500, TimeUnit.MILLISECONDS)
            val available = when (info.updateAvailability()) {
                UpdateAvailability.UPDATE_AVAILABLE, UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS -> info.availableVersionCode().toLong()
                else -> 0L
            }
            UpdateGateRules.requiresUpdate(answer.optString("app"), answer.optString("platform"), answer.optString("decision"),
                build.toLong(), answer.optLong("installed_build", -1), answer.optLong("min_build", -1), answer.optLong("latest_build", -1), available)
        } catch (_: Exception) { false } finally { connection?.disconnect() }
    }

    fun message(context: Context): String = when (context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en")) {
        "hi" -> "ऐप अपडेट ज़रूरी है। नई बुकिंग स्वीकार करने से पहले ऐप अपडेट करें।"
        "te" -> "యాప్ నవీకరణ అవసరం. కొత్త బుకింగ్ అంగీకరించే ముందు యాప్‌ను నవీకరించండి."
        else -> "App Update Required. Update before accepting a new booking."
    }
}