import {readWorkerOperationalState} from '@/lib/workerOperationalState';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {makeOnboardingTransport,parseOnboardingReply} from '@/lib/workerBankOnboarding';
import {revalidateSignInEligibility} from '@/lib/loginEligibility';
import {boundedRead} from '@/lib/requestTimeout';
import {samePayoutSession} from '@/lib/upiOnboarding';

/** Server state, not disposable local metadata, selects the authenticated startup screen. */
export async function registrationDestination(accountId:string, current=()=>makeOnboardingTransport(accountId).invoke({action:'current'}), eligibility=revalidateSignInEligibility, same=()=>samePayoutSession(accountId)):Promise<'/bank-onboarding'|'/home'> {
 if(!await same())throw Error('account_changed');
 let draft=false,completed=false;
 try {const reply=parseOnboardingReply(await boundedRead(()=>current()));draft=reply.state==='draft';completed=reply.state==='completed';}catch{/* Existing installed endpoint may be unavailable; use verified login status. */}
 const status=await eligibility();
 if(!await same())throw Error('account_changed');
 if(status==='not_registered'||(draft&&!completed))return '/bank-onboarding';
 return '/home';
}
export function useRegistrationDestination(accountId:string){
 const client=useQueryClient();
 return useQuery({queryKey:['registration-destination',accountId],queryFn:async()=>{const answer=await readWorkerOperationalState(accountId);if(answer.kind!=='confirmed'||answer.state.status==='unavailable')throw Error('Operational identity unavailable');client.setQueryData(['worker-operational-state',accountId],answer.state);if(answer.state.status==='reauthentication_required')return '/home';const destination=await registrationDestination(accountId);if(answer.state.status==='fresh_registration_required'&&destination!=='/bank-onboarding')throw Error('Registration enforcement not ready');return destination;},enabled:!!accountId,networkMode:'always',retry:false,staleTime:0,gcTime:0});
}