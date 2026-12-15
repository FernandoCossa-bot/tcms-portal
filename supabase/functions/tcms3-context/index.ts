const url=Deno.env.get('SUPABASE_URL')!;
Deno.serve(async req=>{
 const reply=(data:unknown,status:number)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(req.method!=='POST')return reply({},405);
 const authorization=req.headers.get('authorization')||'';
 const invalid=()=>reply({error:'UNAUTHENTICATED'},401);
 if(!/^Bearer \S+$/.test(authorization))return invalid();
 try{
  const headers={authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json'};
  const r=await fetch(url+'/rest/v1/rpc/tcms3_context',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(3500)});
  if(r.status===401||r.status===403)return invalid();
  if(!r.ok)return reply({},503);
  const c=await r.json();
  if(!c)return invalid();
  if(c.error)return reply(c,403);
  const claims=JSON.parse(atob(authorization.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  if(claims.iss!==url+'/auth/v1'||claims.sub!==c.userId||!(claims.exp>Date.now()/1000))return invalid();
  return reply({...c,issuer:claims.iss},200);
 }catch{return reply({},503);}
});
