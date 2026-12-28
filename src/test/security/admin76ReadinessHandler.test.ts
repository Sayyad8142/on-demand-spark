// @vitest-environment node
import {readFileSync} from 'node:fs';
import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';
import {z} from 'zod-smart-payout';
import {beforeEach,describe,it,expect,vi} from 'vitest';
const source=readFileSync('docs/worker-admin-compatibility-2026-12-28/admin-candidate/verification-with-readiness.ts','utf8').replace(/^import .*;\n/gm,'').replace('export async function handler','async function handler').replace('if(import.meta.main)Deno.serve(handler);','');
const js=transpileModule(source,{compilerOptions:{target:ScriptTarget.ES2022,module:ModuleKind.None}}).outputText;
let config:Record<string,string>,rpc:ReturnType<typeof vi.fn>,getUser:ReturnType<typeof vi.fn>,provider:ReturnType<typeof vi.fn>;
const handler=()=>new Function('z','corsHeaders','env','server','rpc','providerRequest','providerConfig','ingest','refresh','bankFingerprint','decryptBank','safeIntents',`${js};return handler;`)(z,{},(key:string)=>config[key]??'',()=>({auth:{getUser}}),rpc,provider,vi.fn(),vi.fn(),vi.fn(),vi.fn(),vi.fn(),vi.fn()) as (req:Request)=>Promise<Response>;
const req=()=>new Request('https://isolated.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify({action:'current'})});
beforeEach(()=>{config={RPD_ONBOARDING:'isolated',SUPABASE_URL:'https://isolated.invalid',RPD_EXECUTION:'approved',RAZORPAYX_KEY_ID:'rzp_live_synthetic',RPD_INTENT_WINDOW_SECONDS:'600'};for(const key of ['RAZORPAYX_KEY_SECRET','RPD_BANK_ENCRYPTION_KEY_V1','RPD_BANK_FINGERPRINT_KEY','RPD_MERCHANT_ACCOUNT_ID','RAZORPAYX_WEBHOOK_SECRET','RPD_SOURCE_ACCOUNT_NUMBER'])config[key]='synthetic';getUser=vi.fn(async()=>({data:{user:{id:'synthetic-actor'}},error:null}));rpc=vi.fn(async(_db,name)=>name==='rpd_current'?{session:null}:true);provider=vi.fn();});
describe('inactive additive Admin current capability',()=>{
 it('advertises readiness only after verified identity and own-draft policy, with no provider calls',async()=>{expect(await (await handler()(req())).json()).toEqual({session:null,verification_ready:true,verification_contract:'rpd-onboarding-ready-v1'});expect(rpc).toHaveBeenCalledWith(expect.anything(),'rpd_onboarding_verification_capability',{p_actor:'synthetic-actor'});expect(provider).not.toHaveBeenCalled();});
 it.each(['RPD_EXECUTION','RAZORPAYX_KEY_ID','RAZORPAYX_KEY_SECRET','RPD_MERCHANT_ACCOUNT_ID','RAZORPAYX_WEBHOOK_SECRET','RPD_SOURCE_ACCOUNT_NUMBER','RPD_BANK_ENCRYPTION_KEY_V1','RPD_BANK_FINGERPRINT_KEY'])('missing %s cannot enable payment',async key=>{config[key]='';expect((await (await handler()(req())).json()).verification_ready).toBe(false);expect(provider).not.toHaveBeenCalled();});
 it.each(['','https://paywwbuqycovjopryele.supabase.co','http://isolated.invalid'])('unsafe target %s cannot enable payment',async url=>{config.SUPABASE_URL=url;expect((await (await handler()(req())).json()).verification_ready).toBe(false);});
 it('uninstalled capability RPC fails closed but preserves session recovery',async()=>{rpc.mockImplementation(async(_db,name)=>{if(name==='rpd_onboarding_verification_capability')throw new Error('missing');return {session:null};});expect((await (await handler()(req())).json()).verification_ready).toBe(false);expect(provider).not.toHaveBeenCalled();});
 it('OFF database capability cannot advertise readiness',async()=>{rpc.mockImplementation(async(_db,name)=>name==='rpd_current'?{session:null}:false);expect((await (await handler()(req())).json()).verification_ready).toBe(false);});
 it('unverified caller causes no RPC or provider access',async()=>{getUser.mockResolvedValue({data:{user:null},error:new Error('invalid')});expect((await handler()(req())).status).toBe(401);expect(rpc).not.toHaveBeenCalled();expect(provider).not.toHaveBeenCalled();});
 it('registered flow keeps its original current reply',async()=>{config.RPD_ONBOARDING='';expect(await (await handler()(req())).json()).toEqual({session:null});expect(rpc).toHaveBeenCalledTimes(1);});
});
