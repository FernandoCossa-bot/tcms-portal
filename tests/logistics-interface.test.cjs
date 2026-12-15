// The original dashboard runs in the warehouse application. Test its Portal contract here.
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const source=fs.readFileSync(__dirname+'/../js/logistics-native-rpc.js');
 const {nativeLogisticsRpc:rpc}=await import('data:text/javascript;base64,'+source.toString('base64'));
 for(const level of [0,1,2,3,4]){
   const request=async action=>{
     assert.equal(action,'access');
     return {allowed:level>0,level,role:'TEST',protected_owner:false};
   };
   if(!level)await assert.rejects(rpc(request,'get_my_role'),/not assigned/);
   else assert.equal((await rpc(request,'get_my_role')).level_number,level);
 }
 const echo=async(action,payload)=>({action,payload});
 assert.deepEqual(await rpc(echo,'ims_warehouse',{p_operation:'inventory',p_payload:{warehouse:3}}),
   {action:'warehouse_api',payload:{op:'inventory',args:{warehouse:3}}});
 assert.deepEqual(await rpc(echo,'review_workflow_request',{p_id:2,p_version:5,p_decision:'approve',p_note:'test'}),
   {action:'review_request',payload:{id:2,version:5,decision:'approve',note:'test'}});
 await assert.rejects(rpc(async()=>[],'assign_role',{p_email:'unknown@example.invalid'}),/No verified/);
 await assert.rejects(rpc(async()=>{throw Error('Access denied')},'add_item'),/Access denied/);
 await assert.rejects(rpc(echo,'unknown'),/Unsupported/);
 console.log('PASS warehouse role mapping, inventory, approval, denied operations and missing membership');
})().catch(error=>{console.error(error);process.exitCode=1});
