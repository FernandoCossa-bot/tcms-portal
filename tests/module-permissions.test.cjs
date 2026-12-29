const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('js/module-permissions.js','utf8');
const fn=source.slice(source.indexOf('export function managedModules'),source.indexOf('export async function')).replace('export ','');
const ctx=vm.createContext({});vm.runInContext(fn,ctx);
assert.equal(ctx.managedModules(true,null,null,false).length,6);
assert.equal(ctx.managedModules(false,null,null,false).length,0);
assert.deepEqual(Array.from(ctx.managedModules(false,null,null,false,null,null,{allowed:true,permissions:{admin:true}}),x=>x[0]),['procurement']);
assert.equal(ctx.managedModules(false,null,null,false,null,null,{allowed:false,permissions:{admin:true}}).length,0);
assert.equal(ctx.managedModules(false,null,null,false,null,null,{allowed:true,permissions:{admin:false}}).length,0);
assert.deepEqual(Array.from(ctx.managedModules(false,null,{allowed:true,level:4},false),x=>x[0]),['warehouse']);
assert.deepEqual(Array.from(ctx.managedModules(false,{allowed:true,is_admin:true},null,false),x=>x[0]),['ims']);
assert.equal(ctx.managedModules(false,{allowed:false,is_admin:true},{allowed:true,level:3},false).length,0);
assert.deepEqual(Array.from(ctx.managedModules(false,null,null,true),x=>x[0]),['transport']);
assert.match(source,/access_decide/);assert.match(source,/'decide'/);assert.match(source,/version:row.version/);
console.log('PASS: owner catalog, isolated module admins, denied members, local authorization endpoints and version checks');

assert.deepEqual(Array.from(ctx.managedModules(false,null,null,false,null,{allowed:true,is_admin:true}),x=>x[0]),['farm']);
assert.equal(ctx.managedModules(false,null,null,false,null,{allowed:false,is_admin:true}).length,0);
class Element {
 constructor(tag,text){this.tag=tag;this.text=text;this.children=[];}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 setAttribute(){}
 addEventListener(k,fn){this[k]=fn}
}
(async()=>{
 const root=new Element('main'), calls=[];
 const read=async(_,op)=>{calls.push(op);return op==='access'?{allowed:true,level:4,is_admin:true}:[]};
 const env={assignedPeople:async()=>[],node:(...a)=>new Element(...a),api:read,imsRequest:read,logisticsRequest:read,educationRequest:async()=>({}),farm:{access:async()=>null}};
 vm.runInNewContext(source.replace(/^import .*$/gm,'').replaceAll('export ',''),env);
 await env.renderModulePermissions(root,{}, {platform_role:'system_owner'},()=>true,async panel=>panel.append(new Element('transport')));
 const [filters,empty,transport,warehouse,ims]=root.children;
 const boxes=filters.children[2].children.map(label=>label.children[0]);
 assert.equal(boxes.length,6);
 for(const box of boxes.slice(1,3)){box.checked=true;await box.onchange()}
 assert(!transport.hidden&&!warehouse.hidden&&!ims.hidden);
 boxes[1].checked=false;boxes[1].onchange();
 assert(warehouse.hidden&&!ims.hidden&&!transport.hidden);
 filters.children[3].click();
 assert(!empty.hidden&&boxes.every(b=>!b.checked));
 assert(calls.every(op=>['access','directory','queue','access_queue','access_roles'].includes(op)));
 console.log('PASS: multiple filters, independent removal, clear, read-only requests');
})().catch(e=>{console.error(e);process.exitCode=1});
