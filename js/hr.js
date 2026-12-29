import {node,field,rawNode} from './modules.js?v=20261130-permissions1';
let epoch=0,root,finishRestored,detach;
export function clearHR(){detach?.();detach=null;epoch++;finishRestored=null;root?.replaceChildren();}
const draftKey='tcms:hr-create';
const draftFields=['name','email','department','position'];
function draftScope(session){
 // Only a cache discriminator. The Portal checks authorization before rendering HR.
 try{
  const part=session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  const {session_id}=JSON.parse(atob(part));
  if(session_id)return session.user.id+':'+session_id;
 }catch{}
 return null;
}
export async function showHR(client,session){
 clearHR(); root=document.querySelector('#hr-content'); const current=epoch;
 const status=node('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const form=node('form');form.id='hr-create';
 form.append(node('h2','Create an account'),node('p','Check the email carefully. TCMS will email the temporary password to this address. The employee must change it at first sign-in.'));
 field(form,'name','Full name',{required:true,minLength:2,maxLength:120});
 field(form,'email','Work email',{type:'email',required:true,maxLength:254});
 field(form,'department','Department',{required:true,maxLength:120});
 field(form,'position','Position',{required:true,maxLength:120});
 const password=field(form,'password','Temporary password (12–128 characters)',{type:'password',required:true,minLength:12,maxLength:128});password.autocomplete='new-password';
 const confirm=field(form,'confirm','Confirm temporary password',{type:'password',required:true,minLength:12,maxLength:128});confirm.autocomplete='new-password';
 const save=node('button','Create account');save.type='submit';form.append(save);
 const list=node('div'), controls=node('div'), back=node('button','Previous'),next=node('button','Next'),refresh=node('button','Refresh directory');
 controls.append(back,next,refresh);root.append(form,status,node('h2','Employee directory'),controls,list);
 let offset=0,busy=false,requestId=crypto.randomUUID(),fingerprint='';
 const scope=draftScope(session);
 const hint=node('p','Drafts are saved in this browser for 24 hours while signed in. Passwords are excluded.');
 hint.setAttribute('role','status');
 const discard=node('button','Discard draft');discard.type='button';discard.className='hr-discard';
 form.append(discard);form.prepend(hint);
 const lifetime=24*60*60*1000;
 let storage;
 try{storage=globalThis.localStorage;storage.getItem(draftKey);}catch{storage=globalThis.sessionStorage;}
 let snapshot='';
 const valuesNow=()=>Object.fromEntries(draftFields.map(k=>[k,form.elements[k].value]));
 form.addEventListener('reset',()=>{snapshot=JSON.stringify(Object.fromEntries(draftFields.map(k=>[k,''])));});
 function forget(){
  try{storage.removeItem(draftKey);sessionStorage.removeItem(draftKey);}catch{}
 }
 function storeDraft(){
  if(!scope||current!==epoch)return;
  const values=valuesNow();
  snapshot=JSON.stringify(values);
  if(!Object.values(values).some(Boolean)){forget();return;}
  try{
   storage.setItem(draftKey,JSON.stringify({scope,values,requestId,until:Date.now()+lifetime}));
   hint.textContent=storage===globalThis.localStorage?'Draft saved in this browser. Passwords are excluded.':'Employee details saved in this tab. Passwords are never saved.';
  }catch{hint.textContent='Draft storage unavailable. Keep this page open.';}
 }
 function restore(draft){
  if(scope&&draft?.scope===scope&&draft.until>Date.now()&&draftFields.every(k=>typeof draft.values?.[k]==='string')){
   for(const k of draftFields)form.elements[k].value=draft.values[k];
   password.value='';confirm.value='';
   requestId=draft.requestId||requestId;
   fingerprint=JSON.stringify(Object.fromEntries(['email','name','department','position'].map(k=>[k,draft.values[k].trim()])));
   hint.textContent='Draft restored. Enter the temporary password again.';
  }else{
   form.reset();requestId=crypto.randomUUID();fingerprint='';
   if(draft)forget();
  }
  snapshot=JSON.stringify(valuesNow());
 }
 try{
  let saved=storage.getItem(draftKey);
  if(storage!==globalThis.sessionStorage){
   const legacy=sessionStorage.getItem(draftKey);
   if(!saved&&legacy){
    const old=JSON.parse(legacy);
    if(old.scope===scope){
     saved=JSON.stringify({...old,until:Date.now()+lifetime});
     storage.setItem(draftKey,saved);
    }
   }
   sessionStorage.removeItem(draftKey);
  }
  restore(JSON.parse(saved));
 }catch{forget();hint.textContent='Draft storage unavailable. Keep this page open.';}
 if(!scope)hint.textContent='Draft storage unavailable. Keep this page open.';
 finishRestored=id=>{
  if(id!==requestId)return;
  form.reset();requestId=crypto.randomUUID();fingerprint='';
  hint.textContent='Account created.';
 };
 function capture(){
  if(!busy&&current===epoch&&JSON.stringify(valuesNow())!==snapshot){
   requestId=crypto.randomUUID();fingerprint='';storeDraft();
  }
 }
 function sync(e){
  if(e.key!==draftKey||busy||current!==epoch||e.storageArea!==storage)return;
  try{
   const draft=JSON.parse(storage.getItem(draftKey));
   if(draft&&draft.scope!==scope)return;
   if(draft?.requestId===requestId)return;
   restore(draft);
   if(!draft)hint.textContent='';
  }catch{}
 }
 form.addEventListener('input',capture);
 form.addEventListener('change',capture);
 globalThis.addEventListener?.('storage',sync);
 globalThis.addEventListener?.('blur',capture);
 detach=()=>{
  globalThis.removeEventListener?.('storage',sync);
  globalThis.removeEventListener?.('blur',capture);
  capture();
 };
 discard.addEventListener('click',()=>{
  if(busy||current!==epoch)return;
  forget();form.reset();requestId=crypto.randomUUID();fingerprint='';
  hint.textContent='Draft discarded.';status.textContent='';
 });
 const message=error=>error?.code==='23505'?'Email already in use.':error?.code==='22023'?'Check the email and phone number.':error?.code==='42501'?'HR access is no longer available. Select Check access.':error?.code==='40001'?'This record changed. Refresh before editing.':'The operation could not be confirmed. Refresh before retrying.';
 async function load(){
  back.disabled=next.disabled=refresh.disabled=true;list.replaceChildren();
  const {data,error}=await client.rpc('core_hr_directory',{p_offset:offset});
  if(current!==epoch)return;
  if(error || !Array.isArray(data)){status.textContent=message(error);refresh.disabled=false;return;}
  for(const employee of data.slice(0,20)){
   const card=node('article');card.append(rawNode('h3',employee.display_name || employee.email),rawNode('p',employee.email),node('p',{key:'Account: {status}',values:{status:employee.account_status},labels:['status']}));globalThis.TCMSFind?.person(card,employee);list.append(card);
   if(employee.protected){card.append(rawNode('p',`${employee.department || '—'} · ${employee.position || '—'}`),node('p','Protected administrative account.'));continue;}
   const edit=node('form');edit.id=`employee-${employee.user_id}`;
   field(edit,'name','Full name',{value:employee.display_name,required:true,minLength:2,maxLength:120});
   field(edit,'department','Department',{value:employee.department,required:true,maxLength:120});
   field(edit,'position','Position',{value:employee.position,required:true,maxLength:120});
   field(edit,'email','New login email (employee confirmation required)',{type:'email',value:employee.proposed_email||employee.email,required:true,maxLength:254});
   if(employee.proposed_email) edit.append(node('p','Email change pending. The current login is shown above.'));
   field(edit,'phone','Phone number',{type:'tel',value:employee.phone||'',maxLength:30});
   field(edit,'location','Work location',{value:employee.work_location||'',maxLength:120});
   field(edit,'employment','Employment status',{choices:[['','Unspecified'],['active','Employed'],['on_leave','On leave'],['inactive','Inactive employee'],['ended','Employment ended']],value:employee.employment_status||''});
   edit.append(node('p','Employment status does not change Portal access.'));
   const update=node('button','Save employee details');update.type='submit';edit.append(update);card.append(edit);
   edit.addEventListener('submit',async e=>{e.preventDefault();if(busy||current!==epoch)return;busy=true;update.disabled=true;
    try {const {data,error}=await client.rpc('core_hr_edit_v2',{p_email:edit.elements.email.value.trim(),p_previous_email:employee.email,p_phone:edit.elements.phone.value.trim(),p_location:edit.elements.location.value.trim(),p_status:edit.elements.employment.value,p_user_id:employee.user_id,p_name:edit.elements.name.value.trim(),p_department:edit.elements.department.value.trim(),p_position:edit.elements.position.value.trim(),p_version:employee.version});
     if(current!==epoch)return;if(error||data?.saved!==true)throw error;await load();status.textContent=data.pending?'Saved. The employee must confirm the address on the Portal homepage.':'Employee details saved.';
    }catch(error){if(current===epoch)status.textContent=message(error);}finally{busy=false;if(current===epoch)update.disabled=false;}
   });
  }
  globalThis.TCMSFind?.register(list,data,offset,()=>current===epoch,
   async start=>(await client.rpc('core_hr_directory',{p_offset:start})).data,
   async start=>{if(!busy&&current===epoch){offset=start;await load()}});
  back.disabled=offset===0;next.disabled=data.length<=20;refresh.disabled=false;
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||current!==epoch)return;
  if(password.value!==confirm.value){status.textContent='The temporary passwords do not match.';return;}
  const details={email:form.elements.email.value.trim(),name:form.elements.name.value.trim(),department:form.elements.department.value.trim(),position:form.elements.position.value.trim()};
  const nextFingerprint=JSON.stringify(details);if(nextFingerprint!==fingerprint){requestId=crypto.randomUUID();fingerprint=nextFingerprint;}
  storeDraft();busy=true;save.disabled=discard.disabled=true;status.textContent='Creating account…';
  try{
   const {data,error}=await client.functions.invoke('hr-create-account',{body:{...details,id:requestId,password:password.value}});
   if(!error&&data?.created===true){
    try{
     const saved=JSON.parse(storage.getItem(draftKey));
     if(saved?.scope===scope&&saved.requestId===requestId){
      forget();
      if(current!==epoch)finishRestored?.(requestId);
     }
    }catch{}
   }
   if(current!==epoch)return;
   if(error||data?.created!==true)throw error;
   form.reset();hint.textContent='';requestId=crypto.randomUUID();fingerprint='';offset=0;await load();
   status.textContent=data.welcome==='accepted'?'Account created. The mail server accepted the welcome email. No module access was granted.':
    data.welcome==='unconfigured'?'Account created. Welcome email is not configured. Give the employee the temporary password privately.':
    data.welcome==='failed'?'Account created. Email delivery could not be confirmed. Ask the employee to use Forgot password if needed.':'Account already created. No new email was sent. Use Forgot password if needed.';
  }catch(error){if(current===epoch)status.textContent='Creation could not be confirmed. Refresh the directory before retrying. Check the email and your permissions.';}
  finally{busy=false;if(current===epoch){save.disabled=discard.disabled=false;password.value='';confirm.value='';}}
 });
 back.addEventListener('click',()=>{if(!busy){offset=Math.max(0,offset-20);void load();}});
 next.addEventListener('click',()=>{if(!busy){offset+=20;void load();}});
 refresh.addEventListener('click',()=>{if(!busy)void load();});
 await load();
}
