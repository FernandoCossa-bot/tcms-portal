import {node,rawNode,errorText} from './modules.js?v=20261209-assignments1';
const catalog=[['foundation','Information Management System'],['education','Education & Vocational Training'],['farm','Farm Management'],['logistics','Logistics']];
export async function renderAssignments(root,client,active){
 let offset=0,busy=false,revision=0;
 async function draw(){
  const rev=++revision,live=()=>active()&&rev===revision;
  root.replaceChildren();
  root.append(node('h2','Assign modules to an account'),node('p','Selection enables module eligibility only. Each module manager approves access and assigns the role.'));
  const status=node('p','Loading permissions…');status.setAttribute('role','status');root.append(status);
  try{
   const {data,error}=await client.rpc('core_module_assignments',{p_offset:offset});
   if(!live())return;if(error)throw error;if(!Array.isArray(data))throw Error('Invalid directory');
   status.textContent='';
   for(const row of data.slice(0,20)){
    const card=node('article');card.className='tool-card';
    card.append(rawNode('h3',row.display_name||row.email),rawNode('p',row.email));root.append(card);
    if(row.protected){card.append(node('p','Protected account'));continue;}
    if(row.source==='legacy')card.append(node('p','Existing eligibility preserved. Module roles remain unchanged.'));
    const form=node('form'),fields=node('fieldset');fields.append(node('legend','Modules assigned by the Portal'));
    const boxes=catalog.map(([code,title])=>{
     const label=node('label'),input=node('input');input.type='checkbox';input.value=code;input.checked=row.modules.includes(code);input.id=`eligibility-${row.user_id}-${code}`;label.htmlFor=input.id;label.append(input,node('span',title));fields.append(label);return input;
    });
    const save=node('button','Save module assignments');save.type='submit';fields.append(save);form.append(fields);card.append(form);
    form.addEventListener('submit',async event=>{
     event.preventDefault();if(busy||!live())return;busy=true;fields.disabled=true;
     try{
      const {data:saved,error}=await client.rpc('core_module_assignments',{p_user_id:row.user_id,p_modules:boxes.filter(x=>x.checked).map(x=>x.value),p_expected_version:row.version});
      if(!live())return;if(error)throw error;if(saved?.saved!==true)throw Error('Unconfirmed save');
      await draw();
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
