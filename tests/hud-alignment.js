'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const src=path.resolve('dist/m_tube/source/javascript');
const make=require(path.join(src,'application')).createApplication;
const makeController=require(path.join(src,'cluster-media-controller')).create;
const {Canvas}=require('../kit/runtime/canvas');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-align-'));
 const live=new Map();let sequence=0,permitted=true,uploads=0;
 const ctrl=makeController({Canvas,output:{
  scene:t=>t==='panel'?{w:1920,h:720}:{w:800,h:480},
  canShow:t=>t==='panel'||permitted,
  create:(t,r)=>(live.set(++sequence,{t,r}),sequence),
  draw:(id,bytes)=>{assert(bytes.some((x,i)=>i%4===3&&x===255));uploads++;return true;},drop:id=>live.delete(id)
 }});
 const app=make({dir,capabilities:{clusterMedia:true},clusterController:ctrl,openAudio:()=>{throw Error('alignment never starts audio');}});
 const cv={own:true,fillRect(){},roundRect(){},line(){},quad(){},text(){}};
 function press(id){app.draw(cv);assert(app.activate(id),id);}
 const hud=()=>[...live.values()].find(x=>x.t==='hud');
 try{
  press('rail-settings');press('settings-clusterMedia');press('settings-next');press('settings-next');
  assert.equal(app.data().hudAlignment,false);assert.equal(live.size,0);
  press('option-hudAlignment');assert.equal(app.data().hudAlignment,true);assert(hud());
  assert.equal(live.size,1,'HUD only without playback, even with display mode off');
  const start={...hud().r},u=uploads;app.refreshCluster();assert.equal(uploads,u,'static pixels not uploaded again');
  press('option-hudMediaX');assert(hud().r.x>start.x);
  assert(app.setPreference('hudMediaWidth','70%'));assert(hud().r.w>start.w);assert.equal(hud().r.h,start.h);
  assert(app.setPreference('hudMediaHeight','90%'));assert(hud().r.h>start.h);assert.equal(hud().r.w,252);
  assert(app.setPreference('hudMediaWidth','auto'));assert(app.setPreference('hudMediaHeight','auto'));
  assert(app.setPreference('hudMediaSize','20%'));
  assert(app.setPreference('hudMediaX','120'));assert(app.setPreference('hudMediaY','120'));
  const prev={...hud().r};
  assert(app.setPreference('hudMediaX','250'));assert(app.setPreference('hudMediaY','250'));
  assert(hud().r.x>prev.x&&hud().r.y>prev.y);
  assert(hud().r.x>=362&&hud().r.y+hud().r.h===378,'right-hand position extends down without covering reference speed zone');
  assert(!('hudAlignment' in JSON.parse(fs.readFileSync(path.join(dir,'preferences-v3.json')))));
  permitted=false;app.refreshCluster();assert(!hud(),'alignment never bypasses the display grant');
  permitted=true;app.refreshCluster();assert(hud());
  press('option-hudAlignment');assert(!hud());
  press('option-hudAlignment');app.stopHudAlignment();assert(!hud(),'losing app focus hides the image');
  press('option-hudAlignment');press('settings-next');assert(!hud(),'leaving position settings hides the image');
  press('settings-prev');assert.equal(app.data().hudAlignment,false);
  press('option-hudAlignment');await app.hide();assert(!hud(),'hiding the app removes the image');
  app.show();assert(!hud(),'no automatic restart of alignment');
  console.log('HUD static calibration: nudge and scale, no playback or persisted toggle, respects revocation and cleans up.');
 }finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
