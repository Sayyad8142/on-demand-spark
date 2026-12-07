package app.didisnow.worker

import android.content.Context
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONTokener

/** Resolve payout identity from the verified login, not worker_prefs/auth UID/phone. No writes. */
object PayoutNotificationAccount {
    fun ownWorker(ctx: Context): String? {
        val login = ctx.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        if (!login.contains("supabase_jwt")) return null
        val jwt = BackendSync.freshSessionJwt(ctx) ?: return null
        var conn: HttpURLConnection? = null
        return try {
            conn = URL("https://paywwbuqycovjopryele.supabase.co/rest/v1/rpc/_my_worker_id").openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.connectTimeout = 3000
            conn.readTimeout = 3000
            conn.setRequestProperty("apikey", BackendSync.ANON_KEY_PUBLIC)
            conn.setRequestProperty("Authorization", "Bearer $jwt")
            conn.setRequestProperty("Content-Type", "application/json")
            conn.doOutput = true
            conn.outputStream.use { it.write("{}".toByteArray()) }
            if (conn.responseCode != 200) null else {
                val result = conn.inputStream.bufferedReader().use { JSONTokener(it.readText()).nextValue() }
                (result as? String)?.takeIf { login.contains("supabase_jwt") && BackendSync.sessionJwt(ctx) == jwt && it.matches(Regex("^[0-9a-fA-F-]{36}$")) }
            }
        } catch (_: Exception) { null } finally { conn?.disconnect() }
    }
}