const launchUrl='https://framycb-008991.github.io/FARM_SYSTEM/';
const origin=new URL(launchUrl).origin;
const gateway='https://vjzpljgenxmurntkymho.supabase.co/functions/v1/tcms-farm';
const operations=new Set(['access.status','access.request','points.read','plots.read','access.review']);
const identity=s=>s.user.id+':'+JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).session_id;
async function session(client,ctx){
 const {data:{session:s},error}=await client.auth.getSession();
 if(error||!s||s.user.id!==ctx.user_id||ctx.can_enter!==true||ctx.module_eligibility?.farm===false||identity(s).endsWith(':undefined'))throw Error();
 return s;
}
async function call(client,ctx,operation,payload={},pin){
 // Decisions originate exclusively in the Portal review panel, never in a child window.
 if(operation==='access.decide'){
  if(!['approved','rejected'].includes(payload.state)||!payload.reason?.trim()||!payload.userId||payload.version==null)throw Error();
  if(payload.state==='approved'&&(!Array.isArray(payload.productionPointIds)||!payload.productionPointIds.length))throw Error();
 }else if(!operations.has(operation)||Object.keys(payload).length)throw Error();
 const s=await session(client,ctx);
 const expected=pin||identity(s);
 if(identity(s)!==expected)throw Error();
 const r=await fetch(gateway,{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',
 headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},
 body:JSON.stringify({operation,payload}),signal:AbortSignal.timeout(8500)});
 const data=await r.json();
 if(!r.ok||data.result==null||identity(await session(client,ctx))!==expected)throw Error();
 return data.result;
}
export function validRequest(e,child){
 const d=e.data;
 return e.source===child&&e.origin===origin&&d?.module==='TCMS3'&&d.version===1&&d.type==='tcms.module.request'&&
 typeof d.id==='string'&&/^[a-f0-9-]{36}$/i.test(d.id)&&operations.has(d.operation)&&
 (d.payload===undefined||(d.payload!==null&&typeof d.payload==='object'&&!Array.isArray(d.payload)&&Object.keys(d.payload).length===0));
}
let disconnect;
function bind(button,client,ctx,active){
 button.type='button';
 button.addEventListener('click',async()=>{
  if(!active())return;
  disconnect?.();
  const child=window.open('about:blank','_blank');
  if(!child)return alert('Allow pop-ups to open Farm.');
  let stopped=false,pin,busy=false,subscription;
  const send=data=>child.postMessage({...data,module:'TCMS3',version:1},origin);
  function stop(){
   if(stopped)return;
   stopped=true;
   clearInterval(timer);subscription?.unsubscribe();
   window.removeEventListener('message',receive);window.removeEventListener('pagehide',stop);
   if(!child.closed)send({type:'tcms.module.closed'});
  }
  async function receive(e){
   if(stopped||busy||!validRequest(e,child))return;
   if(!active()){stop();return;}
   busy=true;
   const response={type:'tcms.module.response',id:e.data.id};
   try{
    const result=await call(client,ctx,e.data.operation,{},pin);
    if(!stopped&&active())send({...response,ok:true,result});
   }catch{if(!stopped)send({...response,ok:false,error:'SERVICE_UNAVAILABLE'});}
   finally{busy=false;}
  }
  const timer=setInterval(()=>{if(child.closed)stop();},2000);
  disconnect=stop;
  window.addEventListener('pagehide',stop);
  try{
   pin=identity(await session(client,ctx));
   if(stopped||!active())throw Error();
   subscription=client.auth.onAuthStateChange((_,s)=>{if(!s||identity(s)!==pin)stop();}).data.subscription;
   window.addEventListener('message',receive);
   child.location.replace(launchUrl);
  }catch{stop();child.close();}
 });
}
async function access(client,ctx){
 if(ctx.module_eligibility?.farm===false)return null;
 const health=await fetch(gateway,{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(3500)});
 if(!health.ok)throw Error();
 const info=await health.json();
 if(info.configured!==true||info.module!=='TCMS3'||info.version!==1)throw Error();
 const s=await call(client,ctx,'access.status');
 if(s.module!=='TCMS3')throw Error();
 const allowed=s.state==='approved'&&s.permissions?.includes('farm.points.read')===true;
 return {allowed,is_admin:allowed&&s.permissions.includes('farm.access.review'),
  canDecide:allowed&&s.permissions.includes('farm.access.decide'),
  protectedOwner:allowed&&['module_owner','system_owner'].includes(s.ownerKind),status:s.state};
}
export const farm={enabled:true,access,bind,call};
