import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=20261130-permissions1';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import {educationRequest} from './education-request.js?v=20261209-delivery1';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const destination=new URL('https://11244041-ux.github.io/Education-attendance-system./');
destination.searchParams.set('tcms','1');destination.searchParams.set('portal_origin',location.origin);
const channel='tcms-education-v1',origin=destination.origin;
const frame=document.querySelector('#module-frame'),shell=document.querySelector('#launch-shell'),status=document.querySelector('#launch-status');
const direct=new URLSearchParams(location.search).get('entry')==='education-admin';
const peer=direct?window.opener:null;
let userId=null,inflight=0,closed=false,connected=false;
const isAdmin=a=>a?.allowed===true&&Array.isArray(a.roles)&&a.roles.includes('administrator');
function close(message){
 closed=true;
 if(direct)peer?.postMessage({channel,control:'disconnect'},origin);
 frame.hidden=true;frame.src='about:blank';shell.hidden=false;status.textContent=message;
}
async function identity(){
 const {data:{session},error}=await client.auth.getSession();
 if(error||!session||userId&&session.user.id!==userId)throw Error('Sign in to the Portal first.');
 userId=session.user.id;return session;
}
window.addEventListener('message',async event=>{
 if(closed||!event.source||event.source!==(direct?peer:frame.contentWindow)||event.origin!==origin||event.data?.channel!==channel||typeof event.data.id!=='string'||event.data.id.length>100)return;
 if(direct&&!connected)return;
 const id=event.data.id;
 if(inflight>=12){event.source.postMessage({channel,id,error:'Too many requests. Try again.'},origin);return;}
 inflight++;
 try{
  await identity();let data;
  if(direct&&event.data.method==='rpc'){
   const access=await educationRequest(client);
   if(!isAdmin(access))return close('Education administrator access required.');
   await identity();
   if(closed)return;
  }
  if(event.data.method==='rpc')data=await educationRequest(client,event.data.name,event.data.args||{});
  else if(event.data.method==='sign_out'){
   const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;
   close('Signed out.');location.replace('./index.html');return;
  }else throw Error('Unsupported operation.');
  if(!closed)event.source.postMessage({channel,id,data},origin);
 }catch(error){
  event.source.postMessage({channel,id,error:error.message,status:error.status},origin);
  if(error.status===401||error.status===403)close(error.message);
 }finally{inflight--;}
});
client.auth.onAuthStateChange((event,session)=>{if(userId&&(!session||session.user.id!==userId))close('Portal session changed. Reopen Education.');});
async function start(){try{
 await identity();const access=await educationRequest(client);
 if(!access?.allowed){status.textContent='Education access has not been approved. Ask your Education administrator for a role.';document.querySelector('#education-reference').textContent=access?.identity_id?'Education identity ID: '+access.identity_id:'';return;}
 if(direct){
  if(!peer||window!==window.top||!isAdmin(access))return close('Open this connection from Education with an administrator account.');
  if(closed)return;
  status.textContent='Connected. Keep this window open and return to Education to manage your module.';
  connected=true;
  peer.postMessage({channel,control:'ready'},origin);
  try{peer.focus();}catch{}
  return;
 }
 frame.src=destination.href;frame.hidden=false;shell.hidden=true;
}catch(error){status.textContent=error.message;document.querySelector('#launch-sign-in').hidden=false;}}
const heartbeat=setInterval(async()=>{
 if(closed||(direct?!connected:frame.hidden))return;
 if(direct&&peer.closed)return close('Education closed.');
 try{await identity();const access=await educationRequest(client);
  if(!access?.allowed||(direct&&!isAdmin(access)))close('Education access has been revoked.');
 }catch{close('Unable to verify Education access. Reopen from the Portal.');}
},30000);
window.addEventListener('pagehide',()=>{clearInterval(heartbeat);if(direct)close('Disconnected.');});
start();
