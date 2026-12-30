import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=20261130-permissions1';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import {nativeLogisticsRpc} from './logistics-native-rpc.js?v=20261210-warehouse1';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const endpoint='https://nxrgqzeoylialaiplfxp.supabase.co/functions/v1/portal-bridge';
const destination='https://adrianochivulele01.github.io/item-movement-system/?tcms=1';
const origin=new URL(destination).origin,channel='tcms-item-movement-v1';
const status=document.querySelector('#launch-status'),frame=document.querySelector('#module-frame');
let child=null,inflight=0,boundUser=null;
let ended=false;
function stop(){
 ended=true;
 child?.postMessage({channel,event:'session-ended'},origin);
 child=null;frame.hidden=true;frame.src='about:blank';
 document.querySelector('#launch-shell').hidden=false;
 document.querySelector('#launch-sign-in').hidden=false;
 status.textContent='Portal session ended.';
}
client.auth.onAuthStateChange((event,s)=>{
 if(event==='SIGNED_OUT'||(boundUser&&s?.user.id!==boundUser))stop();
});
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
async function identity(){
 const {data:{session},error}=await client.auth.getSession();if(error||!session){const signIn=document.querySelector('#launch-sign-in');if(signIn)signIn.hidden=false;const e=Error('Sign in to the Portal first.');e.denied=true;throw e;}
 if(boundUser&&boundUser!==session.user.id){const e=Error('Portal account changed. Reopen the module from the homepage.');e.denied=true;throw e;}
 boundUser=session.user.id;
 const {data:c,error:e}=await client.rpc('core_get_my_context');
 if(c?.module_eligibility?.warehouse===false||e||c?.user_id!==session.user.id||c.can_enter!==true){const error=Error('Portal access is not available.');error.denied=true;throw error;}
 return session;
}
async function request(action,payload={}){
 const session=await identity();
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,payload}),cache:'no-store'});
 const result=await response.json();if(!response.ok){const error=Error(result.error||'Module access refused.');error.denied=response.status===401||response.status===403;throw error;}return result.data;
}
async function headerSession(account){
 const {data,error}=await client.rpc('core_my_module_header');
 if(error||!data||data.id!==account.id)throw Object.assign(Error('Portal profile unavailable. Reopen the module.'),{denied:true});
 const {display_name,position,portal_role}=data;
 return {user:{id:account.id,email:account.email,display_name,position,portal_role}};
}
window.addEventListener('message',async e=>{
 if(!child||e.source!==child||e.origin!==origin||e.data?.channel!==channel||typeof e.data.id!=='string'||e.data.id.length>100)return;
 const id=e.data.id;if(inflight>=12){child.postMessage({channel,id,error:'Too many operations. Retry shortly.'},origin);return;}
 inflight++;
 try{
  let data;if(e.data.method==='session'){const s=await identity();const a=await request('access');if(!a.allowed)throw Error('Inventory access is not assigned.');data=await headerSession(s.user);}
  else if(e.data.method==='rpc')data=await nativeLogisticsRpc(request,e.data.params?.name,e.data.params?.args);
  else throw Error('Unsupported request.');
  if(child===e.source)child.postMessage({channel,id,data},origin);
 }catch(error){if(child!==e.source)return;child.postMessage({channel,id,error:error.message,denied:error.denied===true},origin);status.textContent=error.message;}
 finally{inflight--;}
});
async function start(){
 try{
  const a=await request('access');
  if(!a.allowed)throw Error('Inventory access is not assigned. Request access from the homepage.');
  if(ended)return;
  child=frame.contentWindow;
  frame.src=destination;
  frame.hidden=false;
  document.querySelector('#launch-shell').hidden=true;
 }catch(e){status.textContent=e.message;}
}
start();