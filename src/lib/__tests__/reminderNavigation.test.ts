import { describe, expect, it } from 'vitest';
import { reminderNavigationDecision } from '../reminderNavigation';
describe('reminder cold/warm navigation', () => {
  it('holds a cold-start tap until authentication restores, then opens Home for the same account', () => {
    expect(reminderNavigationDecision('A',undefined,true,'/profile')).toBe('wait');
    expect(reminderNavigationDecision('A','A',false,'/profile')).toBe('home');
  });
  it('drops a settled wrong-account or logged-out tap', () => {
    expect(reminderNavigationDecision('A','B',false,'/home')).toBe('ignore');
    expect(reminderNavigationDecision('A',undefined,false,'/auth')).toBe('ignore');
  });
  it('never interrupts Start, End or sign-in OTP screens', () => {
    for (const path of ['/start-booking/id','/complete-booking/id','/otp-verify']) expect(reminderNavigationDecision('A','A',false,path)).toBe('ignore');
  });
});
