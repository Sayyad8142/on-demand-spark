import React from 'react';
import {readFileSync} from 'node:fs';
import {transpileModule,ModuleKind,ScriptTarget,JsxEmit} from 'typescript';
import {MemoryRouter,Routes,Route,Navigate,useLocation} from 'react-router-dom';
import {render,screen,cleanup} from '@testing-library/react';
import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import {bankOnboardingEnabled} from '@/lib/bankVerification';
import {saveApplicant,readApplicant} from '@/lib/workerBankOnboarding';
const source=readFileSync('src/App.tsx','utf8');
const body=source.slice(source.indexOf('function PublicAuthRoute'),source.indexOf('/** Reports the current screen'));
const js=transpileModule(body,{compilerOptions:{target:ScriptTarget.ES2022,module:ModuleKind.None,jsx:JsxEmit.React}}).outputText;
const actor='11111111-1111-4111-8111-111111111111';
let account:string;let destination='/home';
const components=new Function('React','useAuth','Navigate','StartupSplash','useRegistrationDestination','useLocation',js+';return {PublicAuthRoute,RootRedirect};')(React,()=>({user:{id:account},session:null,loading:false}),Navigate,()=>null,()=>({data:destination,isPending:false,isError:false}),useLocation) as {PublicAuthRoute:React.ComponentType<{children:React.ReactNode}>;RootRedirect:React.ComponentType};
beforeEach(()=>{account=actor;destination='/home';vi.stubEnv('VITE_MANUAL_BANK_ONBOARDING','');vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','');vi.stubEnv('VITE_SUPABASE_URL','https://paywwbuqycovjopryele.supabase.co');sessionStorage.clear();localStorage.clear();});
afterEach(()=>{cleanup();vi.unstubAllEnvs();});
function show(path:string){render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/" element={<components.RootRedirect/>}/><Route path="/auth" element={<components.PublicAuthRoute>Unsigned login</components.PublicAuthRoute>}/><Route path="/bank-onboarding" element={<p>Mandatory bank registration</p>}/><Route path="/home" element={<p>Existing worker Home</p>}/></Routes></MemoryRouter>);}
describe('Phase 1 actual App resume gates',()=>{
 it.each(['/','/auth'])('server-confirmed applicant resumes %s without local metadata with staging OFF',async path=>{destination='/bank-onboarding';show(path);expect(await screen.findByText('Mandatory bank registration')).toBeInTheDocument();});
 it.each(['/','/auth'])('registered or other account at %s is not redirected into bank setup',async path=>{saveApplicant('another-account',{fullName:'Synthetic Worker',services:['maid'],community:'synthetic'});show(path);expect(await screen.findByText('Existing worker Home')).toBeInTheDocument();});
});

it('explicit worker reauthentication opens OTP login without revoking the existing shared session', async () => {
  show('/auth?reauthenticate=1');
  expect(await screen.findByText('Unsigned login')).toBeInTheDocument();
  expect(screen.queryByText('Existing worker Home')).toBeNull();
});
