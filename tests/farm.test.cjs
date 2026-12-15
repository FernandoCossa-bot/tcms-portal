const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');
let handler, calls=0, owner=false, eligible=true, state, submitted;
const origin='https://farm.example.invalid';
const source=read('supabase/functions/farm-bridge/index.ts').replace(/^import .*;\r?\n/,'');
const createClient=()=>({
 auth:{getUser:async()=>({data:{user:{id:'me'}}})},
 rpc:async(name,args)=>({data:eligible&&args.p_module==='farm'?
  name==='core_module_session_context'?{user_id:'me',can_enter:true,platform_role:owner?'system_owner':'member'}:
  {user_id:args.p_user_id}:null})
});
vm.runInNewContext(source,{createClient,Response,URL,AbortSignal,
 Deno:{env:{get:k=>k==='FARM_ORIGIN'?origin:'x'.repeat(40)},serve:f=>handler=f},
 fetch:async(url,opt)=>{
  calls++;
  assert.ok(url.startsWith(origin+'/api/tcms/'));
  assert.equal(opt.redirect,'error');
  assert.ok(!JSON.stringify(opt).includes('portal-token'));
  assert.ok(!opt.body.includes('role'));
  return Response.json(state);
 }});
async function request(body){
 return handler(new Request('https://portal.invalid',{method:'POST',headers:{Authorization:'Bearer portal-token'},body:JSON.stringify(body)}));
}
(async()=>{
 const {farmConnection,farm}=await import('../js/farm.js');
 const client={functions:{invoke:async(_,opts)=>{const r=await request(opts.body);return {data:await r.json(),error:!r.ok}}},
 auth:{getSession:async()=>({data:{session:{user:{id:'me'}}}})}};
 const ctx={user_id:'me',can_enter:true};
 assert.equal(await farmConnection('').access(client,ctx),null);
 if(!farm.enabled)assert.equal(await farm.access(client,ctx),null);
 const bridge=farmConnection(origin);
 eligible=false;
 assert.equal((await request({action:'access'})).status,403);
 eligible=true;
 assert.equal((await request({action:'assign',user_id:'other'})).status,403);
 owner=true;
 assert.equal((await request({action:'assign',user_id:'other',role:'admin'})).status,400);
 assert.equal(calls,0);
 state={user_id:'other',status:'pending',delivered:true};
 assert.equal((await bridge.assign(client,'other')).status,'pending');
 await assert.rejects(bridge.access(client,ctx));
 for(const status of ['pending','rejected','revoked','unassigned']){
  state={user_id:'me',status,allowed:true,is_admin:true,ticket:'a'.repeat(48)};
  assert.equal((await bridge.access(client,ctx)).is_admin,false);
  assert.equal((await request({action:'launch'})).status,403);
 }
 state.status='approved';
 assert.equal((await bridge.access(client,ctx)).is_admin,true);
 const button={isConnected:true,addEventListener(_,fn){this.click=fn}};
 global.document={createElement:()=>({append(input){this.input=input},submit(){submitted=this},remove(){}}),body:{append(){}}};
 bridge.bind(button,client,ctx,()=>true);
 await button.click();
 assert.equal(submitted.action,origin+'/api/tcms/consume');
 assert.equal(submitted.method,'post');
 assert.equal(submitted.input.value,state.ticket);
 submitted=null;
 client.auth.getSession=async()=>({data:{session:null}});
 await button.click();
 assert.equal(submitted,null);
 console.log('PASS Farm assignment, blocked states, account binding and ticket handoff');
})().catch(e=>{console.error(e);process.exitCode=1});
