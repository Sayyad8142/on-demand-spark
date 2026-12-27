import { displayText } from '@/i18n/display';

/** Safe display text only. Never translate server codes before classifying them. */
export function acceptMessage(error?: string): string {
  const text = (error ?? '').toLowerCase();
  if (/session|log ?in|jwt|token|authenticated/.test(text)) return displayText('Please open the app and log in again.');
  if (text.includes('app-update-required')) return displayText('The server requires a newer app version. Contact support.');
  if (text.includes('busy')) return displayText('Complete your current booking first.');
  if (/blocked|not active|not eligible|mismatch/.test(text)) return displayText('Your account cannot accept this booking right now. Contact support.');
  if (text === 'you are not available') return displayText('You are currently offline. Check your availability.');
  if (text.includes('cancel')) return displayText('This booking was cancelled.');
  if (text.includes('expired')) return displayText('This booking offer has expired.');
  if (/already|assigned|taken/.test(text)) return displayText('Another worker accepted this booking.');
  if (/closed|not-offered|not offered|request-not-found/.test(text)) return displayText('This offer is closed. Wait for a new offer.');
  if (/network|fetch|connection|timed out|timeout/.test(text)) return displayText('Connection issue. Checking booking status…');
  if (text.includes('unable to confirm')) return displayText('Unable to confirm. Please try again.');
  return displayText("Couldn't confirm the booking. Please try again.");
}