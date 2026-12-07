package app.didisnow.worker;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure rules for Admin payout notification events (revision 4). Display only.
 * Mirrored by src/lib/payoutEvents.ts — keep both in step.
 */
public final class PayoutEventRules {
  private PayoutEventRules() {}
  static final Set<String> SUCCESS = new HashSet<>(Arrays.asList("PAYOUT_SUCCESS", "DAILY_SUCCESS", "PAYOUT_RECOVERED"));
  static final Set<String> LIFECYCLE = new HashSet<>(Arrays.asList("PAYOUT_INITIATED", "PAYOUT_PROCESSING", "PAYOUT_RETRY_SCHEDULED",
      "PAYOUT_FAILED", "DAILY_SCHEDULED", "BANK_REGISTRATION_REQUIRED", "PAYOUT_ON_HOLD", "INSTANT_ONE_LEFT", "INSTANT_COMPLETED"));
  private static final Pattern UUID = Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
  private static final Pattern ATTEMPT = Pattern.compile("^\\d{1,4}$");

  private static String v(Map<String, String> d, String k) { String x = d == null ? null : d.get(k); return x == null ? "" : x.trim(); }

  public static String type(Map<String, String> d) {
    for (String k : new String[]{"type", "notification_type", "event"}) {
      String t = v(d, k);
      if (SUCCESS.contains(t) || LIFECYCLE.contains(t)) return t;
    }
    return null;
  }
  public static boolean isSuccess(String t) { return t != null && SUCCESS.contains(t); }
  public static String payoutId(Map<String, String> d) { String id = v(d, "payout_id"); return UUID.matcher(id).matches() ? id.toLowerCase(Locale.ROOT) : null; }

  public static String dedupeKey(Map<String, String> d) {
    String t = type(d), id = payoutId(d);
    if (t == null || id == null) return null;
    if (isSuccess(t)) return successKey(id);
    String a = v(d, "attempt_no");
    return t + "|" + id + "|" + (ATTEMPT.matcher(a).matches() ? a : "0");
  }
  /** Payout-state events after a success alert are stale; quota updates still show. */
  public static boolean blockedAfterSuccess(String t) { return t != null && !"INSTANT_ONE_LEFT".equals(t) && !"INSTANT_COMPLETED".equals(t); }
  public static String successKey(String payoutId) { return "success|" + payoutId; }

  /** Backend text in the worker's language, else the backend default; null when neither. */
  public static String[] text(Map<String, String> d, String lang) {
    String l = "hi".equals(lang) || "te".equals(lang) ? lang : "en";
    String title = v(d, "title_" + l); if (title.isEmpty()) title = v(d, "title");
    String body = v(d, "body_" + l); if (body.isEmpty()) body = v(d, "body");
    return title.isEmpty() || body.isEmpty() ? null : new String[]{title, body};
  }
}
