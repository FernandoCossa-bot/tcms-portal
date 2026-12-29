const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Node {constructor(tag,text){this.tag=tag;this.textContent=text;this.children=[];this.handlers={};}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}addEventListener(n,f){this.handlers[n]=f;}all(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.all(tag)]);}}
(async()=>{let writes=[],calls=0,alive=true;const root=new Node('main'),row={top_management:false,account_status:'active',user_id:'member',email:'test@example.invalid',modules:['education'],version:3};
 const client={auth:{getSession:async()=>({data:{session:{access_token:'test'}}})},rpc:async(name,args)=>{if(name==='workspace_status')return {data:{procurement:'pending'}};if(name==='core_set_top_management'){assert.equal(args.p_user_id,'member');assert.equal(args.p_expected_version,3);row.top_management=args.p_enabled;return {data:{saved:true}}}assert.equal(name,'core_module_assignments');calls++;if(args.p_user_id){writes.push(args);return {data:{saved:true}};}return {data:[{...row,user_id:'owner',protected:true},row]};}};
 const ctx=vm.createContext({window:{confirm:()=>true},TCMSI18n:{t:k=>k},node:(t,s)=>new Node(t,s),rawNode:(t,s)=>new Node(t,s),errorText:()=> 'Refresh first',root,client,active:()=>alive,AbortSignal,fetch:async()=>({ok:true,json:async()=>({data:{delivered:true,status:'pending'}})})});
 vm.runInContext(fs.readFileSync(__dirname+'/../js/module-assignments.js','utf8').replace(/^import.*\r?\n/,'').replace('export {reconcile};','').replace('export async function','async function'),ctx);
 await vm.runInContext('renderAssignments(root,client,active)',ctx);
 assert.equal(root.all('button').filter(b=>b.textContent==='Send reset link').length,2);assert.equal(root.all('form').length,1);let boxes=root.all('input');assert.equal(boxes.length,6);assert.equal(boxes[1].checked,true);boxes[0].checked=true;
 await root.all('form')[0].handlers.submit({preventDefault(){}});assert.equal(writes.length,1);assert.deepEqual(Array.from(writes[0].p_modules),['foundation','education']);assert.equal(writes[0].p_expected_version,3);
 for(const label of ['Assign Top Management','Remove Top Management']){
  const toggles=root.all('button').filter(b=>b.textContent===label);
  assert.equal(toggles.length,1);
  await toggles[0].handlers.click();
  assert.equal(row.top_management,label.startsWith('Assign'));
  assert.equal(writes.length,1);
 }
 row.modules=['logistics'];await ctx.renderAssignments(root,client,()=>true);
 boxes=root.all('input');assert.deepEqual(boxes.filter(x=>x.checked).map(x=>x.value),['transport','warehouse','procurement']);
 boxes[3].checked=boxes[4].checked=false;
 await root.all('form')[0].handlers.submit({preventDefault(){}});
 assert.deepEqual(Array.from(writes[1].p_modules),['procurement']);
 assert(root.all('span').some(x=>x.textContent==='Pending module approval'));
 await ctx.renderAssignments(root,client,()=>alive);
 alive=false;await root.all('form')[0].handlers.submit({preventDefault(){}});assert.equal(writes.length,2);
 assert.equal('role' in writes[0],false);console.log('PASS: multi-selection preserves selected modules, protected Owner, optimistic version, session cancellation and no module-role writes');
})().catch(e=>{console.error(e);process.exitCode=1;});
