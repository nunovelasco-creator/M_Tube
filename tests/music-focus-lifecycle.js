'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const {createApplication}=require('../apps/m_tube/application');
const {create}=require('../apps/m_tube/music-focus');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-music-focus-'));
 let acquired=0,released=0,stopped=0,app,resolveAcquire;
 const port={verified:true,acquire(spec){acquired++;assert.deepStrictEqual(spec,{usage:'music',duration:'application',preserveSafetyAudio:true});return Promise.resolve({release(){assert(stopped>0);released++;}});}};
 const tick=()=>new Promise(r=>setImmediate(r));
 try{
  app=createApplication({dir,musicFocusPort:port,openAudio:()=>{let finish;return {done:new Promise(r=>{finish=r;}),stop:r=>{stopped++;finish({reason:r});},ownsAudioFocus:()=>true};}});
  app.show();await tick();assert.equal(acquired,1);
  const a={id:'abcdefghijk',title:'One'},b={id:'bcdefghijkl',title:'Two'};
  assert(await app.audio(a));await app.hide();app.show();assert(await app.audio(b));assert.equal(acquired,1);assert.equal(released,0);
  await app.powerOff();assert.equal(released,1);assert.equal(stopped,2);
  app.show();await tick();assert.equal(acquired,2);await app.shutdown();assert.equal(released,2);app=null;
  let lateRelease=0;const m=create({port:{verified:true,acquire:()=>new Promise(r=>{resolveAcquire=r;})}});
  const opening=m.activate();await tick();const closing=m.release();resolveAcquire({release(){lateRelease++;}});await opening;await closing;assert.equal(lateRelease,1);
  let unverifiedCalled=0;const unknown=create({port:{verified:false,acquire(){unverifiedCalled++;}}});assert.equal(await unknown.activate(),false);assert.equal(unverifiedCalled,0);await unknown.release();
  console.log('Music focus lease: start, navigation, track replacement, shutdown, reopen and late acquisition passed (qualified mock port).');
 }finally{if(app)await app.shutdown();for(const n of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,n));fs.rmdirSync(dir);}
})().catch(e=>{console.error(e);process.exitCode=1;});
