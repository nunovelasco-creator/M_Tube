'use strict';
let bad=0;
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
(async()=>{
for(const edition of ['m_tube','m_tube_g']){
 const req=n=>require(path.resolve('dist',edition,'source/javascript',n)),id='DemoVideo01';
 const engine=req('tubehaus-direct-engine'),server=req('tubehaus-external'),journal=req('technical-log');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-v172-'));
 try{
 const log=journal.create({dir}),trace=(stage,code,level)=>log.add(stage,code,level);
 let calls=0;
 const base={videoDetails:{videoId:id,lengthSeconds:'120'},playabilityStatus:{status:'OK'},streamingData:{adaptiveFormats:[]}};
 for(const [reason,expected] of [
 ['Video unavailable on this device','client-unsupported'],
 ['This video is not available in your country','region-restricted'],
 ['This video contains copyright content','rights-restricted'],
 ['Sign in to confirm you are not a bot','auth-required'],
 ['Age-restricted video','age-restricted'],
 ['This is a private video','private'],
 ['This video has been removed','removed'],
 ['Members only','entitlement-required'],
 ['Unknown SECRET https://example.test/token','unplayable']
 ]){
  const payload={...base,playabilityStatus:{status:'UNPLAYABLE',errorScreen:{playerErrorMessageRenderer:{reason:{runs:[{text:reason}]},subreason:{simpleText:'SECRET'}}}}};
  for(const op of ['stream','sabr']){
   calls=0;const o={allowed:()=>true,legacy:true,log:trace,fetch:()=>{calls++;return {promise:Promise.resolve(Buffer.from(JSON.stringify(payload))),cancel(){}}}};
   await assert.rejects(engine.execute(op,[id],o).promise,e=>e.code==='tubehaus-playback-denied-'+expected);assert(calls>=1);
  }
 }
 const o={server:'https://tube.example:8443',allowed:()=>true,log:trace};
 const response=d=>()=>({promise:Promise.resolve(Buffer.from(JSON.stringify(d))),cancel(){}});
 assert(await server.health({...o,fetch:response({ok:true})}).promise);
 await assert.rejects(server.start(id,'av',{...o,fetch:response({videoId:id,playabilityStatus:{status:'UNPLAYABLE'}})}).promise,/server-playback-denied/);
 await assert.rejects(server.start(id,'av',{...o,fetch:()=>({promise:Promise.reject(Object.assign(Error('SECRET'),{code:'HTTP_401'})),cancel(){}})}).promise,/server-auth-required/);
 await assert.rejects(server.start(id,'av',{...o,fetch:response({videoId:id,lengthSeconds:120,adaptiveFormats:[]})}).promise,/server-format-unavailable/);
 const stored=journal.create({dir}).entries();
 for(const code of ['PLAYER_STATUS_UNPLAYABLE','PLAYER_REASON_REGION_RESTRICTED','PLAYER_REASON_CLIENT_UNSUPPORTED','PLAYER_REASON_UNSPECIFIED','tubehaus-playback-denied-client-unsupported','SERVER_HEALTH_OK','tubehaus-server-auth-required'])assert(stored.some(x=>x.code===code),code);
 assert(stored.some(x=>x.stage==='TUBEHAUS_V13'));assert(stored.some(x=>x.stage==='TUBEHAUS_SERVER'));
 assert(!JSON.stringify(stored).includes('SECRET'));assert(!JSON.stringify(stored).includes('https://'));assert(!stored.some(x=>x.code==='UNCLASSIFIED'));
 log.add('TUBEHAUS_V12','SECRET https://example.test/token','ERROR');assert.equal(log.entries()[0].code,'UNCLASSIFIED');
 assert.equal(bad,0,'mismatches');console.log(edition+' V1.7.2 provider reason, persisted journal, server errors, refusal integrity and privacy passed');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
})().catch(e=>{console.error(e);process.exitCode=1;});
