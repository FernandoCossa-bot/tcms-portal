import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=20261130-permissions1';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import {procurementRequest} from './procurement.js?v=scope30';

const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const destination='https://adrianochivulele01.github.io/item-movement-system/procurementV01/?tcms=1';
const origin=new URL(destination).origin,channel='tcms-procurement-v01';
const status=document.querySelector('#launch-status'),frame=document.querySelector('#module-frame');
const signIn=document.querySelector('#launch-sign-in'),logout=document.querySelector('#purchase-logout');
let child=null,user=null,inflight=0,closed=false;
function stop(message='Portal session ended.'){
 closed=true;
 child?.postMessage({channel,event:'session-ended'},origin);
 child=null;frame.hidden=true;frame.src='about:blank';
 status.textContent=message;signIn.hidden=false;logout.hidden=true;
}
async function headerSession(account){
 const {data,error}=await client.rpc('core_my_module_header');
 if(error||!data||data.id!==account.id)throw Object.assign(Error('Portal profile unavailable. Reopen the module.'),{denied:true});
 const {display_name,position,portal_role}=data;
 return {user:{id:account.id,email:account.email,display_name,position,portal_role}};
}
window.addEventListener('message',async e=>{
 if(!child||e.source!==child||e.origin!==origin||e.data?.channel!==channel||typeof e.data.id!=='string'||e.data.id.length>100)return;
 const id=e.data.id;
 const reply=body=>{if(child===e.source&&!closed)child.postMessage({channel,id,...body},origin);};
 if(inflight>=12)return reply({error:'Too many operations. Retry shortly.'});
 inflight++;
 try{
  let data;
  if(e.data.method==='session'){
   const current=await procurementRequest(client,'context',{},user.id);
   if(!current.allowed)throw Object.assign(Error('Procurement access is not assigned.'),{denied:true});
   data=await headerSession(user);
  }else{
   const p=e.data.params?.args;
   if(e.data.method!=='rpc'||e.data.params?.name!=='procurement_api'||typeof p?.p_operation!=='string')throw Error('Unsupported Procurement operation.');
   data=await procurementRequest(client,p.p_operation,p.p_payload||{},user.id);
  }
  reply({data});
 }catch(error){
  reply({error:error.message,denied:error.denied===true});
  if(error.expired||error.denied&&!('expired' in error))stop();
 }finally{inflight--;}
});
client.auth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'||(user&&session?.user.id!==user.id))stop();
});
logout.onclick=async()=>{
 const {error}=await client.auth.signOut({scope:'local'});
 if(error)status.textContent='Sign-out could not be confirmed. Please try again.';
 else location.replace('./index.html');
};
window.addEventListener('pagehide',()=>stop());
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
async function start(){
 try{
  const {data:{session}}=await client.auth.getSession();
  if(!session)return stop('Sign in to the Portal first.');
  user=session.user;
  const context=await procurementRequest(client,'context',{},user.id);
  if(closed)return;
  if(!context.allowed){
   const {data}=await client.rpc('workspace_status',{p_target:user.id});
   const label=({pending:'Pending module approval',rejected:'Rejected by module',revoked:'Revoked by module'})[data?.procurement]||'Access not assigned';
   return stop(globalThis.TCMSI18n?.t(label)||label);
  }
  child=frame.contentWindow;frame.src=destination;frame.hidden=false;logout.hidden=false;
  status.textContent='Procurement';
 }catch(error){stop(error.denied?'Portal access is not available.':'Service unavailable');}
}
start();
