const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Node {constructor(tag,text){this.tag=tag;this.textContent=text;this.children=[];this.handlers={};}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}addEventListener(n,f){this.handlers[n]=f;}all(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.all(tag)]);}}
(async()=>{
 const root=new Node('main'),writes=[],sent=[];
 let confirm=false,fail=true;
 const rows=Array.from({length:21},(_,i)=>({email:i+'@example.invalid',user_id:i+1,modules:[],version:1,account_status:'active'}));
 const client={auth:{getSession:async()=>({data:{session:{access_token:'test'}}})},rpc:async(name,a)=>{
  assert.equal(name,'core_module_assignments');
  if(!a.p_user_id)return {data:rows.slice(a.p_offset)};
  writes.push(a.p_user_id);
  if(fail&&a.p_user_id===2)return {error:Error()};
  rows[a.p_user_id-1].modules=a.p_modules;
  return {data:{saved:true}};
 }};
 const node=(t,s)=>new Node(t,s);
 const ctx=vm.createContext({window:{confirm:()=>confirm},TCMSI18n:{t:k=>k},node,rawNode:node,errorText:()=> 'Error',AbortSignal,fetch:async(url,o)=>{
  const id=JSON.parse(o.body).user_id;sent.push(id);
  return {ok:id!==21,json:async()=>({data:{delivered:true,status:'pending'}})};
 }});
 vm.runInContext(fs.readFileSync(__dirname+'/../js/module-assignments.js','utf8').replace(/^import.*\r?\n/,'').replace('export {reconcile};','').replace('export async function','async function'),ctx);
 await ctx.renderAssignments(root,client,()=>true);
 function select(i){const x=root.all('input')[i];x.checked=!x.checked;x.handlers.change();}
 const btn=text=>root.all('button').find(b=>b.textContent===text);
 const save=()=>btn('Save all & send requests').handlers.click();
 select(0);select(1);select(7);await save();assert.equal(writes.length,0);
 btn('Next').handlers.click();await new Promise(setImmediate);
 select(4);confirm=true;await save();
 assert.deepEqual(writes,[1,2,21]);assert.deepEqual(sent,[1,1,21]);
 assert(root.all('span').some(x=>x.textContent==='Delivery not confirmed. Retry.'));
 btn('Previous').handlers.click();await new Promise(setImmediate);
 assert(root.all('input')[7].checked);
 fail=false;await save();assert.deepEqual(writes,[1,2,21,2]);
 assert(btn('Save all & send requests').disabled);
 select(2);btn('Discard changes').handlers.click();await new Promise(setImmediate);
 assert(!root.all('input')[2].checked);
 const attempts=[],warnings=[];
 ctx.assignedPeople=async(_,code)=>[{user_id:code+'-target'}];
 ctx.fetch=async(url,opts)=>{
  const id=JSON.parse(opts.body).user_id;attempts.push(id);
  if(id==='warehouse-target'&&attempts.length<=3)throw Error('offline');
  return {ok:true,json:async()=>({data:{delivered:true,status:'pending'}})};
 };
 const actor={auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'mock'}}})}};
 for(let i=0;i<3;i++)await ctx.reconcile(actor,'owner',{append:x=>warnings.push(x)});
 assert.equal(warnings.length,1);
 assert.deepEqual(attempts.sort(),['education-target','foundation-target','warehouse-target','warehouse-target']);
 console.log('PASS: pagination, cancel, partial save, delivery warning, retry and discard');
})().catch(e=>{console.error(e);process.exitCode=1});
