// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
const W='11111111-1111-1111-1111-111111111111', OTHER='33333333-3333-3333-3333-333333333333', B='22222222-2222-2222-2222-222222222222';
function handler(name:string, bookingWorker=W) {
  const write=vi.fn(()=>{throw new Error('Retired movement must not write records');});
  let receive: (req:Request)=>Promise<Response>;
  const createClient=()=>({auth:{getUser:async()=>({data:{user:{id:W}}})},from:(table:string)=>({
    select(){return this;},or(){return this;},limit(){return this;},eq(){return this;},
    maybeSingle:async()=>({data:table==='workers'?{id:W,user_id:W}:{id:B,worker_id:bookingWorker,status:'accepted'}}),
    insert:write,upsert:write,update:write,
  })});
  const source=readFileSync(resolve(__dirname,`../../../docs/step-counter-removal-2026-12-15/legacy-endpoints/${name}/index.ts`),'utf8')
    .replace(/import \{ createClient \} from "npm:@supabase\/supabase-js@2";\n/,'');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
  new Function('Deno','createClient',js)({env:{get:()=>''},serve:(fn:typeof receive)=>{receive=fn;}},createClient);
  return {receive:(request:Request)=>receive(request),write};
}
function request(worker_id=W,auth=true) {return new Request('https://isolated.invalid/test',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer isolated-test'}:{})},body:JSON.stringify({worker_id,booking_id:B,step_count:0,is_moving:false})});}
for(const name of ['worker-movement-update','worker-passive-movement'])describe(name+' staged compatibility',()=>{
  it('keeps authenticated old-client success without movement writes',async()=>{
    const h=handler(name);const response=await h.receive(request());
    expect(response.status).toBe(200);expect(await response.json()).toMatchObject({ok:true,retired:true});
    expect(h.write).not.toHaveBeenCalled();
  });
  it('refuses requests without a login',async()=>{expect((await handler(name).receive(request(W,false))).status).toBe(401);});
  it('refuses a different worker identity',async()=>{expect((await handler(name).receive(request(OTHER))).status).toBe(403);});
});
it('booking compatibility still rejects reassigned bookings',async()=>{expect((await handler('worker-movement-update',OTHER).receive(request())).status).toBe(403);});
