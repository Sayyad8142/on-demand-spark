// @vitest-environment node
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
const root=resolve(__dirname,'../../..');
it('removes only step-specific native permissions and preserves booking/OTP/boot services',()=>{
  const manifest=readFileSync(resolve(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
  for(const name of ['ACTIVITY_RECOGNITION','FOREGROUND_SERVICE_HEALTH']) expect(manifest).not.toContain(`android.permission.${name}`);
  for(const name of ['POST_NOTIFICATIONS','SYSTEM_ALERT_WINDOW','WAKE_LOCK','RECEIVE_BOOT_COMPLETED','FOREGROUND_SERVICE','FOREGROUND_SERVICE_MEDIA_PLAYBACK','SCHEDULE_EXACT_ALARM']) expect(manifest).toContain(`android.permission.${name}`);
  for(const name of ['StartOtpAlarmService','MyFirebaseService','BookingOverlayService','BootReceiver']) expect(manifest).toContain(`.${name}`);
  for(const name of ['StepCounterPlugin','MovementTrackingService']) expect(existsSync(resolve(root,`android/app/src/main/java/app/didisnow/worker/${name}.kt`))).toBe(false);
});
