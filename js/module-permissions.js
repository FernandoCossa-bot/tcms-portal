import {farm} from './farm.js?v=farm-pages1';
import {node,field,rawNode,api} from './modules.js?v=20261130-permissions1';
import {imsRequest} from './ims.js?v=20261130-permissions1';
import {logisticsRequest} from './logistics.js?v=20261130-permissions1';
import {educationRequest} from './education-request.js?v=20261209-delivery1';
export function managedModules(owner,ims,warehouse,transport,education,farmState){
 const all=[['transport','Transportation',transport],['warehouse','Item Movement (Warehouse)',warehouse?.allowed===true&&warehouse?.level===4],['ims','Information Management System',ims?.allowed===true&&ims?.is_admin===true],['education','Education & Vocational Training',education?.allowed===true&&education?.roles?.includes('administrator')===true],['farm','Farm Management',farmState?.allowed===true&&farmState?.is_admin===true],['procurement','Procurement',false]];
 return all.filter(x=>owner||x[2]);
}
export async function renderModulePermissions(root,client,context,active,transportRenderer){
 const owner=context.platform_role==='system_owner';
 const [ims,warehouse,transport,education,farmResult]=await Promise.allSettled([imsRequest(client,'access'),logisticsRequest(client,'access'),api(client,'directory',{offset:0}),educationRequest(client),farm.access(client,context)]);
 if(!active())return;
 const options=managedModules(owner,ims.value,warehouse.value,transport.status==='fulfilled',education.value,farmResult.value);
 root.replaceChildren();
 if(!options.length){root.append(node('p','No module administration access is assigned to your account.'));return;}
 const select=field(root,'permission-module','Module',{choices:options.map(x=>[x[0],x[1]])});
 const panel=node('section');root.append(panel);let revision=0;
 async function draw(){
  const current=++revision,live=()=>active()&&current===revision;
  panel.replaceChildren();const chosen=options.find(x=>x[0]===select.value);if(!chosen)return;
  panel.append(node('h2',chosen[1]));
  if(!chosen[2]){panel.append(node('p','Administration is unavailable or has not been assigned in this module.'));return;}
  if(chosen[0]==='farm'){
    const open=node('button','Open module →');
    farm.bind(open,client,context,live);
    const queue=node('section');panel.append(queue);
    try{
      const rows=await farm.call(client,context,'access.review');
      if(!live())return;
      if(!rows.length)queue.append(node('p','No pending requests.'));
      for(const row of rows){
        const form=node('form');
        form.id='farm-'+row.user_id;
        form.append(rawNode('p',row.user_id));
        const role=field(form,'role','Role',{choices:owner?[['reader','Reader'],['administrator','Administrator']]:[['reader','Reader']]});
        const reason=field(form,'reason','Reason for change',{required:true,maxLength:500});
        const approve=node('button','Approve'),reject=node('button','Reject');
        form.append(approve,reject);queue.append(form);
        form.onsubmit=async event=>{
          event.preventDefault();
          if(!live()||approve.disabled||!reason.value.trim()||!event.submitter)return;
          approve.disabled=reject.disabled=true;
          const state=event.submitter===approve?'approved':'rejected';
          try{
            const decision=await farm.call(client,context,'access.decide',{userId:row.user_id,version:row.version,state,reason:reason.value.trim(),...(state==='approved'?{role:role.value}:{})});
            if(decision.state!==state)throw Error();
            if(live())await draw();
          }catch{if(live())form.replaceChildren(node('p','Delivery not confirmed. Retry.'));}
        };
      }
    }catch{if(live())queue.append(node('p','Delivery not confirmed. Retry.'));}
    if(!live())return;
    panel.append(node('p','Changes are saved and checked in the selected module.'),open);
    return;
  }
  if(chosen[0]==='transport'){await transportRenderer(panel,live);return;}
  if(chosen[0]==='education'){panel.append(node('p','Changes are saved and checked in the selected module.'));const open=node('a','Open module →');open.href='./education.html';open.className='nav-action';panel.append(open);return;}
  const request=chosen[0]==='ims'?(a,p)=>imsRequest(client,a,p):(a,p)=>logisticsRequest(client,a,p);
  const isIMS=chosen[0]==='ims';
  const message=node('p','Loading permissions…');message.setAttribute('role','status');panel.append(message);
  try{
   const rows=await request(isIMS?'access_queue':'queue');if(!live())return;
   const roles=isIMS?(await request('access_roles')).map(r=>[r.code,r.name]):[['VIEWER','Viewer'],['OPERATOR','Operator'],['MANAGER','Manager'],['ADMIN','Administrator']];
   if(!live())return;message.textContent='';
   panel.append(node('p','Changes are saved and checked in the selected module.'));
   const refresh=node('button','Refresh user permissions');refresh.type='button';refresh.addEventListener('click',draw);panel.append(refresh);
   for(const row of rows){
    const id=isIMS?row.user_id:row.portal_id;
    const card=node('article');card.append(rawNode('h3',row.requester_label||row.display_name||id),rawNode('p',row.email||id),node('p',row.status));panel.append(card);
    if(id===context.user_id||row.protected_owner||id==='d053b3a4-72fb-484e-8a76-20a911f5875e'){card.append(node('p','Protected account'));continue;}
    const form=node('form');form.id='module-access-'+id;
    const decision=field(form,'decision','Decision',{choices:[['approved','Approve / update role'],['rejected','Reject request'],['revoked','Revoke access']]});
    const role=field(form,'role','Role',{choices:roles,value:row.role_code||roles[0][0]});
    const reason=field(form,'reason','Reason for decision',{required:true,minLength:5,maxLength:500});
    const save=node('button','Save access decision');save.type='submit';form.append(save);card.append(form);
    form.addEventListener('submit',async e=>{
     e.preventDefault();if(!live()||save.disabled)return;save.disabled=true;
     try{
      await request(isIMS?'access_decide':'decide',isIMS?{user_id:id,version:row.version,status:decision.value,role_code:role.value,reason:reason.value.trim()}:{portal_id:id,version:row.version,status:decision.value,role:role.value,reason:reason.value.trim()});
      if(live())await draw();
     }catch(error){if(live()){message.textContent=error.message;save.disabled=false;}}
    });
   }
  }catch(error){if(live()){panel.replaceChildren(node('p','Unable to verify module administration access.'));}}
 }
 select.addEventListener('change',draw);await draw();
}
