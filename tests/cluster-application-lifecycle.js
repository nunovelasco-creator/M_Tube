'use strict';
const assert=require('assert').strict,fs=require('fs'),os=require('os'),path=require('path');
const appPath=path.resolve('dist/m_tube/source/javascript');
const make=require(path.join(appPath,'application')).createApplication;
const makeController=require(path.join(appPath,'cluster-media-controller')).create;
const Canvas=require('../kit/runtime/canvas').Canvas;
async function run(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-cluster-'));
 let pos=0,logs=[],sequence=0,release,blockedClose,picture=true,videoOpens=0,audioOpens=0,stops=0,retirePicture;
 const controller=makeController({Canvas,output:{
  scene:t=>({w:800,h:480}),canShow:t=>true,
  create:t=>{logs.push(['create',t]);return ++sequence;},
  draw:id=>{logs.push(['draw',id]);return true;},drop:id=>logs.push(['drop',id])
 }});
 function open(){audioOpens++;return {done:new Promise(r=>{release=r;}),stop:reason=>{stops++;release({reason});},position:()=>pos,ownsAudioFocus:()=>true};}
 function openVideo(item,o){videoOpens++;let end;retirePicture=()=>o.onPictureRetired();return {done:new Promise(r=>{end=r;}),stop:r=>{stops++;end({reason:r});},position:()=>pos,duration:()=>120,ownsAudioFocus:()=>true,retainAudio:()=>true,resumeVideo:()=>picture,draw:()=>picture};}
 try{
  function opts(sub){const p=path.join(dir,sub);fs.mkdirSync(p);return {dir:p,openAudio:open};}
  const unverified=make({...opts('unverified'),clusterController:controller});
  assert.equal(unverified.setPreference('clusterMediaDestination','both'),false);
  unverified.refreshCluster();await unverified.shutdown();assert.deepEqual(logs,[]);
  const app=make({...opts('verified'),capabilities:{clusterMedia:true},clusterController:controller,
   nativePresentation:{verified:true,allowed:()=>picture,open:openVideo},closePage:()=>new Promise(r=>{blockedClose=r;})});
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
  app.show();assert(await app.choose(song));const id=app.data().media.playbackId;logs=[];
  picture=false;retirePicture();await app.videoFocusLost();await app.hide();
  assert.equal(app.data().media.kind,'audio');assert.equal(app.data().media.playbackId,id);assert.equal(videoOpens,1);assert.equal(audioOpens,1);assert.equal(stops,1);
  assert(!logs.some(x=>x[0]==='drop'||x[0]==='create'),'HUD/DKOMBI retained across focus loss and hide');
  pos=15;logs=[];app.refreshCluster();assert.deepEqual(logs,[['draw',3],['draw',4]],'both cards progress while hidden');
  picture=true;app.show();assert.equal(app.data().media.kind,'video');assert.equal(app.data().media.playbackId,id);assert.equal(videoOpens,1);assert.equal(stops,1);logs=[];
  const shut=app.shutdown();assert.deepEqual(logs,[['drop',3],['drop',4]],'shutdown removes active layers immediately');
  await shut;assert.equal(stops,2);app.refreshCluster();assert.deepEqual(logs,[['drop',3],['drop',4]]);
  console.log('Packaged app: verified opt-in cluster lifecycle, progress, background audio, immediate Power/Shutdown cleanup.');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
