import { describe, expect, it } from 'vitest';
import { acceptanceError } from '../acceptanceResponse';
import { classifyAcceptResult } from '../acceptOutcome';
import { acceptMessage } from '../acceptMessage';
import i18n from '@/i18n/config';

describe('Admin d6de43ce additive acceptance responses', () => {
  it.each(['OFFER_EXPIRED','ALREADY_ASSIGNED','STALE_GENERATION','OFFER_CLOSED'])('closes terminal %s', code => {
    expect(classifyAcceptResult({success:false,error:acceptanceError({code,error:'unknown'})})).toBe('gone');
  });
  it.each(['RETRYABLE_DATABASE_ERROR','DATABASE_REJECTED'])('keeps unknown %s recoverable', code => {
    expect(classifyAcceptResult({success:false,error:acceptanceError({code,error:'already assigned'})})).toBe('retry');
  });
  it('unknown new codes preserve legacy explanations, including cancellation', () => {
    expect(acceptanceError({code:'FUTURE',error:'booking-cancelled'})).toBe('booking-cancelled');
    expect(acceptanceError(null)).toBe('Unable to confirm. Please try again.');
  });
  it.each(['en','hi','te'])('network and unknown explanations are distinct in %s', async lang => {
    await i18n.changeLanguage(lang);
    expect(acceptMessage('network')).not.toBe(acceptMessage('Unable to confirm. Please try again.'));
    if (lang !== 'en') expect(acceptMessage('network')).not.toBe('Connection issue. Checking booking status…');
    await i18n.changeLanguage('en');
  });
});