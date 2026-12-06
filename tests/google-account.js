'use strict';
const assert=require('assert'),create=require('../apps/m_tube/google-account').create;
(async()=>{
 let next=null,calls=[],poll=0,clock=0,revoked=false;
 const c={client_id:'test.apps.googleusercontent.com',client_secret:'fixture'};
 const a=create({config:()=>c,now:()=>clock,schedule:(f,ms)=>{next={f,ms};return 1;},cancel:()=>{next=null;},request:async(endpoint,form,token)=>{
  calls.push(endpoint);
  if(endpoint==='device')return {status:200,data:{device_code:'private-device',user_code:'TEST-1234',verification_url:'https://www.google.com/device',expires_in:60,interval:5}};
  if(endpoint==='token'){poll++;if(poll===1)return {status:400,data:{error:'slow_down'}};return {status:200,data:{access_token:'private-token',scope:'https://www.googleapis.com/auth/youtube.readonly'}};}
  if(endpoint==='channel'){assert.equal(token,'private-token');return {status:200,data:{items:[{snippet:{title:'Fixture channel'}}]}};}
  if(endpoint==='revoke'){assert.equal(form.token,'private-token');revoked=true;return {status:200,data:{}};}
 }});
 assert.equal(a.view().state,'signed-out');assert(await a.start());assert.equal(a.view().code,'TEST-1234');assert.equal(next.ms,5000);
 clock+=next.ms;await next.f();assert.equal(next.ms,10000);clock+=next.ms;await next.f();assert.equal(a.view().state,'connected');assert.equal(a.view().channel,'Fixture channel');
 assert(!JSON.stringify(a.view()).includes('private'));assert(await a.signOut());assert(revoked);assert.equal(a.view().state,'signed-out');
 assert(await a.start());a.cancel();assert.equal(next,null);assert.equal(a.view().code,'');
 assert.equal(create({config:()=>null}).view().state,'unconfigured');
 assert.deepEqual(calls,['device','token','token','channel','revoke','device']);
 console.log('Google device authorization: consent code, slow-down, official account read, revoke and cancellation passed with mocked responses.');
})().catch(e=>{console.error(e);process.exitCode=1;});
