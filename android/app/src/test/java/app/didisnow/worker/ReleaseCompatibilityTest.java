package app.didisnow.worker;

import android.app.Activity;
import android.app.Application;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Handler;
import android.view.LayoutInflater;
import android.view.View;
import com.google.android.gms.auth.api.phone.SmsRetriever;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {24, 33}, application = Application.class)
public class ReleaseCompatibilityTest {
    @Test public void existingAlertLayoutHasItsCardViewDependency() {
        Context context = RuntimeEnvironment.getApplication();
        context.setTheme(R.style.AppTheme);
        View alert = LayoutInflater.from(context).inflate(R.layout.activity_booking_alert, null);
        assertNotNull(alert.findViewById(R.id.alertTitle));
        assertTrue(((android.view.ViewGroup) alert).getChildAt(0) instanceof androidx.cardview.widget.CardView);
    }

    @Test public void installedVersionDoesNotRequireAndroidNine() {
        Activity activity = Robolectric.buildActivity(Activity.class).get();
        PackageInfo info = new PackageInfo();
        info.packageName = activity.getPackageName(); info.versionCode = 321;
        shadowOf(activity.getPackageManager()).installPackage(info);
        assertEquals(321L, InAppUpdateManager.installedVersionCode(activity));
    }

    @Test @Config(sdk = 24) public void practiceChannelDoesNotReadAndroidEightApi() {
        Context context = RuntimeEnvironment.getApplication();
        shadowOf((NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE)).setNotificationsEnabled(true);
        com.getcapacitor.JSObject state = PracticeSession.INSTANCE.notificationState(context);
        assertTrue(state.optBoolean("enabled"));
        assertEquals(-1, state.optInt("channelImportance"));
    }

    @Test public void smsReceiverRequiresGooglePlaySignaturePermissionOnBothSdkPaths() {
        class CapturingContext extends ContextWrapper {
            String permission; int flags;
            CapturingContext() { super(RuntimeEnvironment.getApplication()); }
            @Override public Intent registerReceiver(BroadcastReceiver receiver, IntentFilter filter, String permission, Handler scheduler) {
                this.permission = permission; return null;
            }
            @Override public Intent registerReceiver(BroadcastReceiver receiver, IntentFilter filter, String permission, Handler scheduler, int flags) {
                this.permission = permission; this.flags = flags; return null;
            }
        }
        CapturingContext context = new CapturingContext();
        BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) { }
        };
        SmsRetrieverPlugin.registerSmsReceiver(context, receiver, new IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION));
        assertEquals(SmsRetriever.SEND_PERMISSION, context.permission);
        if (Build.VERSION.SDK_INT >= 26) assertEquals(Context.RECEIVER_EXPORTED, context.flags);
    }
}