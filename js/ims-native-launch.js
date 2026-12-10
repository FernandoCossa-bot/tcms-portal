import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js';
import {createIMSAdapter} from './ims-native-adapter.js?v=20261210-ims2';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const status=document.querySelector('#portal-status');
let actor=null,closed=false;
function stop(message){closed=true;document.body.classList.remove('portal-ready');status.textContent=message;status.hidden=false;}
async function request(action,payload={}) {
 if(closed)throw Error('Reopen IMS from the Portal.');
 const {data:{session}}=await client.auth.getSession();
 if(!session||actor&&session.user.id!==actor){stop('Sign in to the Portal to continue.');throw Error('Portal session changed.');}
 actor=session.user.id;
 const response=await fetch('https://dstzkaygqvxhzmefirdr.supabase.co/functions/v1/portal-bridge',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({action,payload}),cache:'no-store',signal:AbortSignal.timeout(30000)});
 const body=await response.json();
 if(!response.ok){if(response.status===401)stop('Portal session expired.');throw Error(body.error||'IMS operation refused.');}
 return body.data;
}
async function load(file){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='./modules/ims/'+file+'?v=20261210-ims2';s.onload=resolve;s.onerror=()=>reject(Error('Unable to load IMS. Refresh to retry.'));document.body.append(s);});}
try {
 const {data:{session}}=await client.auth.getSession();
 if(!session){location.replace('./index.html');}else {
  actor=session.user.id;const access=await request('access');
  const {data:profile}=await client.rpc('core_get_my_context');
  if(!access?.allowed){stop('IMS access requires approval from the module administrator. Return to the Portal to check your request.');}
  else {
   const listeners=[];
   const auth={getSession:async()=>({data:{session:{user:session.user}}}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}};},signOut:async()=>{const r=await client.auth.signOut({scope:'local'});if(!r.error)location.replace('./index.html');return r;}};
   const language=localStorage.getItem('tcms-language');if(language)localStorage.setItem('language',language==='zh-Hant'?'zh':language);
   window.tcmsIMSClient=createIMSAdapter(request,auth,{...session.user,display_name:profile?.display_name});
   for(const f of ['translations.js','icons.js','app.js','activities.js','ims.js'])await load(f);
   listeners.forEach(fn=>fn('INITIAL_SESSION',{user:session.user}));
   status.hidden=true;document.body.classList.add('portal-ready');
  }
 }
}catch(e){stop(e.message);}
client.auth.onAuthStateChange((event,session)=>{if(actor&&(!session||session.user.id!==actor))stop('Portal session changed. Return to the Portal.');});
const heartbeat=setInterval(async()=>{if(closed)return;try{const a=await request('access');if(!a?.allowed)stop('IMS access was revoked. Return to the Portal.');}catch{stop('Unable to verify access. Reopen IMS from the Portal.');}},30000);
window.addEventListener('pagehide',()=>clearInterval(heartbeat));
