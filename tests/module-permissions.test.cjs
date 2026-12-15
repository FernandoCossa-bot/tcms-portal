const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('js/module-permissions.js','utf8');
const fn=source.slice(source.indexOf('export function managedModules'),source.indexOf('export async function')).replace('export ','');
const ctx=vm.createContext({});vm.runInContext(fn,ctx);
assert.equal(ctx.managedModules(true,null,null,false).length,6);
assert.equal(ctx.managedModules(false,null,null,false).length,0);
assert.deepEqual(Array.from(ctx.managedModules(false,null,{allowed:true,level:4},false),x=>x[0]),['warehouse']);
assert.deepEqual(Array.from(ctx.managedModules(false,{allowed:true,is_admin:true},null,false),x=>x[0]),['ims']);
assert.equal(ctx.managedModules(false,{allowed:false,is_admin:true},{allowed:true,level:3},false).length,0);
assert.deepEqual(Array.from(ctx.managedModules(false,null,null,true),x=>x[0]),['transport']);
assert.match(source,/access_decide/);assert.match(source,/'decide'/);assert.match(source,/version:row.version/);
console.log('PASS: owner catalog, isolated module admins, denied members, local authorization endpoints and version checks');

assert.deepEqual(Array.from(ctx.managedModules(false,null,null,false,null,{allowed:true,is_admin:true}),x=>x[0]),['farm']);
assert.equal(ctx.managedModules(false,null,null,false,null,{allowed:false,is_admin:true}).length,0);
