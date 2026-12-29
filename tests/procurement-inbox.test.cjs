const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('supabase/functions/procurement-inbox/index.ts','utf8').replace(/^import .*$/m,'');
let handle,admin=false,member,closed=false,grants=0;
const createClient=()=>({auth:{getUser:async()=>({data:{user:{id:'admin'}}})},rpc:async(name,p)=>{
 if(name==='core_module_session_context')return {data:{user_id:'admin',can_enter:true}};
 assert(admin);assert.equal(name,'procurement_inbox');
 if(p.p_request){closed=true;return {data:true}}
 return {data:closed?[]:[{id:'one',user_id:'employee'}]};
}});
const fetch=async(url,opts)=>{
 const {op,args}=JSON.parse(opts.body);
 let data;
 if(op==='context')data={allowed:true,permissions:{admin},user_id:'admin'};
 else if(op==='users')data=member?[member]:[];
 else{assert.equal(op,'set_member');assert.equal(args.user_id,'employee');grants++;member={...args,portal_id:args.user_id};}
 return {ok:true,json:async()=>({data})};
};
vm.runInNewContext(src,{createClient,Response,AbortSignal,fetch,Deno:{env:{get:()=>''},serve:f=>handle=f}});
const call=body=>handle(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify(body)}));
(async()=>{
 assert.equal((await call({action:'list'})).status,403);admin=true;
 assert.equal((await (await call({action:'list'})).json()).rows.length,1);assert.equal(grants,0);
 const decision={action:'review',id:'one',role:'VIEWER',status:'approved',version:0,reason:'Test approval'};
 assert.equal((await call({...decision,role:'ADMIN'})).status,400);
 assert.equal((await call({...decision,version:2})).status,409);
 assert.equal((await call(decision)).status,200);
 assert.equal((await call(decision)).status,409);assert.equal(grants,1);
 console.log('PASS Procurement admin only, explicit review, version, role checks and duplicate decision');
})().catch(e=>{console.error(e);process.exitCode=1});
