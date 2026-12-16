import { beforeEach, describe, expect, it } from 'vitest';
import { classifyOfferEvidence, numericOfferGeneration, tokenOfferGeneration, rememberOfferObservation, recallOfferGeneration, clearOfferObservations } from '../offerObservation';
beforeEach(clearOfferObservations);
describe('authoritative response and conservative opportunity classification', () => {
  it('accept tap alone is unknown', () => expect(classifyOfferEvidence({ status: 'accepted' })).toBe('unknown'));
  it('confirmed successful acceptance wins even without receipt', () => expect(classifyOfferEvidence({ status: 'accepted', serverConfirmed: true, explicitReceipt: false })).toBe('accepted'));
  it('manual rejection requires confirmed response provenance', () => {
    expect(classifyOfferEvidence({ status: 'rejected', serverConfirmed: true })).toBe('unknown');
    expect(classifyOfferEvidence({ status: 'rejected', serverConfirmed: true, manualResponseConfirmed: true })).toBe('manual_rejected');
  });
  it('valid no response needs matching-generation sufficient visible exposure', () => expect(classifyOfferEvidence({ status: 'timed_out', serverConfirmed: true, generationMatches: true, visible: true, sufficientExposure: true })).toBe('no_response'));
  it.each([{visible: false}, {generationMatches: false}, {sufficientExposure: false}])('incomplete expiry evidence remains unverified (%j)', missing => expect(classifyOfferEvidence({ status: 'timed_out', serverConfirmed: true, generationMatches: true, visible: true, sufficientExposure: true, ...missing })).toBe('unverified_expiry'));
  it.each(['expired_unsent', 'delivery_failed', 'not_delivered', 'unreachable', 'failed'])('server %s is technical, not manual rejection', status => expect(classifyOfferEvidence({ status, serverConfirmed: true })).toBe('technical_failure'));
  it('withdrawal and assignment elsewhere stay separate', () => {
    expect(classifyOfferEvidence({ status: 'cancelled', serverConfirmed: true })).toBe('withdrawn');
    expect(classifyOfferEvidence({ status: 'lost', serverConfirmed: true })).toBe('assigned_elsewhere');
  });
  it('completion is not another acceptance opportunity', () => expect(classifyOfferEvidence({ status: 'completed', serverConfirmed: true })).toBe('unknown'));
});
describe('generation attribution', () => {
  it('numeric v2 generation is not the favorite UUID, wave or deadline', () => {
    expect(numericOfferGeneration('2')).toBe(2);
    for (const bad of [0,-1,1.5,'not-a-generation','11111111-1111-4111-8111-111111111111',2147483648]) expect(numericOfferGeneration(bad)).toBeUndefined();
  });
  it('copies signed token claim without trusting its signature', () => expect(tokenOfferGeneration(`v1.${btoa(JSON.stringify({g:3}))}.signature`)).toBe(3));
  it('older deadline cannot inherit newer generation', () => {
    rememberOfferObservation('own-request', 1, 'old');
    rememberOfferObservation('own-request', 2, 'new');
    expect(recallOfferGeneration('own-request', 'old')).toBeUndefined();
    expect(recallOfferGeneration('own-request', 'new')).toBe(2);
  });
  it('legacy unknown and other request remain unknown', () => { rememberOfferObservation('own',2); expect(recallOfferGeneration('other')).toBeUndefined(); });
});
