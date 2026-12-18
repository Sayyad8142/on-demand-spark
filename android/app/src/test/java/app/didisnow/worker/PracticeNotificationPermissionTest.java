package app.didisnow.worker;

import android.Manifest;
import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.robolectric.Shadows.shadowOf;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28, manifest = Config.NONE)
public class PracticeNotificationPermissionTest {
    private Context ctx;
    private NotificationManager manager;
    @Before public void reset() {
        ctx = RuntimeEnvironment.getApplication();
        manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        shadowOf(manager).setNotificationsEnabled(true);
    }
    @Test public void allowedAppCreatesHighSoundChannelAndIsReady() {
        JSObject state = PracticeSession.INSTANCE.notificationState(ctx);
        assertTrue(state.optBoolean("enabled"));
        NotificationChannel channel = manager.getNotificationChannel(PracticeSession.CHANNEL_ID);
        assertEquals(NotificationManager.IMPORTANCE_HIGH, channel.getImportance());
        assertTrue(channel.shouldVibrate()); assertNotNull(channel.getSound());
    }
    @Test public void blockedChannelDoesNotPretendRuntimePermissionIsDenied() {
        manager.createNotificationChannel(new NotificationChannel(PracticeSession.CHANNEL_ID, "Practice", NotificationManager.IMPORTANCE_NONE));
        JSObject state = PracticeSession.INSTANCE.notificationState(ctx);
        assertTrue(state.optBoolean("postNotificationsGranted"));
        assertTrue(state.optBoolean("appEnabled"));
        assertFalse(state.optBoolean("enabled"));
        assertEquals("channel_blocked", state.optString("reason"));
        assertEquals(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS, PracticeSession.INSTANCE.notificationSettingsIntent(ctx).getAction());
        shadowOf(manager).setNotificationsEnabled(false);
        assertEquals(Settings.ACTION_APP_NOTIFICATION_SETTINGS, PracticeSession.INSTANCE.notificationSettingsIntent(ctx).getAction());
    }
    @Test public void recheckUsesCurrentAppSettingNotCachedDenial() {
        shadowOf(manager).setNotificationsEnabled(false);
        assertEquals("app_notifications_disabled", PracticeSession.INSTANCE.notificationState(ctx).optString("reason"));
        shadowOf(manager).setNotificationsEnabled(true);
        assertTrue(PracticeSession.INSTANCE.notificationState(ctx).optBoolean("enabled"));
    }
    @Test @Config(sdk = 33) public void android13RequiresPostNotificationsAndRereadsGrant() {
        shadowOf((Application) ctx).denyPermissions(Manifest.permission.POST_NOTIFICATIONS);
        assertEquals("post_notifications_denied", PracticeSession.INSTANCE.notificationState(ctx).optString("reason"));
        shadowOf((Application) ctx).grantPermissions(Manifest.permission.POST_NOTIFICATIONS);
        assertTrue(PracticeSession.INSTANCE.notificationState(ctx).optBoolean("enabled"));
    }
}
