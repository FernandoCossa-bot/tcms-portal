const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('js/'+name+'.js','utf8').replace(/^import .*$/gm,'').replaceAll('export ','');
const messages=[],events={},els={},calls=[];
const child={postMessage:(m,o)=>messages.push(m)};
let auth,active=true,allowed=true;
const client={auth:{getSession:async()=>({data:{session:{user:{id:'a',email:'test@example.invalid'},access_token:'secret-test'}}}),onAuthStateChange:cb=>auth=cb},rpc:async name=>({data:name==='core_my_module_header'?{id:'a',display_name:'Test User',position:null,portal_role:'Member'}:{user_id:'a',can_enter:active}})};
const ctx=vm.createContext({SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'',createClient:()=>client,AbortSignal,URL,
 document:{querySelector:id=>els[id]={contentWindow:child}},window:{addEventListener:(k,f)=>events[k]=f},
 fetch:async(url,o)=>{assert.ok(url.endsWith('/procurement-bridge'));const {op}=JSON.parse(o.body);calls.push(op);
 const ok=op==='context'||op==='request_access'||allowed&&op==='list';
 return {ok,status:ok?200:403,json:async()=>ok?{data:{version:1,allowed,user_id:'a'}}:{error:'Forbidden'}}}});
(async()=>{
 await vm.runInContext(read('procurement')+'\n'+read('procurement-launch'),ctx);
 assert.equal(els['#module-frame'].hidden,false);
 const send=(op,override={})=>events.message({source:child,origin:'https://adrianochivulele01.github.io',data:{channel:'tcms-procurement-v01',method:'rpc',id:'1',params:{name:'procurement_api',args:{p_operation:op}}},...override});
 await send('list',{source:{}});await send('list',{origin:'https://example.invalid'});await send('list',{data:{id:'1',channel:'wrong'}});
 assert.equal(calls.length,1);
 allowed=false;
 await send('list');assert.equal(messages.at(-1).denied,true);
 allowed=true;await send('list');assert.equal(messages.at(-1).data.allowed,true);
 await send('set_member');assert.equal(messages.at(-1).denied,true);
 await send('',{data:{channel:'tcms-procurement-v01',method:'session',id:'2'}});
 assert.equal(messages.at(-1).data.user.id,'a');assert.equal(messages.at(-1).data.user.portal_role,'Member');assert.equal(messages.at(-1).data.user.display_name,'Test User');assert.equal(messages.at(-1).data.user.position,null);assert(!JSON.stringify(messages).includes('secret-test'));
 auth('SIGNED_IN',{user:{id:'b'}});assert.equal(els['#module-frame'].hidden,true);
 assert.equal(messages.at(-1).event,'session-ended');
 allowed=false;
 const blocked=vm.createContext({...ctx,document:{querySelector:id=>els[id]={contentWindow:child}},window:{addEventListener(){}}});
 await vm.runInContext(read('procurement')+'\n'+read('procurement-launch'),blocked);
 assert.equal(els['#module-frame'].hidden,true);
 assert(!calls.includes('request_access'));
 active=false;await assert.rejects(ctx.procurementRequest(client),e=>e.denied);
 console.log('PASS Procurement transport, simulated role decisions, account switch and suspended account');
})().catch(e=>{console.error(e);process.exitCode=1});
