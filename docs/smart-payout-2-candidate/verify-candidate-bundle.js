import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
const root=process.cwd(), dist=join(root,'dist'), native=join(root,'android/app/src/main/assets/public');
const fail=message=>{throw new Error(`[candidate safety] ${message}`);};
const build=readFileSync(join(root,'android/app/build.gradle'),'utf8');
if(!build.includes('applicationId "app.didisnow.worker.smartpayoutcandidate"')) fail('Not the separately installed candidate package.');
const main=readFileSync(join(root,'android/app/src/main/java/app/didisnow/worker/MainActivity.kt'),'utf8');
if(!main.includes('BuildConfig.APPLICATION_ID == "app.didisnow.worker"')) fail('Production native heartbeat must be isolated.');
const manifest=readFileSync(join(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
if(!manifest.includes('FirebaseInitProvider') || !manifest.includes('tools:node="remove"') || manifest.includes('android:scheme="didinow"')) fail('Production Firebase/deep links must be disabled.');
for (const tag of manifest.match(/<(?:service|receiver)\b[^>]*>/g) ?? []) if (!tag.includes('android:enabled="false"')) fail('Candidate delivery services/receivers must be disabled.');
if(existsSync(join(root,'android/app/google-services.json'))) fail('Production Firebase configuration remains.');
const html=readFileSync(join(dist,'index.html'),'utf8');
const entry=html.match(/<script[^>]+src="\.\/(assets\/[^" ]+\.js)"/)[1];
const entryText=readFileSync(join(dist,entry),'utf8');
if(!entryText.includes('SmartPayoutCandidate') || entryText.includes('Bootstrap starting')) fail('Entry is not isolated from production bootstrap.');
function files(p){return readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(p,e.name)):[join(p,e.name)]);}
const all=files(dist).filter(f=>f.endsWith('.js')).map(f=>readFileSync(f,'utf8')).join('\n');
for(const marker of ['smart-payout-proposal-v1','No real payments','Sample data','booking-segments','upi_collection_authorized','simulated_network_failure']) if(!all.includes(marker)) fail(`Missing candidate marker: ${marker}`);
for(const f of files(dist)){const dest=join(native,relative(dist,f));if(!existsSync(dest)||!readFileSync(f).equals(readFileSync(dest))) fail(`Unsynced file: ${relative(dist,f)}`);}
for(const f of files(native)){const r=relative(native,f);if(!['cordova.js','cordova_plugins.js'].includes(r)&&!existsSync(join(dist,r))) fail(`Stale native asset: ${r}`);}
console.log('[candidate safety] Separate package, isolated bootstrap/Firebase/deep links, required mock controls and byte-identical Android assets verified.');
