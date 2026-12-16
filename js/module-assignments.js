import {node,rawNode,errorText} from './modules.js?v=20261209-delivery1';
const deliveryEndpoints={foundation:'dstzkaygqvxhzmefirdr',education:'stzxapveaocuzbidpfng',logistics:'nxrgqzeoylialaiplfxp'};
async function deliverAssignments(client,userId,modules){
 const {data:{session},error}=await client.auth.getSession();
 if(error||!session)throw Error('Sign in required');
 return Promise.all(modules.map(async code=>{
  if(code==='farm')return {code,status:'Farm assignment saved. The employee requests access in Farm.'};
  if(!deliveryEndpoints[code])return {code,status:'Integration pending'};
  try{const response=await fetch(`https://${deliveryEndpoints[code]}.supabase.co/functions/v1/portal-assignment`,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({user_id:userId}),signal:AbortSignal.timeout(20000)});
   const result=await response.json();if(!response.ok||result.data?.delivered!==true)throw Error('Unconfirmed delivery');
   return {code,status:deliveryLabel(result.data.status)};
  }catch{return {code,status:'Delivery not confirmed. Retry.'};}
 }));
}
function deliveryLabel(status){return ({approved:'Approved by module',pending:'Pending module approval',rejected:'Rejected by module',revoked:'Revoked by module'})[status]||'Delivery not confirmed. Retry.';}
const catalog=[['foundation','Information Management System'],['education','Education & Vocational Training'],['farm','Farm Management'],['logistics','Logistics']];
export async function renderAssignments(root,client,active){
 let offset=0,busy=false,revision=0;const deliveries=new Map();
 async function draw(){
  const rev=++revision,live=()=>active()&&rev===revision;
  root.replaceChildren();
  root.append(node('h2','Assign modules to an account'));
  const status=node('p','Loading permissions…');status.setAttribute('role','status');root.append(status);
  try{
   const {data,error}=await client.rpc('core_module_assignments',{p_offset:offset});
   if(!live())return;if(error)throw error;if(!Array.isArray(data))throw Error('Invalid directory');
   status.textContent='';
   for(const row of data.slice(0,20)){
    const card=node('article');card.className='tool-card';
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
    for(const result of deliveries.get(row.user_id)||[]){const title=catalog.find(x=>x[0]===result.code)?.[1]||result.code;const line=node('p');line.append(node('span',title),node('span',' — '),node('span',result.status));card.append(line);}
    const retry=node('button','Send / check module requests');retry.type='button';retry.disabled=!row.modules.length||row.account_status!=='active';
    retry.addEventListener('click',async()=>{if(busy||!live())return;busy=true;retry.disabled=true;try{deliveries.set(row.user_id,await deliverAssignments(client,row.user_id,row.modules));if(live())await draw();}catch(error){if(live()){status.textContent=errorText(error);retry.disabled=false;}}finally{busy=false;}});
    const form=node('form'),fields=node('fieldset');form.className='assignment-picker';
    const grid=node('div');grid.className='assignment-grid';
    fields.append(node('legend','Modules assigned by the Portal'),node('p',"Select modules, then save. Each manager approves access and assigns a role. For Farm, request access inside the module."),grid);
    const boxes=catalog.map(([code,title])=>{
     const label=node('label'),input=node('input');input.type='checkbox';input.value=code;input.checked=row.modules.includes(code);input.id=`eligibility-${row.user_id}-${code}`;label.htmlFor=input.id;label.append(input,node('span',title));grid.append(label);return input;
    });
    const retryBlocked=retry.disabled;
    for(const box of boxes)box.addEventListener('change',()=>{
      retry.disabled=retryBlocked||boxes.some(x=>x.checked!==row.modules.includes(x.value));
    });
    const save=node('button','Save module assignments');save.type='submit';const actions=node('div');actions.className='assignment-actions';actions.append(save,retry);fields.append(actions);form.append(fields);card.append(form);
    form.addEventListener('submit',async event=>{
     event.preventDefault();if(busy||!live())return;busy=true;fields.disabled=true;
     try{
      const {data:saved,error}=await client.rpc('core_module_assignments',{p_user_id:row.user_id,p_modules:boxes.filter(x=>x.checked).map(x=>x.value),p_expected_version:row.version});
      if(!live())return;if(error)throw error;if(saved?.saved!==true)throw Error('Unconfirmed save');
      deliveries.set(row.user_id,await deliverAssignments(client,row.user_id,boxes.filter(x=>x.checked).map(x=>x.value)));
      if(live())await draw();
     }catch(error){if(live()){status.textContent=errorText(error);fields.disabled=false;}}
     finally{busy=false;}
    });
   }
   const previous=node('button','Previous'),next=node('button','Next'),refresh=node('button','Refresh');
   for(const b of [previous,next,refresh])b.type='button';previous.disabled=offset===0;next.disabled=data.length<=20;
   previous.addEventListener('click',()=>{if(!busy){offset=Math.max(0,offset-20);void draw();}});
   next.addEventListener('click',()=>{if(!busy){offset+=20;void draw();}});
   refresh.addEventListener('click',()=>{if(!busy)void draw();});root.append(previous,next,refresh);
  }catch(error){if(live())status.textContent=errorText(error);}
 }
 await draw();
}
