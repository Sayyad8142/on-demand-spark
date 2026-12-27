package app.didisnow.worker

import java.net.InetAddress
import java.net.ServerSocket
import java.net.URI
import java.time.Instant
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Loopback HTTP only. Uses Android-available java.net APIs, not JDK-only com.sun modules. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], manifest = Config.NONE)
class OwnOfferPreflightTest {
    private val booking = "11111111-2222-4333-8444-555555555555"
    private val request = "22222222-2222-4333-8444-555555555555"
    private val worker = "33333333-2222-4333-8444-555555555555"
    private fun serve(reply: (String) -> Pair<Int, String>, check: (String, AtomicInteger) -> Unit) {
        val calls = AtomicInteger(); val running = AtomicBoolean(true); val failure = AtomicReference<Throwable>()
        val server = ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"))
        val thread = Thread {
            try {
                while (running.get()) server.accept().use { socket ->
                    socket.soTimeout = 4000
                    val reader = socket.getInputStream().bufferedReader()
                    val start = reader.readLine().split(" ")
                    val headers = mutableMapOf<String,String>()
                    while (true) { val line=reader.readLine() ?: break; if (line.isEmpty()) break; val split=line.indexOf(':'); if(split>0)headers[line.substring(0,split).lowercase()]=line.substring(split+1).trim() }
                    calls.incrementAndGet(); assertEquals("GET",start[0]); assertEquals("Bearer synthetic-login",headers["authorization"])
                    val (code,raw) = reply(start[1]); val body=raw.toByteArray(Charsets.UTF_8)
                    socket.getOutputStream().use { out -> out.write("HTTP/1.1 $code Test\r\nContent-Type: application/json\r\nDate: ${java.time.ZonedDateTime.now(java.time.ZoneOffset.UTC).format(java.time.format.DateTimeFormatter.RFC_1123_DATE_TIME)}\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray()); out.write(body) }
                }
            } catch (t: Throwable) { if (running.get()) failure.set(t) }
        }
        thread.start()
        try { check("http://127.0.0.1:${server.localPort}", calls) }
        finally { running.set(false);server.close();thread.join(5000);failure.get()?.let {throw it} }
    }
    private fun server(status: String = "pending", code: Int = 200, deadline: Long = Instant.now().epochSecond + 60, check: (String, AtomicInteger) -> Unit) {
        serve({ path ->
            val uri=URI(path);assertEquals("/rest/v1/booking_requests",uri.path)
            assertTrue(uri.query.contains("id=eq.$request"));assertTrue(uri.query.contains("booking_id=eq.$booking"))
            val row=JSONObject().put("id",request).put("status",status).put("timeout_at",Instant.ofEpochSecond(deadline).toString()).put("offer_generation",3).put("booking_id",booking).put("bookings",JSONObject().put("id",booking).put("status","pending").put("worker_id",JSONObject.NULL).put("booking_type","instant"))
            code to "[$row]"
        },check)
    }
    @Test fun validNativeOffersUseOneExactOwnReadForDeadlineAndGeneration() = server { base, calls ->
        repeat(120) {
            val found=OwnOfferPreflight.snapshot(base,"public","synthetic-login",booking,request)
            assertEquals(request,found.identity?.requestId);assertEquals(3,found.identity?.generation);assertTrue(found.deadline>Instant.now().epochSecond)
        }
        assertEquals(120,calls.get())
    }
    @Test fun expiredReadCannotCreateAnAcceptance() = server(deadline=Instant.now().epochSecond-1) { base, calls ->
        try {OwnOfferPreflight.snapshot(base,"public","synthetic-login",booking,request);fail("expired should refuse")}
        catch(e:IllegalStateException){assertEquals("offer-expired",e.message)};assertEquals(1,calls.get())
    }
    @Test fun closedReadCannotCreateAnAcceptance() = server(status="lost") { base, calls ->
        try {OwnOfferPreflight.snapshot(base,"public","synthetic-login",booking,request);fail("lost should refuse")}
        catch(e:IllegalStateException){assertEquals("not-offered",e.message)};assertEquals(1,calls.get())
    }
    @Test fun authenticationFailureIsNotAnOfferLossOrLegacyFallback() = server(code=401) { base, calls ->
        try {OwnOfferPreflight.snapshot(base,"public","synthetic-login",booking,request);fail("401 should refuse")}
        catch(e:IllegalStateException){assertTrue(e.message!!.contains("Session"))};assertEquals(1,calls.get())
    }
    @Test fun staleTapNeverReceivesANewerIdentity() = server { base, calls ->
        try {OwnOfferPreflight.snapshot(base,"public","synthetic-login",booking,request,Instant.now().epochSecond+5);fail("stale should refuse")}
        catch(e:OfferV2.OlderGeneration){assertEquals("Server rejected: offer-closed",e.message)};assertEquals(1,calls.get())
    }
    private fun recovery(status:String, returnedWorker:String=worker, returnedBooking:String=booking, expected:Boolean) {
        serve({ path ->
            val uri=URI(path)
            200 to when(uri.path){
                "/auth/v1/user" -> "{\"id\":\"verified-synthetic-login\"}"
                "/rest/v1/workers" -> {assertTrue(uri.query.contains("user_id=eq.verified-synthetic-login"));"[{\"id\":\"$worker\"}]"}
                "/rest/v1/bookings" -> {assertTrue(uri.query.contains("worker_id=eq.$worker"));"[{\"id\":\"$returnedBooking\",\"worker_id\":\"$returnedWorker\",\"status\":\"$status\"}]"}
                else -> throw AssertionError("Unexpected recovery endpoint")
            }
        }) { base,calls -> assertEquals(expected,OwnOfferPreflight.assigned(base,"public","synthetic-login",booking));assertEquals(3,calls.get()) }
    }
    @Test fun confirmedOwnAssignmentRecoversWithoutAnAcceptanceWrite(){recovery("assigned",expected=true)}
    @Test fun cancelledAssignmentCannotRecover(){recovery("cancelled",expected=false)}
    @Test fun completedAssignmentCannotRecover(){recovery("completed",expected=false)}
    @Test fun otherWorkerCannotRecover(){recovery("assigned",returnedWorker="other",expected=false)}
    @Test fun otherBookingCannotRecover(){recovery("assigned",returnedBooking="other",expected=false)}
    @Test fun failureCategoriesHaveDistinctTranslations(){
        val keys=listOf("processing","retry","expired","taken","cancelled","closed","session","eligibility","busy")
        for(language in listOf("en","hi","te")){val text=keys.map{BookingAcceptText.copy(language,it)};assertEquals(keys.size,text.toSet().size);assertFalse(text.any{it.contains("No more")})}
        assertEquals("retry",OfferAcceptRules.outcome("duplicate key value violates unique constraint"));assertEquals("taken",OfferAcceptRules.messageKey("booking-already-accepted"));assertEquals("session",OfferAcceptRules.messageKey("JWT expired"))
    }
}
