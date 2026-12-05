'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),base=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const Canvas=require('../kit/runtime/canvas').Canvas,make=require(path.join(base,'application')).createApplication,ctrl=require(path.join(base,'cluster-media-controller')).create;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-kombi-preview-'));
const layers=new Map();let id=0,uploads=0,allowed=true;
const controller=ctrl({Canvas,output:{scene:t=>t==='panel'?{w:1920,h:720}:{w:800,h:480},canShow:()=>allowed,create(t,r){layers.set(++id,{t,r});return id;},draw(i,p){assert(p.some(v=>v!==0));uploads++;return true;},drop:i=>layers.delete(i)}});
const app=make({dir,capabilities:{clusterMedia:true},clusterController:controller,openAudio(){throw Error('preview must not start audio');},fetchClusterArtwork(){throw Error('preview must not use network');}});
const cv={own:true,fillRect(){},roundRect(){},line(){},quad(){},text(){}};
function press(k){app.draw(cv);assert(app.activate(k),k);}
(async()=>{
 try{
 press('rail-settings');press('settings-clusterMedia');
 assert.equal(app.data().prefs.clusterMediaDestination,'off');
 press('option-kombiPreview');assert(app.data().kombiPreview);assert.deepEqual([...layers.values()].map(l=>l.t),['panel']);
 const u=uploads;app.refreshCluster();assert.equal(uploads,u);
 press('option-kombiCover');assert(uploads>u);
 allowed=false;app.refreshCluster();assert.equal(layers.size,0);
 allowed=true;app.refreshCluster();assert.equal(layers.size,1);
 press('option-kombiPreview');assert.equal(layers.size,0);
 press('option-kombiPreview');press('settings-next');assert.equal(layers.size,0);assert(!app.data().kombiPreview);
 press('settings-prev');press('option-kombiPreview');app.stopHudAlignment();assert.equal(layers.size,0);
 press('option-kombiPreview');await app.hide();assert.equal(layers.size,0);app.show();assert(!app.data().kombiPreview);
 press('option-kombiPreview');await app.powerOff();assert.equal(layers.size,0);
 assert(!('kombiPreview' in JSON.parse(fs.readFileSync(path.join(dir,'preferences-v3.json')))));
 console.log('DKOMBI physical sample card: independent of media destination and network, updates preferences, clears on page exit/focus loss/power.');
 }finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
