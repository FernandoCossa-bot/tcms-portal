import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.117.2';
const site='https://fernandocossa-bot.github.io';
const bridge='https://nxrgqzeoylialaiplfxp.supabase.co/functions/v1/procurement-bridge';
Deno.serve(async req=>{
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':site,'Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{headers,status});
 if(req.headers.get('origin')&&req.headers.get('origin')!==site)return reply(403,{});
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
 if(req.method!=='POST')return reply(405,{});
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer \S+$/.test(authorization))return reply(401,{});
 try{
  const url=Deno.env.get('SUPABASE_URL');
  const auth={persistSession:false,autoRefreshToken:false};
  const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY'),{auth,global:{headers:{Authorization:authorization}}});
  const {data:{user},error}=await client.auth.getUser(authorization.slice(7));
  if(error||!user)return reply(401,{});
  const {data:ctx}=await client.rpc('core_module_session_context',{p_module:'procurement'});
  if(!ctx?.can_enter||ctx.user_id!==user.id)return reply(403,{});
  const remote=async(op,args={})=>{
   const res=await fetch(bridge,{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json',Origin:site},
    redirect:'error',body:JSON.stringify({op,args}),signal:AbortSignal.timeout(15000)});
   if(!res.ok)throw Error();
   return (await res.json()).data;
  };
  const access=await remote('context');
  if(access?.allowed!==true||access.permissions?.admin!==true||access.user_id!==user.id)return reply(403,{});
  const body=await req.json();
  const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth});
  const inbox=async(params={})=>{
   const r=await db.rpc('procurement_inbox',params);if(r.error)throw Error();return r.data;
  };
  const members=await remote('users');
  if(!Array.isArray(members))throw Error();
  const rows=await inbox();
  const pending=[];
  for(const row of rows){
   const member=members.find(m=>m.portal_id===row.user_id);
   if(member?.status==='approved'&&member.role){
    await inbox({p_request:row.id,p_state:'approved'});continue;
   }
   if(row.user_id===user.id||member?.protected_owner||['MANAGER','DEPARTMENT_MANAGER'].includes(member?.role_code))continue;
   pending.push({...row,version:member?.version||0});
  }
  if(body.action==='list')return reply(200,{rows:pending});
  const target=pending.find(r=>r.id===body.id);
  if(!target||target.version!==body.version)return reply(409,{});
  const reason=typeof body.reason==='string'?body.reason.trim():'';
  if(body.action!=='review'||!['approved','rejected'].includes(body.status)||
    !['VIEWER','COORDINATOR','PROCUREMENT_MANAGER','TOP_MANAGEMENT'].includes(body.role)||reason.length<5||reason.length>500)return reply(400,{});
  // Only the module's authenticated administrator can execute this operation.
  await remote('set_member',{user_id:target.user_id,version:target.version,role:body.role,status:body.status,reason});
  const saved=(await remote('users')).find(m=>m.portal_id===target.user_id);
  if(saved?.status!==body.status||(body.status==='approved'&&saved.role!==body.role))throw Error();
  if(!await inbox({p_request:target.id,p_state:body.status}))return reply(409,{});
  return reply(200,{saved:true});
 }catch{return reply(502,{error:'Review could not be confirmed. Refresh the queue.'});}
});
