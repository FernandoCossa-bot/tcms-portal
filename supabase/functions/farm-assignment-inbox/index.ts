import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
const origin='https://fernandocossa-bot.github.io';
const farm='https://vjzpljgenxmurntkymho.supabase.co/functions/v1/tcms-farm';
Deno.serve(async req=>{
 const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
 const reply=(status,body={})=>Response.json(body,{status,headers});
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return reply(403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405);
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer \S+$/.test(authorization))return reply(401);
 try{
  const url=Deno.env.get('SUPABASE_URL');
  const auth={persistSession:false,autoRefreshToken:false};
  const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY'),{auth,global:{headers:{Authorization:authorization}}});
  const {data:{user},error}=await caller.auth.getUser(authorization.slice(7));
  if(error||!user)return reply(401);
  const {data:ctx}=await caller.rpc('tcms3_context');
  if(ctx?.active!==true||ctx.userId!==user.id||ctx.globalLocked||ctx.passwordChangeRequired)return reply(403);
  const res=await fetch(farm,{method:'POST',redirect:'error',headers:{Authorization:authorization,'Content-Type':'application/json',Origin:origin},body:JSON.stringify({operation:'access.status',payload:{}}),signal:AbortSignal.timeout(8000)});
  if(!res.ok)return reply(403);
  const {result:s}=await res.json();
  if(s?.module!=='TCMS3'||s.state!=='approved'||!Array.isArray(s.permissions)||!s.permissions.includes('farm.access.review')||!['module_owner','system_owner'].includes(s.ownerKind))return reply(403);
  const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth});
  const r=await db.rpc('farm_assignment_inbox');
  if(r.error||!Array.isArray(r.data))return reply(503);
  return reply(200,{rows:r.data.filter(x=>x.user_id!==user.id)});
 }catch{return reply(503)}
});
