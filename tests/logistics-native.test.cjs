const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.argv[2]||path.resolve(__dirname,'..');
const mapping=fs.readFileSync(path.join(root,'js/logistics-native-rpc.js'),'utf8').replace('export async function','async function');
const source=fs.readFileSync(path.join(root,'js/module-launch.js'),'utf8').replace(/^import .*;\r?\n/gm,'');
(async()=>{
 let calls=[],listener,open,allowed=true,posted=[],userId='u';
 const child={postMessage:(data,origin)=>posted.push({data,origin})};const status={};const button={contentWindow:child};
 const ctx=vm.createContext({console,URL,Error,JSON,document:{querySelector:s=>s==='#launch-status'?status:button},window:{addEventListener:(n,f)=>listener=f,open:()=>child},SUPABASE_URL:'portal',SUPABASE_PUBLISHABLE_KEY:'public',createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'DO-NOT-LEAK',refresh_token:'NEVER-SEND',user:{id:userId,email:'u@example.invalid'}}}})},rpc:async()=>({data:{user_id:'u',can_enter:allowed}})}),fetch:async(url,opts)=>{const body=JSON.parse(opts.body);calls.push(body);let data={allowed:true,level:4,role:'ADMIN',protected_owner:true,workflow_version:3};if(body.action==='stock')data=[{id:1,name:'Paper'}];if(body.action==='queue')data=[{portal_id:'target',email:'test@example.invalid',version:3,role_code:'VIEWER'}];return {ok:true,json:async()=>({data})};}});
 vm.runInContext(mapping+'\n'+source,ctx);await new Promise(r=>setImmediate(r));assert.equal(button.src,'https://adrianochivulele01.github.io/item-movement-system/?tcms=1');calls=[];
 await listener({origin:'https://evil.invalid',source:child,data:{channel:'tcms-item-movement-v1',id:'1',method:'session'}});assert.equal(posted.length,0);
 await listener({origin:'https://adrianochivulele01.github.io',source:{},data:{channel:'tcms-item-movement-v1',id:'1',method:'session'}});assert.equal(posted.length,0);
 const message=(id,method,params)=>listener({origin:'https://adrianochivulele01.github.io',source:child,data:{channel:'tcms-item-movement-v1',id,method,params}});
 await message('2','session');assert.equal(posted[0].data.data.user.id,'u');assert(!JSON.stringify(posted).includes('DO-NOT-LEAK'));assert(!JSON.stringify(posted).includes('NEVER-SEND'));
 await message('role','rpc',{name:'get_my_role'});assert.equal(posted.at(-1).data.data.protected_owner,true);assert.equal(posted.at(-1).data.data.workflow_version,3);
 await message('3','rpc',{name:'list_items'});assert.equal(posted.at(-1).data.data[0].name,'Paper');
 await message('4','rpc',{name:'assign_role',args:{p_email:'TEST@example.invalid',p_role_code:'OPERATOR'}});assert.equal(calls.at(-1).action,'decide');assert.equal(calls.at(-1).payload.portal_id,'target');assert.equal(calls.at(-1).payload.version,3);
 await message('5','rpc',{name:'update_movement',args:{p_id:1,p_quantity:8,p_previous_quantity:4}});assert.equal(calls.at(-1).payload.previous_quantity,4);
 await message('warehouse','rpc',{name:'ims_warehouse',args:{p_operation:'list_warehouses',p_payload:{warehouse_id:4}}});assert.equal(calls.at(-1).action,'warehouse_api');assert.equal(calls.at(-1).payload.op,'list_warehouses');assert.equal(calls.at(-1).payload.args.warehouse_id,4);
 await message('warehouse-empty','rpc',{name:'ims_warehouse',args:{p_operation:'list_warehouses'}});assert.equal(JSON.stringify(calls.at(-1).payload.args),'{}');
 await message('workflow-list','rpc',{name:'list_workflow_requests'});assert.equal(calls.at(-1).action,'requests');
 await message('movement-request','rpc',{name:'request_stock_movement',args:{p_request_id:'dedupe-1',p_item_id:2,p_movement_type:'OUT',p_quantity:3,p_reason:'Test'}});assert.equal(calls.at(-1).action,'request_movement');assert.equal(calls.at(-1).payload.request_id,'dedupe-1');assert.equal(calls.at(-1).payload.quantity,3);
 await message('member-request','rpc',{name:'request_member',args:{p_request_id:'dedupe-2',p_email:'test@example.invalid',p_role_code:'VIEWER',p_reason:'Test'}});assert.equal(calls.at(-1).action,'request_member');assert.equal(calls.at(-1).payload.role,'VIEWER');
 await message('review','rpc',{name:'review_workflow_request',args:{p_id:8,p_version:4,p_decision:'approved',p_note:'Test'}});assert.equal(calls.at(-1).action,'review_request');assert.equal(calls.at(-1).payload.version,4);assert.equal(calls.at(-1).payload.decision,'approved');
 const count=calls.length;await message('6','rpc',{name:'arbitrary_sql'});assert.equal(calls.length,count);assert(posted.at(-1).data.error);
 allowed=false;await message('7','rpc',{name:'list_items'});assert(posted.at(-1).data.denied);assert.equal(calls.length,count);
 allowed=true;userId='other-user';await message('8','rpc',{name:'list_items'});assert(posted.at(-1).data.denied);assert.equal(calls.length,count);
 console.log('PASS: native module RPC mapping, versioned decisions, edit conflicts, exact origin/window checks, no token disclosure, unsupported operations and disabled Portal accounts refused.');
})().catch(e=>{console.error(e);process.exitCode=1});

