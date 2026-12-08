import test from 'node:test';
import assert from 'node:assert/strict';
import {createEducationAuthorization} from '../js/education-authorization.mjs';
const callback='https://11244041-ux.github.io/Education-attendance-system./portal-callback.html';
function fixture() {
 const f={user:'user-1',allowed:true,calls:[],details:{authorization_id:'request-1',client:{id:'client-1',name:'Education'},user:{id:'user-1'},redirect_uri:callback,scope:'openid profile email'}};
 const auth={getUser:async()=>({data:{user:{id:f.user}}}),oauth:{
   getAuthorizationDetails:async()=>({data:f.details}),
   approveAuthorization:async(id,options)=>{f.calls.push({id,options});return {data:{redirect_url:callback+'?code=test&state=test'}};},
   denyAuthorization:async()=>({data:{redirect_url:callback+'?error=access_denied&state=test'}})}};
 f.controller=createEducationAuthorization({auth,getContext:async()=>({user_id:f.user,can_enter:f.allowed}),clientId:'client-1',callback});return f;
}
test('approved client can consent without granting Education roles',async()=>{
 const f=fixture();assert.equal((await f.controller.inspect('request-1')).clientName,'Education');
 assert.match(await f.controller.decide(true),/code=test/);assert.equal(f.calls[0].options.skipBrowserRedirect,true);
 await assert.rejects(f.controller.decide(true),/pending/);
});
test('inactive Portal account cannot consent',async()=>{const f=fixture();f.allowed=false;await assert.rejects(f.controller.inspect('request-1'),/requirements/);});
test('other OAuth client rejected',async()=>{const f=fixture();f.details.client.id='other';await assert.rejects(f.controller.inspect('request-1'),/approved/);});
test('external redirect rejected',async()=>{const f=fixture();f.details={redirect_url:'https://example.org/?code=x'};await assert.rejects(f.controller.inspect('request-1'),/redirect/);});
test('unexpected scopes rejected',async()=>{const f=fixture();f.details.scope='openid admin';await assert.rejects(f.controller.inspect('request-1'),/permissions/);});
test('account switch between review and consent rejected',async()=>{const f=fixture();await f.controller.inspect('request-1');f.user='user-2';await assert.rejects(f.controller.decide(true),/changed/);assert.equal(f.calls.length,0);});
test('suspension between review and consent rejected',async()=>{const f=fixture();await f.controller.inspect('request-1');f.allowed=false;await assert.rejects(f.controller.decide(true),/requirements/);assert.equal(f.calls.length,0);});
test('refusal returns only approved callback',async()=>{const f=fixture();await f.controller.inspect('request-1');assert.match(await f.controller.decide(false),/access_denied/);assert.equal(f.calls.length,0);});
