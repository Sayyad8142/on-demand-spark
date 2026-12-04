package app.didisnow.worker;

import java.util.Map;

/** Pure display/dedupe rules for Admin's BANK_REGISTERED data notification. */
public final class BankRegisteredRules {
  private BankRegisteredRules() {}
  public static final String TYPE = "BANK_REGISTERED";
  public static final long DEDUPE_WINDOW_MS = 10 * 60 * 1000L;

  public static boolean isType(Map<String, String> data) {
    return data != null && (TYPE.equals(data.get("type")) || TYPE.equals(data.get("event")) || TYPE.equals(data.get("notification_type")));
  }

  private static String value(Map<String, String> data, String key) {
    String value = data.get(key);
    return value == null ? "" : value.trim();
  }

  /** No worker identity, no display: malformed messages are consumed and dropped. */
  public static String dedupeKey(Map<String, String> data) {
    if (!isType(data)) return null;
    String worker = value(data, "worker_id");
    if (worker.isEmpty()) return null;
    String event = value(data, "notification_id");
    if (event.isEmpty()) event = value(data, "event_id");
    if (event.isEmpty()) event = value(data, "registered_at");
    return worker + "|" + event + "|" + value(data, "masked_bank_account");
  }

  /** FCM retries collapse briefly; a later genuine re-registration can still notify. */
  public static boolean shouldShow(long previousShownAt, long now) {
    return previousShownAt <= 0 || now < previousShownAt || now - previousShownAt >= DEDUPE_WINDOW_MS;
  }

  public static String title(String lang) {
    if ("hi".equals(lang)) return "बैंक खाता पंजीकृत हुआ";
    if ("te".equals(lang)) return "బ్యాంకు ఖాతా నమోదైంది";
    return "Bank account registered";
  }

  public static String body(String lang) {
    if ("hi".equals(lang)) return "आपका बैंक खाता Cashfree के साथ पंजीकृत है। आपकी रुकी हुई कमाई का भुगतान अब भुगतान समय के अनुसार संसाधित किया जाएगा।";
    if ("te".equals(lang)) return "మీ బ్యాంకు ఖాతా Cashfreeతో నమోదైంది. మీ నిలిపి ఉంచిన సంపాదన ఇప్పుడు చెల్లింపు షెడ్యూల్ ప్రకారం ప్రాసెస్ చేయబడుతుంది.";
    return "Your bank account is registered with Cashfree. Your held earnings will now be processed according to the payout schedule.";
  }
}
