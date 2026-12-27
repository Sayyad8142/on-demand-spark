#!/usr/bin/env bash
# Isolated JVM checks of the real native launch reset with in-memory Android fixtures.
# No SDK, credentials, network calls, signing, packaging or production access.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT/android/app" "$OUT/android/content" "$OUT/app/didisnow/worker"
cat > "$OUT/android/content/SharedPreferences.java" <<'JAVA'
package android.content;
public interface SharedPreferences {
  boolean getBoolean(String key, boolean fallback);
  Editor edit();
  interface Editor { Editor clear(); Editor remove(String key); Editor putBoolean(String key, boolean value); boolean commit(); }
}
JAVA
cat > "$OUT/android/content/Context.java" <<'JAVA'
package android.content;
public abstract class Context {
  public static final int MODE_PRIVATE=0;
  public static final String NOTIFICATION_SERVICE="notification";
  public abstract SharedPreferences getSharedPreferences(String name, int mode);
  public abstract Object getSystemService(String name);
}
JAVA
cat > "$OUT/android/app/Application.java" <<'JAVA'
package android.app;
public class Application extends android.content.Context {
  public void onCreate() {}
  public android.content.SharedPreferences getSharedPreferences(String n,int m){throw new UnsupportedOperationException();}
  public Object getSystemService(String n){throw new UnsupportedOperationException();}
}
JAVA
cat > "$OUT/android/app/NotificationManager.java" <<'JAVA'
package android.app;
public class NotificationManager { public int cancellations=0; public void cancelAll() { cancellations++; } }
JAVA
cat > "$OUT/app/didisnow/worker/LaunchChecks.java" <<'JAVA'
package app.didisnow.worker;
import java.util.*;
import android.content.*;
public final class LaunchChecks {
  static class Store implements SharedPreferences {
    Map<String,Object> data=new HashMap<>(); boolean fail=false;
    public boolean getBoolean(String k,boolean d){ return (Boolean)data.getOrDefault(k,d); }
    public Editor edit(){ return new Editor(){
      Map<String,Object> next=new HashMap<>(data);
      public Editor clear(){next.clear();return this;}
      public Editor remove(String k){next.remove(k);return this;}
      public Editor putBoolean(String k,boolean v){next.put(k,v);return this;}
      public boolean commit(){if(fail)return false;data=next;return true;}
    }; }
  }
  static class Phone extends Context {
    Map<String,Store> stores=new HashMap<>(); android.app.NotificationManager notifications=new android.app.NotificationManager();
    public Store getSharedPreferences(String n,int m){return stores.computeIfAbsent(n,k->new Store());}
    public Object getSystemService(String n){return notifications;}
    Map<String,Object> data(String n){return getSharedPreferences(n,0).data;}
  }
  static void check(boolean value,String name){if(!value)throw new AssertionError(name);}
  public static void main(String[] args){
    Phone p=new Phone();
    for(String n:new String[]{"worker_prefs","booking_offer_queue","worker_ack_queue","pending_auth_calls","start_otp_alarm_v2","NOTIFICATION_STORE","didi_live_update_prefs"})p.data(n).put("old","value");
    p.data("CapacitorStorage").put("didi-worker-session","old");
    p.data("CapacitorStorage").put("didi_session","old");
    p.data("CapacitorStorage").put("worker_language","te");
    p.data("com.google.firebase.messaging").put("token","current");
    p.data("CapWebViewSettings").put("serverBasePath","old-web");
    long oldEpoch=NativeAccountLifetime.capture();
    FreshWorkerApplication.prepare(p);
    for(String n:new String[]{"worker_prefs","booking_offer_queue","worker_ack_queue","pending_auth_calls","start_otp_alarm_v2","NOTIFICATION_STORE","didi_live_update_prefs"})check(p.data(n).isEmpty(),n);
    check(!p.data("CapacitorStorage").containsKey("didi-worker-session"),"old session removed");
    check(!p.data("CapacitorStorage").containsKey("didi_session"),"old background session removed");
    check("te".equals(p.data("CapacitorStorage").get("worker_language")),"language preserved");
    check("current".equals(p.data("com.google.firebase.messaging").get("token")),"Firebase current token preserved");
    check(!p.data("CapWebViewSettings").containsKey("serverBasePath"),"packaged app selected");
    check(!NativeAccountLifetime.current(oldEpoch),"old account scope invalidated");
    check(p.notifications.cancellations==1,"old visible notifications removed");
    System.out.println("PASS first launch removes old identity, queues and web override; preserves language/Firebase");
    p.data("worker_prefs").put("supabase_jwt","new");p.data("booking_offer_queue").put("offer","new");
    FreshWorkerApplication.prepare(p);
    check("new".equals(p.data("worker_prefs").get("supabase_jwt")),"new login kept");
    check("new".equals(p.data("booking_offer_queue").get("offer")),"new offer kept");
    check(p.notifications.cancellations==1,"new notifications kept");
    System.out.println("PASS later launches preserve current authentication, offers and notifications");
    Phone broken=new Phone();broken.getSharedPreferences("worker_prefs",0).fail=true;
    try{FreshWorkerApplication.prepare(broken);throw new AssertionError("must fail closed");}catch(IllegalStateException expected){}
    check(!broken.getSharedPreferences("fresh_worker_launch_v1",0).getBoolean("ready",false),"partial cleanup not marked ready");
    broken.getSharedPreferences("worker_prefs",0).fail=false;FreshWorkerApplication.prepare(broken);
    check(broken.getSharedPreferences("fresh_worker_launch_v1",0).getBoolean("ready",false),"retry succeeds");
    System.out.println("PASS failed cleanup is non-authorizing and retried");
  }
}
JAVA
javac -d "$OUT/classes" "$OUT/android/content/SharedPreferences.java" "$OUT/android/content/Context.java" \
  "$OUT/android/app/Application.java" "$OUT/android/app/NotificationManager.java" \
  android/app/src/main/java/app/didisnow/worker/NativeAccountLifetime.java \
  android/app/src/main/java/app/didisnow/worker/FreshWorkerApplication.java "$OUT/app/didisnow/worker/LaunchChecks.java"
java -cp "$OUT/classes" app.didisnow.worker.LaunchChecks
python3 - <<'PY'
import xml.etree.ElementTree as ET
app=ET.parse('android/app/src/main/AndroidManifest.xml').getroot().find('application')
ns='{http://schemas.android.com/apk/res/android}'
assert app.get(ns+'name')=='.FreshWorkerApplication'
assert app.get(ns+'allowBackup')=='false'
print('PASS launch reset registered and old backup restoration disabled')
PY