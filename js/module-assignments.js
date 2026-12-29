import {assignedPeople,node,rawNode,errorText} from './modules.js?v=review35';
const deliveryEndpoints={foundation:'dstzkaygqvxhzmefirdr',education:'stzxapveaocuzbidpfng',warehouse:'nxrgqzeoylialaiplfxp'};
async function deliverAssignments(client,userId,modules){
 const {data:{session},error}=await client.auth.getSession();
 if(error||!session)throw Error('Sign in required');
 let queue={};
 if(modules.some(code=>code==='transport'||code==='procurement')){
  try{const r=await client.rpc('workspace_status',{p_target:userId});if(!r.error&&r.data)queue=r.data;}catch{}
 }
 return Promise.all(modules.map(async code=>{
  if(code==='transport'||code==='procurement')return {code,status:deliveryLabel(queue[code])};
  if(code==='farm')return {code,status:'Listed for Farm review. The manager assigns the role and production points.'};
  if(!deliveryEndpoints[code])return {code,status:'Integration pending'};
  try{const response=await fetch(`https://${deliveryEndpoints[code]}.supabase.co/functions/v1/portal-assignment`,{method:'POST',keepalive:true,redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({user_id:userId}),signal:AbortSignal.timeout(20000)});
   const result=await response.json();if(!response.ok||result.data?.delivered!==true)throw Error('Unconfirmed delivery');
   return {code,status:code==='education'&&result.data.status==='pending'?'Check requests and roles in Education.':deliveryLabel(result.data.status)};
  }catch{return {code,status:'Delivery not confirmed. Retry.'};}
 }));
}
function deliveryLabel(status){return ({approved:'Approved by module',pending:'Pending module approval',rejected:'Rejected by module',revoked:'Revoked by module'})[status]||'Delivery not confirmed. Retry.';}
const catalog=[['foundation','Information Management System'],['education','Education & Vocational Training'],['farm','Farm Management'],['transport','Transportation'],['warehouse','Item Movement (Warehouse)'],['procurement','Procurement']];
let currentBatch;
export async function renderAssignments(root,client,active,owner){
 if(!owner||currentBatch?.owner!==owner)currentBatch={owner,drafts:new Map(),issues:new Map(),deliveries:new Map()};
 const {drafts,issues,deliveries}=currentBatch;
 let offset=0,busy=false,revision=0;
 const t=key=>globalThis.TCMSI18n.t(key);
 let summary='';
 async function persist(item,live){
  const {id,modules,version,email}=item;
  const {data,error}=await client.rpc('core_module_assignments',{p_user_id:id,p_modules:modules,p_expected_version:version});
  if(error||data?.saved!==true)throw error||Error('Unconfirmed save');
  drafts.delete(id);issues.delete(id);
  let results;
  try{results=await deliverAssignments(client,id,modules);}
  catch{results=modules.map(code=>({code,status:'Delivery not confirmed. Retry.'}));}
  deliveries.set(id,results);
  if(results.some(x=>x.status==='Delivery not confirmed. Retry.'))issues.set(id,[email,'Delivery not confirmed. Retry.']);
 }
 async function draw(){
  const rev=++revision,live=()=>active()&&rev===revision;
  root.replaceChildren();
  root.append(node('h2','Assign modules'));
  const bar=node('div'),count=node('strong'),all=node('button','Save all & send requests'),discard=node('button','Discard changes');
  bar.className='assignment-batch';all.type=discard.type='button';
  count.setAttribute('aria-live','polite');bar.append(count,discard,all);root.append(bar);

  function update(){
   count.textContent=t('Accounts with changes')+' · '+drafts.size;
   all.disabled=discard.disabled=!drafts.size;
  }
  update();
  if(summary)root.append(node('p',summary));
  for(const [email,reason] of issues.values()){
   const line=node('p');line.append(rawNode('strong',email),node('span',' — '),node('span',reason));root.append(line);
  }
  discard.addEventListener('click',()=>{
   if(!busy&&live()&&window.confirm(t('Discard all unsaved selections?'))){
    for(const id of drafts.keys())issues.delete(id);
    drafts.clear();summary='';void draw();
   }
  });
  all.addEventListener('click',async()=>{
   if(busy||!live()||!drafts.size)return;
   const items=[...drafts.values()];
   const review=items.map(x=>x.email+' → '+(x.modules.map(c=>t(catalog.find(m=>m[0]===c)[1])).join(', ')||t('No modules'))).join('\n');
   if(!window.confirm(t('Save these module lists and send requests?')+'\n\n'+review))return;
   busy=true;bar.inert=true;root.inert=true;
   let saved=0;
   try{
    for(const [index,item] of items.entries()){
     if(!live())return;
     count.textContent=t('Saving')+' · '+(index+1)+' / '+items.length;
     try{await persist(item,live);saved++;}
     catch{issues.set(item.id,[item.email,'Save not confirmed. Review this account.']);}
    }
    summary=t('Accounts saved')+' · '+saved+' / '+items.length;
   }finally{root.inert=false;busy=false;if(live())await draw();}
  });
  const status=node('p','Loading permissions…');status.setAttribute('role','status');root.append(status);
  try{
   const {data,error}=await client.rpc('core_module_assignments',{p_offset:offset});
   if(!live())return;if(error)throw error;if(!Array.isArray(data))throw Error('Invalid directory');
   status.textContent='';
   for(const original of data.slice(0,20)){
    const wasLegacy=original.modules.includes('logistics');
    const row=wasLegacy?{...original,modules:original.modules.flatMap(code=>code==='logistics'?['transport','warehouse','procurement']:[code])}:original;
    const card=node('article');card.className='tool-card';globalThis.TCMSFind?.person(card,row);
    card.append(rawNode('h3',row.display_name||row.email),rawNode('p',row.email));root.append(card);
    if(row.email && row.account_status==='active'){
      const reset=node('button','Send reset link'), feedback=node('p');
      reset.type='button';
      feedback.setAttribute('role','status');
      card.append(reset,feedback);
      reset.addEventListener('click',async()=>{
        if(!live()||reset.disabled||!window.confirm(globalThis.TCMSI18n.t('Send a password reset link to {email}?',{email:row.email})))return;
        reset.disabled=true;
        try{
          const {sendReset,resetFailure}=await import('./recovery.js?v=4');
          const {data,error}=await client.rpc('core_get_my_context');
          if(!live()||error||!data?.can_enter||data.platform_role!=='system_owner')throw Error();
          try{await sendReset(client,row.email);}
          catch(error){
            feedback.textContent=resetFailure(error);
            reset.disabled=error?.code==='over_email_send_rate_limit';
            if(reset.disabled)setTimeout(()=>{reset.disabled=false;},3600000);
            return;
          }
          feedback.textContent='Ask the account holder to open only the newest reset email.';
        }catch{feedback.textContent='Could not request a reset. Try again later.';reset.disabled=false;}
      });
    }
    if(row.protected){card.append(node('p','Protected account'));continue;}
    if(typeof row.top_management==='boolean' && (row.account_status==='active'||row.top_management)){
      const enabled=row.top_management;
      const label=enabled?'Remove Top Management':'Assign Top Management';
      const toggle=node('button',label);
      toggle.type='button';
      card.append(node('h4','Top Management'),node('p',enabled?
        'All business modules are assigned. Module managers control editing. Removing this role restores the assignments below.':
        'Provides viewing access across business modules. Each module must support this role. Editing requires a separate module grant.'),toggle);
      toggle.addEventListener('click',async()=>{
        if(busy||!live())return;
        if(drafts.has(row.user_id)){status.textContent=t('Save or discard changes first.');return;}
        const prompt=enabled?'Remove Top Management from {email}?':'Assign Top Management to {email}?';
        if(!window.confirm(globalThis.TCMSI18n.t(prompt,{email:row.email})))return;
        busy=true;toggle.disabled=true;
        try{
          const result=await client.rpc('core_set_top_management',{
            p_user_id:row.user_id,p_enabled:!enabled,p_expected_version:row.version
          });
          if(!live())return;
          if(result.error||result.data?.saved!==true)throw result.error||Error('Unconfirmed change');
          deliveries.delete(row.user_id);
          await draw();
        }catch(error){
          if(live()){status.textContent=errorText(error);toggle.disabled=false;}
        }finally{busy=false;}
      });
    }
    if(row.source==='legacy')card.append(node('p','Existing eligibility preserved. Module roles remain unchanged.'));
    for(const result of deliveries.get(row.user_id)||[]){const title=catalog.find(x=>x[0]===result.code)?.[1]||result.code;const line=node('p');line.append(node('span',title),node('span',' — '),node('span',result.status));card.append(line);

    }
    const retry=node('button','Send / check module requests');retry.type='button';retry.disabled=wasLegacy||!row.modules.length||row.account_status!=='active';
    retry.addEventListener('click',async()=>{if(busy||!live())return;busy=true;retry.disabled=true;try{deliveries.set(row.user_id,await deliverAssignments(client,row.user_id,row.modules));if(!deliveries.get(row.user_id).some(x=>x.status==='Delivery not confirmed. Retry.'))issues.delete(row.user_id);if(live())await draw();}catch(error){if(live()){status.textContent=errorText(error);retry.disabled=false;}}finally{busy=false;}});
    const form=node('form'),fields=node('fieldset');form.className='assignment-picker';
    const grid=node('div');grid.className='assignment-grid';
    fields.append(node('legend','Modules assigned by the Portal'),node('p',"Save to send assignments to the respective managers for approval."),grid);
    const workspaces=node('div');workspaces.className='assignment-grid';
    fields.append(node('h4','Logistics'));
    if(wasLegacy)fields.append(node('p','Previous Logistics assignment covers all three workspaces. Review before saving.'));
    fields.append(workspaces);
    const draft=drafts.get(row.user_id);
    if(draft&&draft.version!==row.version){
     const resetDraft=node('button','Reload this account');
     resetDraft.type='button';resetDraft.addEventListener('click',()=>{if(!busy&&live()){drafts.delete(row.user_id);issues.delete(row.user_id);void draw();}});
     card.append(node('p','Account changed. Reload before editing.'),resetDraft);
     fields.disabled=true;
    }
    const boxes=catalog.map(([code,title])=>{
     const label=node('label'),input=node('input');input.type='checkbox';input.value=code;input.checked=(draft?.modules||row.modules).includes(code);input.id=`eligibility-${row.user_id}-${code}`;label.htmlFor=input.id;label.append(input,node('span',title));(['transport','warehouse','procurement'].includes(code)?workspaces:grid).append(label);return input;
    });
    const retryBlocked=retry.disabled;
    retry.disabled=retryBlocked||!!draft;
    const selection=()=>({id:row.user_id,email:row.email,version:row.version,modules:boxes.filter(x=>x.checked).map(x=>x.value)});
    for(const box of boxes)box.addEventListener('change',()=>{
      const changed=boxes.some(x=>x.checked!==row.modules.includes(x.value));
      retry.disabled=retryBlocked||changed;
      if(changed)drafts.set(row.user_id,selection());else drafts.delete(row.user_id);
      update();
    });
    const save=node('button','Save module assignments');save.type='submit';const actions=node('div');actions.className='assignment-actions';actions.append(save,retry);fields.append(actions);form.append(fields);card.append(form);
    form.addEventListener('submit',async event=>{
     event.preventDefault();if(busy||!live())return;busy=true;fields.disabled=true;
     try{
      await persist(selection(),live);
      if(live())await draw();
     }catch(error){if(live()){status.textContent=errorText(error);fields.disabled=false;}}
     finally{busy=false;}
    });
   }
   globalThis.TCMSFind?.register(root,data,offset,live,
    async start=>(await client.rpc('core_module_assignments',{p_offset:start})).data,
    async start=>{if(live()&&!busy){offset=start;await draw()}});
   const previous=node('button','Previous'),next=node('button','Next'),refresh=node('button','Refresh');
   for(const b of [previous,next,refresh])b.type='button';previous.disabled=offset===0;next.disabled=data.length<=20;
   previous.addEventListener('click',()=>{if(!busy){offset=Math.max(0,offset-20);void draw();}});
   next.addEventListener('click',()=>{if(!busy){offset+=20;void draw();}});
   refresh.addEventListener('click',()=>{if(!busy)void draw();});root.append(previous,next,refresh);
  }catch(error){if(live())status.textContent=errorText(error);}
 }
 await draw();
}

const checked=new Map();
async function reconcile(client,owner,notice){
 const results=await Promise.allSettled(Object.keys(deliveryEndpoints).map(async code=>{
  const key=owner+':'+code;
  if(Date.now()-(checked.get(key)||0)<300000)return;
  const people=await assignedPeople(client,code,owner);
  let failed=false;
  for(const person of people){
   if((await client.auth.getSession()).data.session?.user.id!==owner)return;
   const [result]=await deliverAssignments(client,person.user_id,[code]);
   if(result.status==='Delivery not confirmed. Retry.')failed=true;
  }
  if(failed)throw Error();
  checked.set(key,Date.now());
 }));
 for(const [i,result] of results.entries())if(result.status==='rejected'){
  const name=catalog.find(([key])=>key===Object.keys(deliveryEndpoints)[i])[1];
  const line=node('p');line.append(node('strong',name),node('span',' — '),node('span','Delivery not confirmed. Retry.'));notice.append(line);
 }
}
export {reconcile};
