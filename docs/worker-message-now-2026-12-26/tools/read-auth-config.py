"""Owner-run READ-ONLY helper. Requires auth_config_read; never print raw config/secrets."""
import json, os, urllib.request, urllib.error

def safe_config(data):
    fields = (
        'sms_provider', 'sms_otp_length', 'sms_otp_exp', 'sms_max_frequency',
        'external_phone_enabled', 'sms_autoconfirm', 'disable_signup',
        'rate_limit_sms_sent', 'rate_limit_otp', 'rate_limit_verify', 'rate_limit_token_refresh',
        'security_captcha_enabled', 'security_captcha_provider', 'jwt_exp',
        'sessions_timebox', 'sessions_inactivity_timeout',
        'security_refresh_token_rotation_enabled', 'security_refresh_token_reuse_interval',
        'hook_send_sms_enabled',
    )
    out = {k: data.get(k, 'not_returned') for k in fields}
    out['hook_send_sms_uri_is_set'] = bool(data.get('hook_send_sms_uri'))
    return out

if __name__ == '__main__':
    token = os.environ.get('SUPABASE_ACCESS_TOKEN')
    ref = os.environ.get('SUPABASE_PROJECT_REF')
    if not token or not ref:
        raise SystemExit('Set the read-only management token and project reference locally; never paste credentials in chat.')
    if not ref.isalnum():
        raise SystemExit('Invalid project reference')
    request = urllib.request.Request('https://api.supabase.com/v1/projects/' + ref + '/config/auth',
        headers={'Authorization': 'Bearer ' + token})
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            print(json.dumps(safe_config(json.load(response)), indent=2))
    except urllib.error.HTTPError as error:
        raise SystemExit('Auth configuration read failed (HTTP ' + str(error.code) + '); no raw response printed.')
    except Exception:
        raise SystemExit('Auth configuration read failed; no credentials or provider response printed.')
