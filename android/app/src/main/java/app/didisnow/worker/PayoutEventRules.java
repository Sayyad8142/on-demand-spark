package app.didisnow.worker;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.text.SimpleDateFormat;
import java.text.ParsePosition;
import java.util.Calendar;
import java.util.Date;
import java.util.TimeZone;

/**
 * Pure rules for Admin payout notification events (revision 4). Display only.
 * Mirrored by src/lib/payoutEvents.ts — keep both in step.
 */
public final class PayoutEventRules {
  private PayoutEventRules() {}
  static final Set<String> SUCCESS = new HashSet<>(Arrays.asList("PAYOUT_SUCCESS", "DAILY_SUCCESS", "PAYOUT_RECOVERED"));
  static final Set<String> LIFECYCLE = new HashSet<>(Arrays.asList("PAYOUT_INITIATED", "PAYOUT_PROCESSING", "PAYOUT_RETRY_SCHEDULED",
      "PAYOUT_FAILED", "DAILY_SCHEDULED", "BANK_REGISTRATION_REQUIRED", "BANK_REGISTERED", "PAYOUT_ON_HOLD", "INSTANT_ONE_LEFT", "INSTANT_COMPLETED"));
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
    if (t != null && v(d,"payout_id").isEmpty() && Arrays.asList("DAILY_SCHEDULED","BANK_REGISTERED","BANK_REGISTRATION_REQUIRED").contains(t)) {
      String w=v(d,"worker_id").toLowerCase(Locale.ROOT);
      if (!UUID.matcher(w).matches()) return null;
      String cycle=v(d,"batch_date_ist");
      if (cycle.isEmpty()) cycle=v(d,"event_at");
      if (cycle.isEmpty()) cycle=v(d,"masked_bank_account");
      return t+"|"+w+"|"+(cycle.isEmpty()?"legacy":cycle);
    }
    if (t == null || id == null) return null;
    if (isSuccess(t)) return successKey(id);
    return t + "|" + id + "|" + attempt(d);
  }
  /** Payout-state events after a success alert are stale; quota updates still show. */
  public static boolean blockedAfterSuccess(String t) { return t != null && !"INSTANT_ONE_LEFT".equals(t) && !"INSTANT_COMPLETED".equals(t); }
  public static String successKey(String payoutId) { return "success|" + payoutId; }

  public static boolean forWorker(Map<String,String> d, String worker) {
    String w=v(d,"worker_id");
    return worker!=null && UUID.matcher(w).matches() && w.equalsIgnoreCase(worker);
  }
  public static int attempt(Map<String,String> d) {
    String a=v(d,"attempt_no"); return ATTEMPT.matcher(a).matches()?Integer.parseInt(a):0;
  }
  // java.time needs API 26; this project also supports API 24/25 without core desugaring.
  private static long date(String s) {
    java.util.regex.Matcher fraction=Pattern.compile("\\.(\\d{1,9})(?=Z|[+-])").matcher(s);
    if(fraction.find()) { String digits=fraction.group(1)+"000"; s=s.substring(0,fraction.start())+"."+digits.substring(0,3)+s.substring(fraction.end()); }
    for(String pattern:new String[]{"yyyy-MM-dd'T'HH:mm:ss.SSSXXX","yyyy-MM-dd'T'HH:mm:ssXXX"}) {
      SimpleDateFormat parser=new SimpleDateFormat(pattern,Locale.ROOT); parser.setLenient(false); parser.setTimeZone(TimeZone.getTimeZone("UTC"));
      ParsePosition pos=new ParsePosition(0); Date value=parser.parse(s,pos);
      if(value!=null && pos.getIndex()==s.length()) return value.getTime();
    }
    return -1;
  }
  public static long eventAt(Map<String,String> d) { return Math.max(0,date(v(d,"event_at"))); }
  public static boolean current(Map<String,String> d,long now) {
    String t=type(d); if(t==null) return false;
    String status=v(d,"payout_status").toLowerCase(Locale.ROOT);
    if(isSuccess(t) && !status.isEmpty() && !"paid".equals(status)) return false;
    if(!isSuccess(t) && blockedAfterSuccess(t) && "paid".equals(status)) return false;
    String expiry=v(d,"expires_at"); if(!expiry.isEmpty() && date(expiry)<=now) return false;
    String event=v(d,"event_at"); if(event.isEmpty()) return true;
    long at=date(event); if(at<0 || at>now+300000) return false;
    long end=at+(Arrays.asList("PAYOUT_INITIATED","PAYOUT_PROCESSING","PAYOUT_FAILED","PAYOUT_RETRY_SCHEDULED").contains(t)?300000:86400000);
    if("PAYOUT_RETRY_SCHEDULED".equals(t) && !v(d,"next_retry_at").isEmpty()) {
      long retry=date(v(d,"next_retry_at")); if(retry<0) return false; end=Math.min(end,retry);
    }
    if("DAILY_SCHEDULED".equals(t)) {
      String day=v(d,"batch_date_ist");
      if(!day.isEmpty()) {
        if(!day.matches("^\\d{4}-\\d{2}-\\d{2}$")) return false;
        end=date(day+"T20:00:00+05:30"); if(end<0) return false;
      } else {
        Calendar batch=Calendar.getInstance(TimeZone.getTimeZone("GMT+05:30")); batch.setTimeInMillis(at);
        batch.set(Calendar.HOUR_OF_DAY,20); batch.set(Calendar.MINUTE,0); batch.set(Calendar.SECOND,0); batch.set(Calendar.MILLISECOND,0);
        end=batch.getTimeInMillis(); if(end<=at) end+=86400000;
      }
    }
    return end>now;
  }
  public static int rank(Map<String,String> d) {
    String t=type(d); if("PAYOUT_INITIATED".equals(t)) return 1;
    if("PAYOUT_PROCESSING".equals(t)) return 2;
    if("PAYOUT_FAILED".equals(t)) return 3;
    return Arrays.asList("PAYOUT_RETRY_SCHEDULED","BANK_REGISTRATION_REQUIRED","PAYOUT_ON_HOLD").contains(t)?4:0;
  }
  public static boolean newer(Map<String,String> d,int priorAttempt,long priorAt,int priorRank) {
    if(isSuccess(type(d))) return true;
    if(attempt(d)!=priorAttempt) return attempt(d)>priorAttempt;
    return eventAt(d)>=priorAt && rank(d)>=priorRank;
  }

  /** Backend text in the worker's language, else the backend default; null when neither. */
  public static String[] text(Map<String, String> d, String lang) {
    String l = "hi".equals(lang) || "te".equals(lang) ? lang : "en";
    String title = v(d, "title_" + l); if (title.isEmpty()) title = v(d, "title");
    String body = v(d, "body_" + l); if (body.isEmpty()) body = v(d, "body");
    return title.isEmpty() || body.isEmpty() ? null : new String[]{title, body};
  }
}
