const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=fs.readFileSync('js/ims-native-launch.js','utf8').replace(/^import .*$/gm,'');
async function run(allowed){
 let session={user:{id:'a'},access_token:'sample'},config,change,auth,off=0,lang;
 const window={addEventListener(){},IMSChat:{mount:c=>{config=c;return true},unmount:()=>off++,setLanguage:l=>lang=l}};
 const document={querySelector:()=>({}),documentElement:{lang:'pt-MZ'},createElement:()=>({}),body:{append:s=>s.onload(),classList:{add(){},remove(){}}}};
 const client={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:f=>auth=f},rpc:async()=>({data:{}})};
 await vm.runInNewContext('(async()=>{'+src+'})()',{
  window,document,createClient:()=>client,createIMSAdapter:()=>({}),SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'',
  fetch:async()=>Response.json({data:{allowed}}),Response,AbortSignal,setInterval:()=>0,localStorage:{getItem:()=>null},
  MutationObserver:class{constructor(fn){change=fn}observe(){}disconnect(){}}
 });
 await new Promise(r=>setImmediate(r));
 if(!allowed)return assert.equal(config,undefined);
 assert.equal(config.source,'portal');assert.equal(config.lang,'pt');assert.equal(await config.getToken(),'sample');
 for(const code of ['zh-Hant','en']){document.documentElement.lang=code;change();assert.equal(lang,code.split('-')[0])}
 session={user:{id:'b'},access_token:'other'};assert.equal(await config.getToken(),undefined);
 auth('SIGNED_OUT',null);assert(off>0);assert.equal(await config.getToken(),undefined);
}
(async()=>{await run(false);await run(true);console.log('PASS IMS assistant eligibility, languages, session change and logout')})().catch(e=>{console.error(e);process.exitCode=1});
