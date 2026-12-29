import {useQuery} from '@tanstack/react-query';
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
 return useQuery({queryKey:['registration-destination',accountId],queryFn:()=>registrationDestination(accountId),enabled:!!accountId,networkMode:'always',retry:false,staleTime:0,gcTime:0});
}