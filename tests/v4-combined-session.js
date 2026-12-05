'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const {createApplication}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/application'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-v4-'));
async function run(){
 const snapshots=[],opened=[];let permit=true;
 const open=kind=>(item,o)=>{let end;const h={kind,item,done:new Promise(r=>{end=r;}),stop:reason=>end({reason}),position:()=>17,ownsAudioFocus:()=>o.allowed(),draw:()=>true};opened.push(h);return h;};
 const app=createApplication({dir:root,capabilities:{videoQuality:true,clusterMedia:true},
  openAudio:open('audio'),nativePresentation:{verified:true,allowed:()=>permit,open:open('video')},
  clusterController:{update(p,s){snapshots.push({prefs:p,state:s.state,kind:s.kind,item:s.item,position:s.position});},clear(){snapshots.push({state:'cleared'});},close(){snapshots.push({state:'closed'});}}});
 const track={id:'abcdefghijk',title:'Faixa',author:'Artista',seconds:120};
 try{
  assert(app.setPreference('clusterMediaDestination','both'));assert(app.setPreference('quality','480'));
  assert(await app.choose(track));
  const last=()=>snapshots[snapshots.length-1];
  assert.equal(last().kind,'video');assert.equal(last().item.id,track.id);assert.equal(last().position,17);
  await app.hide();assert.equal(last().kind,'audio');assert.equal(last().item.id,track.id);assert.equal(opened.length,2);
  app.show();permit=false;assert.equal(await app.choose(track),false);assert.equal(app.data().media.kind,'audio');assert.equal(app.data().media.state,'playing');
  const power=app.powerOff();assert.equal(last().state,'cleared');await power;
  await app.shutdown();assert.equal(last().state,'closed');
 }finally{await app.shutdown();}
}
run().then(()=>console.log('Combined video/audio session and cluster lifecycle passed with bench adapters'),e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
