const endpoint='https://nxrgqzeoylialaiplfxp.supabase.co/functions/v1/procurement-bridge';
export async function procurementRequest(client,op='context',args={},expectedId){
 const {data:{session},error}=await client.auth.getSession();
 const denied=()=>Object.assign(Error('Portal access is not available.'),{denied:true});
 if(error||!session||expectedId&&session.user.id!==expectedId)throw denied();
 const {data:c,error:err}=await client.rpc('core_get_my_context');
 if(c?.module_eligibility?.procurement===false||err||c?.can_enter!==true||c.user_id!==session.user.id)throw denied();
 const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
  body:JSON.stringify({op,args}),cache:'no-store',signal:AbortSignal.timeout(op==='context'?10000:60000)});
 const result=await r.json();
 if(!r.ok)throw Object.assign(Error(result.error||'Module access refused.'),{denied:[401,403].includes(r.status),expired:r.status===401});
 if(op==='context'&&(result.data?.version!==1||typeof result.data.allowed!=='boolean'||(result.data.user_id&&result.data.user_id!==c.user_id)))throw Error('Invalid Procurement context');
 return result.data;
}
