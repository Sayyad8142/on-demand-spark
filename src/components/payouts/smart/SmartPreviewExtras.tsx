import { useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Button } from '@/components/ui/button';
import { smartText, smartDate, type SmartLanguage } from '@/i18n/smartPayoutMessages';
import type { previewGrace } from '@/lib/smartPayoutPreviewSupport';
const NativeHarness=registerPlugin<{ play(): Promise<{ requested: boolean }> }>('SmartPayoutSyntheticAlert');
export function SmartPreviewExtras({grace,lang}:{grace:ReturnType<typeof previewGrace>;lang:SmartLanguage}) {
 return <section className="text-sm text-muted-foreground space-y-2" data-testid="grace-preview"><p>{smartText('syntheticGrace',lang)}</p><p>{grace.kind==='unavailable'?smartText('graceUnavailable',lang):grace.kind==='not_applicable'?smartText('graceNotApplicable',lang):grace.kind==='resolved'?smartText('graceResolved',lang):grace.kind==='due'?smartText('graceDue',lang):smartText('grace',lang,{date:smartDate(grace.deadline,lang),n:grace.days})}</p></section>;
}
/** Explicit local action only; installed only in the separately built native preview. */
export function SmartSyntheticAlertControl({lang}:{lang:SmartLanguage}) {
 const [message,setMessage]=useState<string|null>(null);
 return <div className="space-y-2"><Button variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={async()=>{
  if(!Capacitor.isNativePlatform()){setMessage(smartText('nativeOnly',lang));return;}
  window.dispatchEvent(new Event('bookingAlertReceived'));
  try {await NativeHarness.play();setMessage(smartText('alertResult',lang));}catch{setMessage(smartText('audioUnavailable',lang));}
 }}>{smartText('syntheticAlert',lang)}</Button>{message&&<p role="status" className="text-xs">{message}</p>}</div>;
}
