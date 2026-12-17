import app.didisnow.worker.ReconnectReminderRules;
import java.util.Map;
public class ReconnectCheck {
 static int n=0; static void check(boolean v){n++;if(!v)throw new AssertionError("check "+n);}
 public static void main(String[] a){
  long now=1797489000000L;
  String w="11111111-2222-4333-8444-555555555555",r="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  Map<String,String> d=Map.of("type","RECONNECT_REMINDER","worker_id",w,"reminder_id",r,"sent_at","2026-12-17T06:30:00Z","expires_at","2026-12-17T09:30:00Z");
  check(ReconnectReminderRules.valid(d,w,ReconnectReminderRules.expiresAt(d)-1));
  check(!ReconnectReminderRules.valid(d,r,now));check(!ReconnectReminderRules.valid(d,null,now));
  check(!ReconnectReminderRules.valid(d,w,ReconnectReminderRules.expiresAt(d)));
  check(ReconnectReminderRules.presenter(true,false).equals("overlay"));check(ReconnectReminderRules.presenter(false,true).equals("notification"));check(ReconnectReminderRules.presenter(false,false)==null);
  for(String lang:new String[]{"en","hi","te"}){String[] t=ReconnectReminderRules.text(lang);check(t.length==3);check(!t[0].contains("Reconnect_"));check(t[2].contains("Didi Now"));}
  check(ReconnectReminderRules.verdict(200,"{\"success\":true,\"suppress\":false}")==ReconnectReminderRules.Verdict.ALLOW);
  check(ReconnectReminderRules.verdict(200,"{\"success\":true}")==ReconnectReminderRules.Verdict.UNVERIFIED);
  check(ReconnectReminderRules.verdict(503,"{\"success\":true,\"suppress\":false}")==ReconnectReminderRules.Verdict.UNVERIFIED);
  check(ReconnectReminderRules.outdatedByOpen(now,now));
  check(!ReconnectReminderRules.mayPresent(true,false,false));check(!ReconnectReminderRules.mayPresent(false,true,false));check(!ReconnectReminderRules.mayPresent(false,false,true));
  long held=app.didisnow.worker.NativeAccountLifetime.capture();check(app.didisnow.worker.NativeAccountLifetime.current(held));app.didisnow.worker.NativeAccountLifetime.invalidate();check(!app.didisnow.worker.NativeAccountLifetime.current(held));
  System.out.println("Pure JVM reminder rules: "+n+" checks passed; not Android device testing");
 }
}
