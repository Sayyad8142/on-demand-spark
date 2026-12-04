package app.didisnow.worker;

import java.math.BigDecimal;

import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Pure rules for the Admin Panel PAYOUT_SUCCESS data message (payout_id, amount_inr,
 * payout_type instant|daily|daily_batch, optional INR currency). Display only — never touches bookings or payouts.
 * Mirrored by src/lib/payoutSuccessNotification.ts.
 */
public final class PayoutSuccessRules {
  private PayoutSuccessRules() {}
  public static final String TYPE = "PAYOUT_SUCCESS";
  private static final Pattern UUID = Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
  private static final Pattern AMOUNT = Pattern.compile("^\\d{1,9}(\\.\\d{1,2})?$");

  public static final class Payout {
    public final String payoutId; public final String amount; public final boolean daily;
    Payout(String id, String amount, boolean daily) { this.payoutId = id; this.amount = amount; this.daily = daily; }
  }

  public static boolean isType(Map<String, String> data) {
    return data != null && (TYPE.equals(data.get("type")) || TYPE.equals(data.get("event")) || TYPE.equals(data.get("notification_type")));
  }

  /** Null for anything malformed: the message is then dropped silently. */
  public static Payout parse(Map<String, String> data) {
    if (!isType(data)) return null;
    String id = data.get("payout_id"), raw = data.get("amount_inr"), type = data.get("payout_type"), cur = data.get("currency");
    if (id == null || !UUID.matcher(id).matches()) return null;
    if (raw == null || !AMOUNT.matcher(raw.trim()).matches()) return null;
    if (cur != null && !cur.isEmpty() && !"INR".equalsIgnoreCase(cur.trim())) return null;
    boolean daily;
    if ("instant".equals(type)) daily = false; else if ("daily_batch".equals(type) || "daily".equals(type)) daily = true; else return null;
    BigDecimal amount = new BigDecimal(raw.trim());
    if (amount.signum() <= 0) return null;
    return new Payout(id.toLowerCase(Locale.ROOT), formatInr(amount), daily);
  }

  /** Indian grouping, paise only when present: 1010 → "1,010", 1234567.5 → "12,34,567.50". */
  public static String formatInr(BigDecimal amount) {
    boolean whole = amount.stripTrailingZeros().scale() <= 0;
    String plain = amount.setScale(whole ? 0 : 2).toPlainString();
    String[] parts = plain.split("\\.");
    String integer = parts[0];
    StringBuilder grouped = new StringBuilder();
    int end = integer.length(), size = 3;
    while (end > 0) {
      int start = Math.max(0, end - size);
      if (grouped.length() > 0) grouped.insert(0, ',');
      grouped.insert(0, integer.substring(start, end));
      end = start; size = 2;
    }
    return grouped + (parts.length > 1 ? "." + parts[1] : "");
  }

  public static String title(String lang) {
    if ("hi".equals(lang)) return "भुगतान प्राप्त हुआ";
    if ("te".equals(lang)) return "చెల్లింపు అందింది";
    return "Payment received";
  }

  public static String body(Payout p, String lang) {
    String a = "₹" + p.amount;
    if ("hi".equals(lang)) return p.daily ? "आपकी " + a + " की दैनिक कमाई का सफलतापूर्वक भुगतान हो गया है।" : a + " आपके बैंक खाते में सफलतापूर्वक प्राप्त हुए।";
    if ("te".equals(lang)) return p.daily ? "మీ రోజువారీ సంపాదన " + a + " విజయవంతంగా చెల్లించబడింది." : a + " మీ బ్యాంకు ఖాతాలో విజయవంతంగా జమ అయింది.";
    return p.daily ? "Your daily earnings of " + a + " have been paid successfully." : a + " received successfully in your bank account.";
  }
}
