import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const h=vi.hoisted(()=>({notification:'granted',overlay:'missing'}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>true}}));
vi.mock('@capacitor/app',()=>({App:{addListener:async()=>({remove:vi.fn()})}}));
vi.mock('@/i18n/display',()=>({displayText:(s:string)=>s,useWorkerLanguage:()=>undefined}));
vi.mock('@/lib/permissions',()=>({checkAllPermissions:async()=>[
  {id:'notifications',status:h.notification},{id:'overlay',status:h.overlay},{id:'battery',status:'granted'}],
  checkBookingChannel:async()=> 'ok', requestOverlay:vi.fn(),requestNotificationPermission:vi.fn(),
  openNotificationSettings:vi.fn(),openBookingChannelSettings:vi.fn()}));
import PermissionOnboarding from '@/components/PermissionOnboarding';
import { cleanup } from '@testing-library/react';
beforeEach(()=>{h.notification='granted';h.overlay='missing';});
afterEach(cleanup);
it('continues with notifications alone without requesting physical activity or granting popups',async()=>{
  const done=vi.fn(),skip=vi.fn();render(<PermissionOnboarding onComplete={done} onContinueWithoutPopups={skip}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Continue with notifications'}));
  fireEvent.click(await screen.findByRole('button',{name:'START RECEIVING BOOKINGS'}));
  expect(skip).toHaveBeenCalledTimes(1);expect(done).not.toHaveBeenCalled();expect(h.overlay).toBe('missing');
});
it('cannot bypass missing booking notifications by skipping optional popups',async()=>{
  h.notification='denied';render(<PermissionOnboarding onComplete={vi.fn()}/>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Open Settings'})).toBeTruthy());
  expect(screen.queryByRole('button',{name:'Continue with notifications'})).toBeNull();
  expect(screen.queryByRole('button',{name:'START RECEIVING BOOKINGS'})).toBeNull();
});
