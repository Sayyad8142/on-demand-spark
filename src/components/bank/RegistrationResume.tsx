import {useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {CommunityPicker} from '@/components/CommunityPicker';
import {displayText,serviceLabel} from '@/i18n/display';
import {recoverRegistrationApplicant,type ApplicantDetails,type OnboardingTransport} from '@/lib/workerBankOnboarding';
/** Canonical current is read by the parent. Older contracts omit personal fields: ask to re-enter, never guess. */
export function RegistrationResume({accountId,api,onRecovered}:{accountId:string;api:OnboardingTransport;onRecovered:(details:ApplicantDetails)=>void}){
 const [name,setName]=useState(''),[community,setCommunity]=useState(''),[services,setServices]=useState<string[]>([]);
 const resume=useMutation({networkMode:'always',retry:false,mutationFn:async()=>{
  const details={fullName:name.trim(),community,services};
  if(!await recoverRegistrationApplicant(accountId,details,api))throw Error('unavailable');
  onRecovered(details);
 }});
 return <form className="space-y-4" onSubmit={e=>{e.preventDefault();if(!resume.isPending)resume.mutate();}}>
  <p role="status">{displayText('Resume registration')}</p><p className="text-sm">{displayText('Please re-enter your personal details to continue your saved registration. No payment is required.')}</p>
  <label className="block space-y-2">{displayText('Full Name')}<Input value={name} maxLength={100} disabled={resume.isPending} onChange={e=>setName(e.target.value)}/></label>
  <CommunityPicker value={community} disabled={resume.isPending} onChange={setCommunity}/>
  {['maid','bathroom_cleaning'].map(service=><label key={service} className="flex items-center gap-3"><input type="checkbox" checked={services.includes(service)} disabled={resume.isPending} onChange={e=>setServices(v=>e.target.checked?[...v,service]:v.filter(s=>s!==service))}/>{serviceLabel(service)}</label>)}
  <Button className="h-12 w-full" disabled={resume.isPending||name.trim().length<2||!community||!services.length}>{displayText('Continue')}</Button>
  {resume.isError&&<p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p>}
 </form>;
}