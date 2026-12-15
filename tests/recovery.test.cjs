const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const {startRecovery,sendReset,resetFailure}=await import('data:text/javascript;base64,'+fs.readFileSync('js/recovery.js').toString('base64'));
 assert.match(resetFailure({status:429,code:'over_email_send_rate_limit'}),/hourly/);
 assert.match(resetFailure({code:'email_address_not_authorized'}),/administrator/);
 assert.match(resetFailure({status:429}),/minutes/);
 const nodes={},get=k=>nodes[k]??={hidden:true,querySelector:()=>get(k+'btn'),reset(){}};
 global.document={querySelector:get};
 global.history={replaceState(a,b,url){assert.equal(url,'./index.html?recover')}};
 let updates=0,logout=false;
 const auth={
   resetPasswordForEmail:async(mail,{redirectTo})=>{assert.equal(mail,'test@example.invalid');assert.equal(redirectTo,'https://fernandocossa-bot.github.io/tcms-portal/index.html');return {}},
   setSession:async()=>({}),getUser:async()=>({data:{user:{email:'test@example.invalid'}}}),
   updateUser:async()=>{updates++;return {}},signOut:async({scope})=>{logout=scope;return {}}
 };
 const lib={createClient(a,b,opts){assert.equal(opts.auth.persistSession,false);return {auth}}};
 const event={preventDefault(){}};
 global.location={hash:''};
 await startRecovery(lib,{});
 get('#reset-email').value=' test@example.invalid ';
 await get('#request-reset').onsubmit(event);
 assert.match(get('#auth-status').textContent,/eligible/);
 await assert.rejects(sendReset({auth:{resetPasswordForEmail:async()=>({error:Error()})}},'a'));
 location.hash='#error=access_denied';
 await startRecovery(lib,{});
 assert.equal(get('#finish-reset').hidden,true);
 assert.match(get('#auth-status').textContent,/expired.*newest/);
 location.hash='#access_token=test&refresh_token=test&type=recovery';
 await startRecovery(lib,{});
 const submit=get('#finish-reset').onsubmit;
 get('#new-pass').value='short';get('#repeat-pass').value='short';await submit(event);
 get('#new-pass').value='synthetic only';await submit(event);assert.equal(updates,0);
 get('#repeat-pass').value=get('#new-pass').value;await submit(event);
 assert.equal(updates,1);assert.equal(logout,'global');assert.equal(get('#finish-reset').hidden,true);
 console.log('PASS recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
