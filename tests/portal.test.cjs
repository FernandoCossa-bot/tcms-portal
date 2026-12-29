const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
class Element { constructor(tag){this.tag=tag;this.children=[];} append(...v){this.children.push(...v);} setAttribute(){} }
const ctx=vm.createContext({document:{createElement:t=>new Element(t)}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/modules.js'),'utf8').replaceAll('export const','const').replaceAll('export async function','async function').replaceAll('export function','function'),ctx);
ctx.catalog=['foundation','education','farm','logistics'].map(code=>({code,name:code,description:code,integration_status:code==='farm'?'partial':'connected'}));
for(const role of ['system_owner','restricted_admin','member']) for(const view of [true,false]){
 ctx.target=new Element('div');ctx.permissions={view};ctx.context={platform_role:role};
 vm.runInContext('renderPortal(target,permissions,context,catalog)',ctx);
 assert.equal(ctx.target.children.filter(e=>e.tag==='a'||e.tag==='article').length,role==='system_owner'?5:4);
 const urls=ctx.target.children.filter(e=>e.tag==='a').map(e=>e.href);
 assert.equal(urls.includes('./logistics.html'),true);
 assert.equal(urls.includes('./users.html'),role==='system_owner');
 assert.equal(urls.some(u=>/^https:/.test(u)),false);
}
console.log('PASS: four modules for every account, owner-only administration, transport permission retained, pending integrations not linked.');
ctx.target=new Element('div');
vm.runInContext('renderPortal(target,{view:false},{platform_role:"member"},catalog,true)',ctx);
assert.equal(ctx.target.children.filter(e=>e.tag==='a').some(e=>e.href==='./ims.html'),true);
console.log('PASS: gateway-approved IMS access links to the integrated page.');

ctx.target=new Element('div');
vm.runInContext('renderPortal(target,{view:false},{platform_role:"member"},catalog,false,true)',ctx);
assert.equal(ctx.target.children.some(e=>e.href==='./logistics.html'),true);
assert.equal(ctx.target.children.some(e=>e.href==='./transport.html'),false);
assert.equal(ctx.target.children.some(e=>e.href==='./users.html'),false);
console.log('PASS: inventory approval opens inventory without granting transport or system administration.');
for(const code of ['foundation','education','farm','logistics']){
 ctx.code=code;
 ctx.target=new Element('div');
 vm.runInContext('renderPortal(target,{}, {module_eligibility:{[code]:false}},catalog.filter(x=>x.code===code),true,true,true,{allowed:true,bind(){throw Error("ineligible")}})',ctx);
 assert.equal(ctx.target.children[0].tag,'article');
 assert.match(JSON.stringify(ctx.target),/Access not assigned/);
}
ctx.target=new Element('div');
vm.runInContext('renderPortal(target,{}, {},catalog.map(x=>({...x,integration_status:"pending"})),true,true,true,{allowed:true,bind(){throw Error("pending")}})',ctx);
assert(ctx.target.children.every(x=>x.tag==='article'));
console.log('PASS: unassigned accounts and pending integrations remain blocked even with stale positive checks.');
