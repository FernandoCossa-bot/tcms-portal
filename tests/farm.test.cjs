const assert=require('node:assert/strict');
(async()=>{
 const {farm,validRequest}=await import('../js/farm.js');
 const child={},event={source:child,origin:'https://mecuzi-digital-farm.hushedwasp32768.chatgpt.site',data:{type:'tcms.module.request',module:'TCMS3',version:1,id:crypto.randomUUID(),operation:'points.read'}};
 assert(validRequest(event,child));
 assert(!validRequest(event,{}));
 assert(!validRequest({...event,origin:'https://example.org'},child));
 assert(!validRequest({...event,data:{...event.data,operation:'access.decide'}},child));
 let sid='a',state='pending',swap=false;
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'me'},access_token:'a.'+Buffer.from(JSON.stringify({session_id:sid})).toString('base64url')+'.b'}}})}};
 const ctx={user_id:'me',can_enter:true};
 global.fetch=async(url,options)=>{
  assert.equal(options.redirect,'error');
  if(!options.method)return Response.json({module:'TCMS3',version:1,configured:true});
  if(swap)sid='b';
  return Response.json({result:{module:'TCMS3',state,permissions:['farm.points.read','farm.access.review']}});
 };
 for(state of ['pending','rejected','revoked','suspended'])assert.equal((await farm.access(client,ctx)).is_admin,false);
 state='approved';
 assert((await farm.access(client,ctx)).is_admin);
 await assert.rejects(farm.call(client,{...ctx,user_id:'other'},'points.read'));
 swap=true;
 await assert.rejects(farm.call(client,ctx,'points.read'));
 console.log('PASS Farm origin, window, roles and changed sessions');
})().catch(e=>{console.error(e);process.exitCode=1});
