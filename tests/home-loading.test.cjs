const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Element{before(){}constructor(tag){this.tag=tag;this.children=[];this.style={};}append(...v){this.children.push(...v);}setAttribute(){}replaceChildren(...v){this.children=v;}}
const root=new Element('main');
const ctx=vm.createContext({document:{querySelectorAll:()=>[],createElement:t=>new Element(t),querySelector:()=>root},setTimeout:(fn)=>setTimeout(fn,30),clearTimeout,loadModule:()=>new Promise(()=>{})});
const code=fs.readFileSync('js/modules.js','utf8').replaceAll('export ','').replaceAll('import(', 'loadModule(');
vm.runInContext(code,ctx);
ctx.client={rpc:async name=>{assert.equal(name,'core_get_module_catalog');return{data:['foundation','education','farm','logistics'].map(code=>({code,name:code}))};}};
(async()=>{
const pending=vm.runInContext('showModules(client,{platform_role:"system_owner"},"home")',ctx);
await new Promise(r=>setImmediate(r));
const cards=root.children.find(e=>e.style.display==='contents');
assert.ok(cards,'Catalogue renders before remote checks complete');
assert.equal(cards.children.filter(e=>e.tag==='a'||e.tag==='article').length,5);
assert.ok(cards.children.some(e=>e.href==='./users.html'));
assert.ok(!cards.children.some(e=>e.href==='./ims.html'));
assert.match(JSON.stringify(cards.children[2]),/Loading permissions/);
await pending;
assert.match(JSON.stringify(cards.children[2]),/Service unavailable/);
assert.equal(root.children[0].textContent,'');
console.log('PASS: stalled external modules cannot hide catalogue or owner administration; unverified access stays blocked and refresh completes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
