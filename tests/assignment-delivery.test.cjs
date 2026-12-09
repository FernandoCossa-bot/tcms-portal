const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('supabase/functions/portal-assignment/index.ts','utf8').replace(/^import .*;\r?\n/,'');
async function run(module,status,denied=false){
 let handler;const calls=[];
 const project={foundation:'dstzkaygqvxhzmefirdr',education:'stzxapveaocuzbidpfng',logistics:'nxrgqzeoylialaiplfxp'}[module];
 const createClient=(url)=>url.includes('yvrrfed')?{auth:{getUser:async()=>({data:{user:{id:'owner'}}})},rpc:async()=>({data:denied?null:{user_id:'target',email:'target@test.invalid'},error:denied?{}:null})}:{rpc:async(name,args)=>{calls.push({name,args});return {data:args.p_rpc?{allowed:false}:args.p_action==='access'?{status,allowed:status==='approved'}:{status:'pending'}};}};
 vm.runInNewContext(source,{createClient,Response,URL,Set,JSON,Error,Deno:{env:{get:k=>k==='SUPABASE_URL'?`https://${project}.supabase.co`:'server-secret'},serve:f=>handler=f}});
 const response=await handler(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer example'},body:JSON.stringify({user_id:'target'})}));
 return {response,calls};
}
(async()=>{
 for(const module of ['foundation','logistics']){
  for(const status of ['approved','pending','rejected','revoked']){const r=await run(module,status);assert.equal(r.response.status,200);assert.equal(r.calls.length,1,'Never overwrite a local decision');}
  const r=await run(module,module==='foundation'?'none':'not_requested');assert.equal(r.response.status,200);assert.equal(r.calls[1].args.p_action,'request_access');assert.equal(r.calls[1].args.p_actor,'target');
 }
 const edu=await run('education');assert.equal(edu.calls[0].args.p_rpc,'education_get_access');assert.equal(edu.calls.length,1);
 const denied=await run('education',null,true);assert.equal(denied.response.status,403);assert.equal(denied.calls.length,0);
 console.log('PASS: assignment delivery creates pending requests only; preserves approval/rejection/revocation; blocks unassigned/non-owner targets; Education never grants roles.');
})().catch(e=>{console.error(e);process.exitCode=1;});
