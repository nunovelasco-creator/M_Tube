'use strict';
// Run from repository root after building the sdk-free candidate package.
const assert=require('assert'), fs=require('fs'), os=require('os'), path=require('path');
const appPath=path.resolve('dist/m_tube/source/javascript');
const req=n=>require(path.join(appPath,n));
async function run(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-av-check-'));
 try{
  let connect=0, disconnect=[], played=0, isConnected=false, releaseAt=0;
  const am={getValue:async()=>{if(releaseAt&&Date.now()>=releaseAt){isConnected=false;releaseAt=0;}return isConnected?[{mainConnectionID:41,sourceID:1046,sinkID:1024,connectionState:releaseAt?'CS_DISCONNECTING':'CS_CONNECTED'}]:[];}};
  const mp={getValue:async field=>field==='playerState'?'PLAYER_STATE_PLAY':{elapsed:300}};
  const probe=()=>req('aac-file').startProbe({root,allowed:()=>true,open:o=>req('native-audio').startNativeAudio(Object.assign({},o,{sig:{
   proxy:async iface=>iface.endsWith('CommandControl')?am:mp,
   call:async (_,method,arg)=>{
    if(method==='getListMainSources')return [{name:'OapGenericMedia',sourceID:1046}];
    if(method==='getListMainSinks')return [{name:'MediaSinkFront',sinkID:1024}];
    if(method==='connect'){assert(!isConnected,'must not connect before previous route is released');connect++;if(connect===1)return {amError:'E_NOT_POSSIBLE'};isConnected=true;return {amError:'E_OK',mainConnectionID:41};}
    if(method==='playFile'){played++;assert(fs.existsSync(arg.path));return {EntError:'OK'};}
    if(method==='disconnect'){releaseAt=Date.now()+700;disconnect.push(arg.mainConnectionID);}
    return {};
   }
  }}))});
  const audio=probe();
  const until=Date.now()+4000;
  while(!audio.ownsAudioFocus()&&Date.now()<until)await new Promise(r=>setTimeout(r,25));
  assert(audio.ownsAudioFocus(),'tone reached the simulated BMW route');
  assert(Number.isFinite(audio.duration())&&audio.duration()>0,'validated audio duration is exported to the session');
  audio.stop('power');
  assert.deepStrictEqual(await audio.done,{reason:'power'});
  assert.strictEqual(connect,2);assert.strictEqual(played,1);assert.deepStrictEqual(disconnect,[41]);assert(!isConnected,'done must follow actual release');
  const next=probe(),nextUntil=Date.now()+4000;while(!next.ownsAudioFocus()&&Date.now()<nextUntil)await new Promise(r=>setTimeout(r,25));assert(next.ownsAudioFocus());next.stop('power');await next.done;assert.strictEqual(played,2);assert.deepStrictEqual(disconnect,[41,41]);
  let resolveKeyboard,lookups=0,calls=0,errors=0;
  const app=req('application').createApplication({dir:root,
   openAudio:()=>{throw Error('not used')},
   search:()=>{lookups++;return Promise.resolve([]);},
   spell:()=>new Promise(r=>{resolveKeyboard=r;}),
   closePage:()=>{calls++;if(calls===1)return Promise.reject(Error('mock rejected close'));},
   logError:()=>{errors++;}
  });
  const result=app.search();
  assert.strictEqual(await app.powerOff(),false);
  assert.strictEqual(errors,1);assert(app.visible());
  resolveKeyboard('late query');
  assert.strictEqual(await result,false);assert.strictEqual(lookups,0);
  assert.strictEqual(await app.powerOff(),true);assert(!app.visible());
  app.show();assert(app.visible());assert.strictEqual(app.data().query,'');
  console.log('Packaged AAC probe, transient route retry, owned route cleanup and close/reopen race: passed');
 }finally{
  function rm(d){for(const name of fs.readdirSync(d)){const p=path.join(d,name);if(fs.lstatSync(p).isDirectory())rm(p);else fs.unlinkSync(p);}fs.rmdirSync(d);}
  rm(root);
 }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
