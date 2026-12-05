'use strict';
// Exercise the shipped entry and the separately injected bench adapter.
// No real network, BMW services, or vehicle reads are used.
const assert=require('assert').strict,fs=require('fs'),os=require('os'),path=require('path'),Module=require('module');
const appPath=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const entryPath=path.join(appPath,'app.js'),id7=path.join(appPath,'id7-video.js');
const originalLoad=Module._load,dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-video-entry-'));
const record=require(path.join(appPath,'kit/record'));
const track={id:'abcdefghijk',title:'Video de ensaio',seconds:120};
let application,entry,opens=0,last,focus=true,focusChanged,grant=true;
const context={
 dataDir:dir,ui:{isVisible:()=>true,hasFocus:()=>focus,onFocus(cb){focusChanged=cb;}},
 display:{gpu:{ready:true,native:true,front:true,onScreen:true,info:{frontGate:true,video:true},dropVideo(){}}},
 signals:{proxy(){assert.fail('must not read any car signal to accept or reject a test selection');},call(){assert.fail('must not call audio services in this bench');}},
 loop(){}
};
Module._load=function(spec,parent,main){
 const source=parent&&parent.filename;
 if(source===entryPath){
  if(spec==='./kit/mgu')return {run(o){entry=o;}};
  if(spec==='./kit/record')return record;
  if(spec==='./native-host'){
   const host=originalLoad.call(this,spec,parent,main);
   return {start(...args){assert.deepEqual(args,[context,record]);application=host.start(...args);}};
  }
 }
 if(source===id7&&spec==='./youtube-av')return {start(id,o){
  opens++;let ended;
  last={id,o,stop:null};
  return {done:new Promise(done=>{ended=done;}),stop(reason){last.stop=reason;ended({reason});},draw:()=>true};
 }};
 return originalLoad.call(this,spec,parent,main);
};
async function run(){
 let bench;
 try{
  require(entryPath);await entry.start(context);
  assert.equal(await application.choose(track),false);
  assert.equal(application.data().media.error,'video-native-unavailable');
  assert.equal(opens,0,'renderer/focus alone must not start a media request');
  await application.shutdown();
  const host=require(path.join(appPath,'native-host'));
  bench=host.start(context,record,{verified:true,canPresentVideo:()=>grant});
  assert.equal(await bench.choose(track),true);
  assert.equal(last.id,track.id);assert.equal(last.o.source,'auto-quickjs');
  assert.equal(opens,1);assert(last.o.allowed());
  focus=false;focusChanged('MAIN',false);
  assert(!last.o.allowed());
  await bench.shutdown();
  assert.equal(last.stop,'hmi-focus-lost');
  console.log('Packaged entry never mistakes a compatible renderer for the OEM surface; injected bench path opens and releases the correct video.');
 }finally{Module._load=originalLoad;if(bench)await bench.shutdown();if(application)await application.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
