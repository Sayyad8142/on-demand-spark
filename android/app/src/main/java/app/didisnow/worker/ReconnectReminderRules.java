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

  /** Native switch. Stays false until the backend sender is verified and the owner approves. */
  public static final boolean ENABLED = false;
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

  /** Which presenter to use; null = cannot present (notifications off and no overlay). */
  public static String presenter(boolean canOverlay, boolean notificationsEnabled) {
    if (canOverlay) return "overlay";
    return notificationsEnabled ? "notification" : null;
  }

  public static String lang(String l) { return "hi".equals(l) || "te".equals(l) ? l : "en"; }

  /** [title, body, open, later] */
  public static String[] text(String lang) {
    switch (lang(lang)) {
      case "hi": return new String[]{"जुड़े रहें", "आपने पिछले 3 दिनों से Didi Now नहीं खोला है। जुड़े रहने और नई बुकिंग के मौके न चूकने के लिए कृपया ऐप खोलें।", "Didi Now ऐप खोलें", "बाद में याद दिलाएं"};
      case "te": return new String[]{"కనెక్ట్‌గా ఉండండి", "మీరు గత 3 రోజులుగా Didi Now తెరవలేదు. కనెక్ట్‌గా ఉండటానికి మరియు కొత్త బుకింగ్ అవకాశాలను కోల్పోకుండా ఉండటానికి దయచేసి యాప్ తెరవండి.", "Didi Now యాప్ తెరవండి", "తర్వాత గుర్తు చేయండి"};
      default: return new String[]{"Stay Connected", "You haven't opened Didi Now for the last 3 days. Please open the app to stay connected and avoid missing new booking opportunities.", "Open Didi Now App", "Remind me later"};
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
