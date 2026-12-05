'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),base=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const Canvas=require('../kit/runtime/canvas').Canvas,make=require(path.join(base,'application')).createApplication,ctrl=require(path.join(base,'cluster-media-controller')).create;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-local-card-'));
const layers=new Map();let id=0,finish,opened,fetches=0;
const controller=ctrl({Canvas,output:{scene:t=>t==='panel'?{w:1920,h:720}:{w:800,h:480},canShow:()=>true,create(t){layers.set(++id,t);return id;},draw(i,p){assert(p.some(v=>v!==0));return true;},drop:i=>layers.delete(i)}});
const app=make({dir,capabilities:{audioProbe:true,clusterMedia:true},clusterController:controller,fetchClusterArtwork(){fetches++;throw Error('must not fetch');},openAudio(item){opened=item;return {position:()=>1,ownsAudioFocus:()=>true,done:new Promise(r=>{finish=r;}),stop:r=>finish({reason:r})};}});
const cv={own:true,fillRect(){},roundRect(){},line(){},quad(){},text(){}};
(async()=>{
 try{
  app.setPreference('clusterMediaDestination','both');app.setPreference('hudCover','on');app.setPreference('kombiCover','on');app.setPreference('hudProgress','off');app.setPreference('kombiProgress','off');
  app.draw(cv);assert(app.activate('rail-settings'));app.draw(cv);assert(app.activate('settings-about'));app.draw(cv);assert(app.activate('option-audioProbe'));for(let i=0;i<30;i++)await Promise.resolve();
  assert(opened.localProbe&&opened.clusterProbe);assert.deepEqual([...layers.values()].sort(),['hud','panel']);assert.equal(fetches,0);
  await app.shutdown();assert.equal(layers.size,0);assert.equal(app.data().history.length,0);
  console.log('Local sound test sends actual static artwork to both selected service targets, without network or history.');
 }finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
