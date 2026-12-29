import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
const origin='https://fernandocossa-bot.github.io';
const projects={warehouse:'nxrgqzeoylialaiplfxp',education:'stzxapveaocuzbidpfng',foundation:'dstzkaygqvxhzmefirdr'};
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
  const {code}=await req.json();
  if(typeof code!=='string'||!Object.hasOwn(projects,code))return reply(400);
  const {data:ctx}=await caller.rpc('core_get_my_context');
  if(ctx?.user_id!==user.id||ctx.can_enter!==true)return reply(403);
  if(ctx.platform_role!=='system_owner'){
   const response=await fetch('https://'+projects[code]+'.supabase.co/functions/v1/portal-bridge',{
    method:'POST',redirect:'error',headers:{Authorization:authorization,'Content-Type':'application/json',Origin:origin},
    body:JSON.stringify(code==='education'?{rpc:'education_get_access',args:{}}:{action:'access',payload:{}}),
    signal:AbortSignal.timeout(12000)});
   if(!response.ok)return reply(403);
   const {data:s}=await response.json();
   if(s?.allowed!==true||!(code==='warehouse'?s.level===4:code==='foundation'?s.is_admin===true:Array.isArray(s.roles)&&s.roles.includes('administrator')))return reply(403);
  }
  const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth});
  const r=await db.rpc('assigned_review_list',{p_code:code});
  if(r.error||!Array.isArray(r.data))return reply(503);
  return reply(200,{rows:r.data});
 }catch{return reply(503)}
});