'use strict';
const assert=require('assert').strict,fs=require('fs'),os=require('os'),path=require('path');
const appPath=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const make=require(path.join(appPath,'application')).createApplication;
const makeController=require(path.join(appPath,'cluster-media-controller')).create;
const Canvas=require('../kit/runtime/canvas').Canvas;
async function run(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-cluster-'));
 let pos=0,logs=[],sequence=0,release,blockedClose;
 const controller=makeController({Canvas,output:{
  scene:t=>({w:800,h:480}),canShow:t=>true,
  create:t=>{logs.push(['create',t]);return ++sequence;},
  draw:id=>{logs.push(['draw',id]);return true;},drop:id=>logs.push(['drop',id])
 }});
 function open(){return {done:new Promise(r=>{release=r;}),stop:reason=>release({reason}),position:()=>pos,ownsAudioFocus:()=>true};}
 try{
  function opts(sub){const p=path.join(dir,sub);fs.mkdirSync(p);return {dir:p,openAudio:open};}
  const unverified=make({...opts('unverified'),clusterController:controller});
  assert.equal(unverified.setPreference('clusterMediaDestination','both'),false);
  unverified.refreshCluster();await unverified.shutdown();assert.deepEqual(logs,[]);
  const app=make({...opts('verified'),capabilities:{clusterMedia:true},clusterController:controller,
   closePage:()=>new Promise(r=>{blockedClose=r;})});
  assert(app.setPreference('clusterMediaDestination','both'));assert(app.setPreference('kombiCover','off'));
  const song={id:'abcdefghijk',title:'Música de teste',seconds:120};
  assert(await app.audio(song));
  assert.deepEqual(logs,[['create','panel'],['draw',1],['create','hud'],['draw',2]]);
  logs=[];app.refreshCluster();assert.deepEqual(logs,[]);
  pos=7;app.refreshCluster();assert.deepEqual(logs,[['draw',1],['draw',2]]);
  logs=[];await app.hide();assert.deepEqual(logs,[],'ordinary app hide preserves active audio card');
  const closing=app.powerOff();assert.deepEqual(logs,[['drop',1],['drop',2]],'drop synchronously before closing');
  app.refreshCluster();await Promise.resolve();blockedClose();await closing;
  assert.deepEqual(logs,[['drop',1],['drop',2]]);
  app.show();assert(await app.audio(song));logs=[];
  const shut=app.shutdown();assert.deepEqual(logs,[['drop',3],['drop',4]],'shutdown removes active layers immediately');
  await shut;app.refreshCluster();assert.deepEqual(logs,[['drop',3],['drop',4]]);
  console.log('Packaged app: verified opt-in cluster lifecycle, progress, background audio, immediate Power/Shutdown cleanup.');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
