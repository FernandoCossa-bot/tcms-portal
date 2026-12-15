import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';

const portal='https://yvrrfedbaugqfgrvnmar.supabase.co';
const key='sb_publishable_HkGBBomCCo6byp1XYgYKyw_9ARjTTuy';
const origins=new Set(['https://fernandocossa-bot.github.io','http://127.0.0.1:5500','http://localhost:5500']);
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply(403,{error:'Origin denied'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'POST required'});
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer \S+$/.test(authorization))return reply(401,{error:'Portal sign-in required'});
 try{
  const caller=createClient(portal,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:invalid}=await caller.auth.getUser(authorization.slice(7));
  if(invalid||!user)return reply(401,{error:'Invalid session'});
  const raw=await req.text();if(raw.length>1000)return reply(413,{error:'Request too large'});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid request'});}

  const {action,user_id}=body||{};
  const assign=action==='assign';
  if(!['assign','access','launch'].includes(action)||Object.keys(body).some(k=>k!=='action'&&!(assign&&k==='user_id'))||
    (assign&&typeof user_id!=='string'))return reply(400,{error:'Invalid action'});
  const {data:actor,error}=await caller.rpc('core_module_session_context',{p_module:'farm'});
  if(error||actor?.can_enter!==true||actor.user_id!==user.id)return reply(403,{error:'Access denied'});
  let subject={user_id:user.id};
  if(assign){
    if(actor.platform_role!=='system_owner')return reply(403,{error:'Owner required'});
    const target=await caller.rpc('core_module_assignment_target',{p_module:'farm',p_user_id:user_id});
    if(target.error||target.data?.user_id!==user_id)return reply(403,{error:'Invalid assignment'});
    subject=target.data;
  }
  const originFarm=Deno.env.get('FARM_ORIGIN'),secret=Deno.env.get('FARM_BRIDGE_SECRET');
  if(!secret||secret.length<32||!originFarm||new URL(originFarm).origin!==originFarm||!originFarm.startsWith('https://'))
    return reply(503,{error:'Farm unavailable'});
  const response=await fetch(originFarm+'/api/tcms/'+action,{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000),
    headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
    body:JSON.stringify({actor_id:user.id,subject})
  });
  if(!response.ok)return reply(502,{error:'Farm refused request'});
  const state=await response.json();
  if(state.user_id!==subject.user_id||!['approved','pending','rejected','revoked','unassigned'].includes(state.status))
    return reply(502,{error:'Invalid Farm response'});
  if(assign)return reply(200,{delivered:state.delivered===true&&state.status!=='unassigned',status:state.status});
  const allowed=state.status==='approved'&&state.allowed===true;
  if(action==='access')return reply(200,{user_id:user.id,status:state.status,allowed,is_admin:allowed&&state.is_admin===true});
  if(!allowed||typeof state.ticket!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(state.ticket))
    return reply(403,{error:'Launch denied'});
  return reply(200,{user_id:user.id,ticket:state.ticket,origin:originFarm});
 }catch{return reply(503,{error:'Farm unavailable'});}
});
