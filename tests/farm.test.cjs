const assert=require('node:assert/strict');
(async()=>{
 const {farm,validRequest}=await import('../js/farm.js');
 const child={},event={source:child,origin:'https://framycb-008991.github.io',data:{type:'tcms.module.request',module:'TCMS3',version:1,id:crypto.randomUUID(),operation:'points.read'}};
 assert(validRequest(event,child));
 assert(!validRequest({...event,origin:'https://mecuzi-digital-farm.hushedwasp32768.chatgpt.site'},child));
 assert(!validRequest(event,{}));
 assert(validRequest({...event,data:{...event.data,operation:'plots.read'}},child));
 assert(!validRequest({...event,data:{...event.data,operation:'plots.create'}},child));
 assert(!validRequest({...event,origin:'https://example.org'},child));
 assert(!validRequest({...event,data:{...event.data,operation:'access.decide'}},child));
 assert(!validRequest({...event,data:{...event.data,payload:{role:'administrator'}}},child));
 await assert.rejects(farm.call({}, {}, 'access.decide',{state:'approved',userId:'test',version:1,reason:'test',productionPointIds:[]}));
 let dashboardRole=null;let sid='a',state='pending',swap=false;
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'me'},access_token:'a.'+Buffer.from(JSON.stringify({session_id:sid})).toString('base64url')+'.b'}}})}};
 const ctx={user_id:'me',can_enter:true};
 global.fetch=async(url,options)=>{
  assert.equal(url,'https://vjzpljgenxmurntkymho.supabase.co/functions/v1/tcms-farm');
  assert.equal(options.redirect,'error');
  if(!options.method)return Response.json({module:'TCMS3',version:1,configured:true});
  if(swap)sid='b';
  return Response.json({result:{module:'TCMS3',state,dashboardRole,permissions:['farm.points.read','farm.access.review']}});
 };
 for(state of ['pending','rejected','revoked','suspended'])assert.equal((await farm.access(client,ctx)).is_admin,false);
 state='approved';
 assert((await farm.access(client,ctx)).is_admin);
 await assert.rejects(farm.call(client,{...ctx,user_id:'other'},'points.read'));
 let click,opened,receive;
 child.location={replace:url=>opened=url};
 global.window={open:()=>child,addEventListener:(name,fn)=>{if(name==='message')receive=fn},removeEventListener:()=>{}};
 client.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 farm.bind({addEventListener:(_,fn)=>click=fn},client,ctx,()=>true);
 await click();
 child.closed=true;
 assert.equal(opened,'https://framycb-008991.github.io/FARM_SYSTEM/');
 assert.equal(typeof receive,'function');
 child.postMessage=()=>{};
 for(const [current,role,route] of [['approved','farm_technician','dashboard/'],['approved','reader',''],['pending','administrator',''],['revoked','administrator','']]){
  state=current;dashboardRole=role;child.closed=false;opened=null;
  await click();child.closed=true;
  assert.equal(opened,'https://framycb-008991.github.io/FARM_SYSTEM/'+route);
 }
 const baseFetch=global.fetch; let sent=0;
 global.fetch=async(url,opts)=>{
  if(opts.body&&JSON.parse(opts.body).operation==='access.request'){sent++;state='pending'}
  return baseFetch(url,opts)
 };
 ctx.module_eligibility={farm:true};let explicit=false;
 client.rpc=async name=>{assert.equal(name,'my_farm_assignment');return {data:explicit}};
 state='none';await farm.access(client,ctx);assert.equal(sent,0);
 explicit=true;assert.equal((await farm.access(client,ctx)).status,'pending');
 for(state of ['pending','approved','rejected','revoked','suspended'])await farm.access(client,ctx);
 assert.equal(sent,1);
 swap=true;
 await assert.rejects(farm.call(client,ctx,'points.read'));
 console.log('PASS Farm origin, window, roles and changed sessions');
})().catch(e=>{console.error(e);process.exitCode=1});
