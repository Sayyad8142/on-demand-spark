package app.didisnow.worker;

import java.text.ParsePosition;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.regex.Pattern;

/**
 * Pure rules for the inactivity ("Stay Connected") reminder. Mirrors src/lib/reconnectReminder.ts.
 * Never touches OfferQueue, booking ACKs, dispatch, availability or OTP.
 */
public final class ReconnectReminderRules {
  private ReconnectReminderRules() {}

  /**
   * Native capability for release 10.0.08+. Not an activation switch: reminders exist only when the
   * Admin backend (enabled + rollout_at + min_app_version) sends one, and every display also needs
   * the server's display verdict, so installing this build alone never shows a reminder.
   */
  public static final boolean ENABLED = true;
  public static final String TYPE = "RECONNECT_REMINDER";
  public static final long MAX_AGE_MS = 6L * 60 * 60 * 1000;
  public static final long SKEW_MS = 5L * 60 * 1000;
  private static final Pattern UUID = Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

  public static boolean isType(Map<String, String> d) { return d != null && TYPE.equals(d.get("type")); }

  private static String v(Map<String, String> d, String k) { String s = d.get(k); return s == null ? "" : s.trim(); }

  public static String reminderId(Map<String, String> d) { String r = v(d, "reminder_id"); return UUID.matcher(r).matches() ? r.toLowerCase(Locale.ROOT) : null; }

  /** Own account, well-formed, not delayed past expiry (max 6h), not from the far future. */
  public static boolean valid(Map<String, String> d, String ownWorker, long now) {
    if (!isType(d) || reminderId(d) == null || ownWorker == null) return false;
    String w = v(d, "worker_id");
    if (!UUID.matcher(w).matches() || !w.equalsIgnoreCase(ownWorker)) return false;
    long sent = date(v(d, "sent_at")), exp = date(v(d, "expires_at"));
    if (sent < 0 || exp <= sent) return false;
    if (sent - now > SKEW_MS) return false;
    return now < Math.min(exp, sent + MAX_AGE_MS);
  }

  public static long expiresAt(Map<String, String> d) {
    long sent = date(v(d, "sent_at")), exp = date(v(d, "expires_at"));
    return Math.min(exp, sent + MAX_AGE_MS);
  }

  /** Booking offers, an accept in flight, active work and OTP alarms always win. */
  public static boolean mayPresent(boolean liveOffer, boolean locallyBusy, boolean otpAlarmActive) {
    return !liveOffer && !locallyBusy && !otpAlarmActive;
  }

  /** Why a reminder is or is not shown. Only DISPLAY_* lead to a presentation. */
  public enum Outcome {
    DISPLAY, SKIP_BOOKING_OFFER, SKIP_ACTIVE_JOB, SKIP_START_OTP, SKIP_CLOSING_OTP,
    SUPPRESS_RECENT_OPEN, SUPPRESS_SERVER, SUPPRESS_UNVERIFIED, SUPPRESS_ACCOUNT_CHANGED,
    SUPPRESS_BOOKING_STARTED, EXPIRED, NOTIFICATIONS_DISABLED
  }

  /** Server verdict from report_reconnect_reminder_event(device_received). */
  public enum Verdict { ALLOW, SUPPRESS, UNVERIFIED }

  /** Fail closed: only a 2xx JSON body with success=true and suppress=false allows display. */
  public static Verdict verdict(int httpCode, String body) {
    if (httpCode < 200 || httpCode > 299 || body == null) return Verdict.UNVERIFIED;
    Boolean success = flag(body, "success"), suppress = flag(body, "suppress");
    if (success == null || suppress == null || !success) return Verdict.UNVERIFIED;
    return suppress ? Verdict.SUPPRESS : Verdict.ALLOW;
  }

  // Pure JVM (no org.json) so the rule is unit-testable; duplicate keys are treated as malformed.
  private static Boolean flag(String body, String key) {
    String b = body.trim();
    if (!b.startsWith("{") || !b.endsWith("}")) return null;
    java.util.regex.Matcher m = Pattern.compile("\"" + key + "\"\\s*:\\s*(true|false)\\b").matcher(b);
    if (!m.find()) return null;
    Boolean v = Boolean.valueOf(m.group(1));
    return m.find() ? null : v;
  }

  /** A reminder sent at or before the latest genuine foreground open is outdated. */
  public static boolean outdatedByOpen(long sentAt, long lastVerifiedOpenMs) {
    return lastVerifiedOpenMs > 0 && lastVerifiedOpenMs >= sentAt;
  }

  /**
   * Final decision, evaluated on the main thread immediately before presenting. Priority order:
   * expiry, account, booking/OTP (newest wins), recent open, server verdict, permissions.
   */
  public static Outcome decide(long now, long expiresAt, long sentAt, boolean sameAccount, long bookingYieldAt, long handlingStartedAt,
                               boolean liveOffer, boolean locallyBusy, boolean activeJob, boolean startOtp, boolean closingOtp,
                               long lastVerifiedOpenMs, Verdict verdict, boolean canOverlay, boolean notificationsEnabled) {
    if (now >= expiresAt) return Outcome.EXPIRED;
    if (!sameAccount) return Outcome.SUPPRESS_ACCOUNT_CHANGED;
    if (bookingYieldAt >= handlingStartedAt) return Outcome.SUPPRESS_BOOKING_STARTED;
    if (liveOffer || locallyBusy) return Outcome.SKIP_BOOKING_OFFER;
    if (activeJob) return Outcome.SKIP_ACTIVE_JOB;
    if (startOtp) return Outcome.SKIP_START_OTP;
    if (closingOtp) return Outcome.SKIP_CLOSING_OTP;
    if (outdatedByOpen(sentAt, lastVerifiedOpenMs)) return Outcome.SUPPRESS_RECENT_OPEN;
    if (verdict == Verdict.SUPPRESS) return Outcome.SUPPRESS_SERVER;
    if (verdict != Verdict.ALLOW) return Outcome.SUPPRESS_UNVERIFIED;
    if (presenter(canOverlay, notificationsEnabled) == null) return Outcome.NOTIFICATIONS_DISABLED;
    return Outcome.DISPLAY;
  }

  /**
   * Lifecycle event for a non-display outcome, using only events the Admin contract (b994be74)
   * accepts. Skips/suppressions have no supported event yet and stay in the local log only.
   */
  public static String reportFor(Outcome o) {
    if (o == Outcome.EXPIRED) return "expired";
    if (o == Outcome.NOTIFICATIONS_DISABLED) return "failed";
    return null;
  }

  public static final java.util.Set<String> SUPPORTED_EVENTS = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.Arrays.asList(
      "device_received", "overlay_displayed", "notification_displayed", "button_clicked", "expired", "failed")));

  /** Which presenter to use; null = cannot present (notifications off and no overlay). */
  public static String presenter(boolean canOverlay, boolean notificationsEnabled) {
    if (canOverlay) return "overlay";
    return notificationsEnabled ? "notification" : null;
  }

  public static String lang(String l) { return "hi".equals(l) || "te".equals(l) ? l : "en"; }

  /** [title, body, open] */
  public static String[] text(String lang) {
    switch (lang(lang)) {
      case "hi": return new String[]{"जुड़े रहें", "आपने पिछले 3 दिनों से Didi Now नहीं खोला है। जुड़े रहने और नई बुकिंग के मौके न चूकने के लिए कृपया ऐप खोलें।", "Didi Now ऐप खोलें"};
      case "te": return new String[]{"కనెక్ట్‌గా ఉండండి", "మీరు గత 3 రోజులుగా Didi Now తెరవలేదు. కనెక్ట్‌గా ఉండటానికి మరియు కొత్త బుకింగ్ అవకాశాలను కోల్పోకుండా ఉండటానికి దయచేసి యాప్ తెరవండి.", "Didi Now యాప్ తెరవండి"};
      default: return new String[]{"Stay Connected", "You haven't opened Didi Now for the last 3 days. Please open the app to stay connected and avoid missing new booking opportunities.", "Open Didi Now App"};
    }
  }

  // java.time needs API 26; keep API 24/25 support.
  static long date(String s) {
    if (s == null || s.isEmpty()) return -1;
    java.util.regex.Matcher fraction = Pattern.compile("\\.(\\d{1,9})(?=Z|[+-])").matcher(s);
    if (fraction.find()) { String digits = fraction.group(1) + "000"; s = s.substring(0, fraction.start()) + "." + digits.substring(0, 3) + s.substring(fraction.end()); }
    for (String pattern : new String[]{"yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX"}) {
      SimpleDateFormat p = new SimpleDateFormat(pattern, Locale.ROOT); p.setLenient(false); p.setTimeZone(TimeZone.getTimeZone("UTC"));
      ParsePosition pos = new ParsePosition(0); Date value = p.parse(s, pos);
      if (value != null && pos.getIndex() == s.length()) return value.getTime();
    }
    return -1;
  }
}
