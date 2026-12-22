const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../js/education-launch.js','utf8').replace(/^import .*$/gm,'');
const origin='https://11244041-ux.github.io';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function run(role,direct=true){
 const events={},messages=[],calls=[],nodes={};
 const peer={focus(){},postMessage(m,target){assert.equal(target,origin);messages.push(m)}};
 const window={opener:peer,addEventListener(k,f){events[k]=f}};
 window.top=window;
 const auth={getSession:async()=>({data:{session:role==='signed-out'?null:{user:{id:'test'}}}}),onAuthStateChange(f){events.auth=f}};
 const access={allowed:role!=='none',roles:[role]};
 const document={querySelector:s=>nodes[s]??={hidden:true,contentWindow:peer}};
 vm.runInNewContext(source,{window,document,location:{search:direct?'?entry=education-admin':'',origin:'https://fernandocossa-bot.github.io'},URL,URLSearchParams,
 SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'',createClient:()=>({auth}),setInterval(){},clearInterval(){},
 async educationRequest(c,name){if(!name)return access;calls.push(name);return []}});
 await tick();
 const send=(source=peer,from=origin)=>events.message({source,origin:from,data:{id:'1',channel:'tcms-education-v1',method:'rpc',name:'education_portal_directory'}});
 return {access,calls,send,nodes,events,messages};
}
(async()=>{
 for(const role of ['teacher','staff','none','signed-out','top_management']){
  const x=await run(role);await x.send();assert.equal(x.calls.length,0);assert(!x.messages.some(m=>m.control==='ready'));
 }
 const normal=await run('teacher',false);assert.equal(normal.nodes['#module-frame'].hidden,false);
 const admin=await run('administrator');assert.equal(admin.messages[0].control,'ready');
 await admin.send({});await admin.send(undefined,'https://invalid.example');assert.equal(admin.calls.length,0);
 await admin.send();assert.deepEqual(admin.calls,['education_portal_directory']);
 admin.access.roles=['teacher'];await admin.send();assert.equal(admin.calls.length,1);assert.equal(admin.messages.at(-1).control,'disconnect');
 const switched=await run('administrator');switched.events.auth('SIGNED_IN',{user:{id:'other'}});await switched.send();assert.equal(switched.calls.length,0);
 console.log('PASS: Education direct administrator, normal frame, denial, origin, source, revocation and account change');
})().catch(e=>{console.error(e);process.exitCode=1});
