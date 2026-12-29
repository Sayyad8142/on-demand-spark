import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {BULKPE_PRODUCTION_ENABLED} from '../bulkpeWorker';
describe('synchronized Android UPI launcher',()=>{
 it('registers the installed native App Launcher in all generated integration files',()=>{
  expect(readFileSync('android/capacitor.settings.gradle','utf8')).toContain("include ':capacitor-app-launcher'");
  expect(readFileSync('android/app/capacitor.build.gradle','utf8')).toContain("implementation project(':capacitor-app-launcher')");
  const plugins=JSON.parse(readFileSync('android/app/src/main/assets/capacitor.plugins.json','utf8'));
  expect(plugins).toContainEqual({pkg:'@capacitor/app-launcher',classpath:'com.capacitorjs.plugins.applauncher.AppLauncherPlugin'});
 });
 it('retains narrow scheme visibility without enabling production verification',()=>{
  const manifest=readFileSync('android/app/src/main/AndroidManifest.xml','utf8');
  for(const scheme of ['upi','phonepe','tez','paytmmp','bhim'])expect(manifest).toContain(`android:scheme="${scheme}"`);
  expect(BULKPE_PRODUCTION_ENABLED).toBe(false);
 });
});