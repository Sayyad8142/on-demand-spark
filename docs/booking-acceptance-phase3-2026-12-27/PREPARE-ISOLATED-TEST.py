#!/usr/bin/env python3
"""Stage only. No API requests, SMS, deployment, installs, publishing or key creation."""
import json, os, re, shutil, subprocess, tempfile
from pathlib import Path
from urllib.parse import urlparse

def prepare():
    required = ['DIDI_STAGING_URL','DIDI_STAGING_ANON_KEY','DIDI_STAGING_GOOGLE_SERVICES','DIDI_STAGING_SAFETY_EVIDENCE']
    if any(not os.environ.get(k) for k in required):
        raise SystemExit('STOP: approved staging connection, Firebase configuration and safety evidence are required.')
    url = os.environ['DIDI_STAGING_URL'].rstrip('/')
    parsed = urlparse(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or 'paywwbuqycovjopryele' in url:
        raise SystemExit('STOP: staging must be HTTPS and must not be the production project.')
    key = os.environ['DIDI_STAGING_ANON_KEY']
    if not key.startswith(('eyJ','sb_publishable_')):
        raise SystemExit('STOP: supply only the staging publishable key, never a service-role key.')
    if key.startswith('eyJ'):
        import base64
        claims=json.loads(base64.urlsafe_b64decode(key.split('.')[1]+'='*(-len(key.split('.')[1])%4)))
        if claims.get('role') != 'anon': raise SystemExit('STOP: key is not publishable.')
    evidence=json.loads(Path(os.environ['DIDI_STAGING_SAFETY_EVIDENCE']).read_text())
    gates=['owner_approved','synthetic_accounts_only','outbound_payments_blocked','outbound_payouts_blocked','customer_notifications_blocked','real_sms_blocked','copied_jobs_disabled','production_credentials_absent','controlled_test_fcm_only']
    if evidence.get('url') != url or any(evidence.get(k) is not True for k in gates):
        raise SystemExit('STOP: all owner-verified staging safety gates must be true for this exact URL.')
    google=Path(os.environ['DIDI_STAGING_GOOGLE_SERVICES'])
    data=json.loads(google.read_text())
    production_google=json.loads((Path.cwd()/'android/app/google-services.json').read_text())
    if data.get('project_info',{}).get('project_id') == production_google.get('project_info',{}).get('project_id'):
        raise SystemExit('STOP: staging Firebase must not be the production Firebase project.')
    if not any(c.get('client_info',{}).get('android_client_info',{}).get('package_name')=='app.didisnow.worker' for c in data.get('client',[])):
        raise SystemExit('STOP: staging Firebase must register app.didisnow.worker.')
    source=Path.cwd()
    dest=Path(tempfile.mkdtemp(prefix='didi-worker-phase3-',dir='/tmp'))
    subprocess.run(['rsync','-a','--exclude=.git','--exclude=.env*','--exclude=node_modules','--exclude=dist','--exclude=build','--exclude=.gradle','--exclude=.oj-cache','--exclude=keystore.properties','--exclude=local.properties','--exclude=*.keystore','--exclude=*.jks',str(source)+'/',str(dest)+'/'],check=True)
    # All substitutions apply only to a disposable staging copy, never production source.
    production_url='https://paywwbuqycovjopryele.supabase.co'
    env_file=source/'src/config/env.ts'
    raw=env_file.read_text()
    old_keys=set(re.findall(r'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', raw))
    ref=parsed.hostname.split('.')[0]
    for folder in [dest/'src',dest/'android/app/src/main/java']:
        for path in folder.rglob('*'):
            if path.suffix not in ['.ts','.tsx','.java','.kt']:continue
            text=path.read_text()
            text=text.replace(production_url,url).replace('paywwbuqycovjopryele',ref)
            for old in old_keys:text=text.replace(old,key)
            path.write_text(text)
    shutil.copyfile(google,dest/'android/app/google-services.json')
    (dest/'.env.production.local').write_text(f'VITE_SUPABASE_URL={url}\nVITE_SUPABASE_PUBLISHABLE_KEY={key}\n')
    for folder in [dest/'src',dest/'android/app/src/main/java']:
        for path in folder.rglob('*'):
            if path.is_file() and path.suffix in ['.ts','.tsx','.java','.kt'] and 'paywwbuqycovjopryele' in path.read_text():
                raise SystemExit('STOP: production reference remains in staged application source.')
    (dest/'STAGING-SAFETY.json').write_text(json.dumps({'staging_only':True,'source_revision_required':True,'package':'app.didisnow.worker','version_planning':'blocked until Play maximum confirmed','physical_tests':'NOT RUN','evidence':evidence},indent=2))
    print(f'Prepared disposable staging source at {dest}. No APK built or installed; safety evidence requires independent staging verification.')

if __name__=='__main__':prepare()
