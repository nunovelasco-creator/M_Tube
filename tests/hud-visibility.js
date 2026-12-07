'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const {Canvas}=require('../kit/runtime/canvas');
const base=path.resolve('dist/m_tube/source/javascript'),settings=require(path.join(base,'settings-model')),make=require(path.join(base,'cluster-media-controller')).create;
const {createSession}=require(path.join(base,'session'));
const now={value:0},scheduled=new Map();let seq=0,layerId=0;
const clock={now:()=>now.value,set(fn,delay){const id=++seq;scheduled.set(id,{fn,at:now.value+delay});return id;},clear:id=>scheduled.delete(id)};
function advance(ms){now.value+=ms;for(const [id,t] of Array.from(scheduled.entries()))if(t.at<=now.value&&scheduled.delete(id))t.fn();}
const layers=new Map(),permit={hud:true,panel:true};
const ctrl=make({Canvas,clock,output:{scene:t=>t==='hud'?{w:800,h:480}:{w:1920,h:720},canShow:t=>permit[t],create(t){layers.set(++layerId,t);return layerId;},draw:()=>true,drop:id=>layers.delete(id)}});
const exists=t=>Array.from(layers.values()).includes(t);
const prefs=settings.values({clusterMediaDestination:'both',hudMediaVisibility:'5',hudCover:'off',hudShade:'off',hudProgress:'on',kombiProgress:'on'});
let p=0,playback=1,item={id:'abcdefghijk',title:'Faixa',seconds:120},status='playing';
function snap(){return {state:status,position:p,playbackId:playback,item};}
function update(align){ctrl.update(prefs,snap(),null,align);}
(async()=>{
 assert.equal(settings.values().hudMediaVisibility,'always');assert(!settings.valid('hudMediaVisibility','4'));
 for(const v of ['always','5','10','15','20','30','60'])assert(settings.valid('hudMediaVisibility',v));
 // Persistence in the packaged settings store.
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-hud-time-'));
 try{const store=require(path.join(base,'settings-store'));const app=require(path.join(base,'application')).createApplication({dir,capabilities:{clusterMedia:true},openAudio:()=>{throw Error('unused');}});
  assert(app.setPreference('hudMediaVisibility','20'));await app.shutdown();
  const next=require(path.join(base,'application')).createApplication({dir,capabilities:{clusterMedia:true},openAudio:()=>{throw Error('unused');}});
  assert.equal(next.data().prefs.hudMediaVisibility,'20');await next.shutdown();
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
 p=null;update();assert(!exists('hud'));assert.equal(scheduled.size,0);
 p=0;update();assert(exists('hud')&&exists('panel'));assert.equal(scheduled.size,1);
 advance(4999);p=80;update();assert(exists('hud'),'seek must not change deadline');
 advance(1);assert(!exists('hud')&&exists('panel'),'expiry without another UI tick');update();assert(!exists('hud'),'refresh cannot rearm');
 const panelId=Array.from(layers.entries()).find(e=>e[1]==='panel')[0];
 for(let i=0;i<12;i++){advance(5000);p=81+i;update();assert(!exists('hud'),'expired HUD must stay hidden for this playback');assert.equal(layers.get(panelId),'panel','DKOMBI must retain the same layer and continue independently of HUD timeout');}

 playback++;p=0;update();assert(exists('hud'),'same item deliberately replayed');
 advance(1000);permit.hud=false;update();assert(!exists('hud')&&exists('panel'));
 advance(1000);permit.hud=true;update();assert(exists('hud'),'resume remainder only');
 advance(3000);assert(!exists('hud'));update();assert(!exists('hud'));
 playback++;permit.hud=false;update();advance(5000);permit.hud=true;update();assert(!exists('hud'),'blocked interval does not show stale track');
 playback++;update();advance(1000);update(true);assert(exists('hud'));advance(4000);assert(exists('hud'),'static calibration ignores media timeout');update(false);assert(!exists('hud'));
 prefs.hudMediaVisibility='always';update();advance(180000);update();assert(exists('hud'));
 prefs.hudMediaVisibility='10';update();advance(10000);assert(!exists('hud'));
 prefs.clusterMediaDestination='kombi';update();assert(exists('panel')&&!exists('hud'));assert.equal(scheduled.size,0);
 prefs.clusterMediaDestination='both';item={...item,id:'bcdefghijkl'};playback++;update();assert(exists('hud'));
 status='idle';update();assert(!exists('hud')&&!exists('panel'));assert.equal(scheduled.size,0);
 status='playing';update();ctrl.clear();assert.equal(scheduled.size,0);assert(!exists('hud')&&!exists('panel'));
 update();ctrl.close();advance(60000);assert.equal(scheduled.size,0);assert.equal(layers.size,0);
 // Actual session identity: retain audio keeps the ID; deliberate replay changes it.
 let release;
 function open(){return {position:()=>1,ownsAudioFocus:()=>true,retainAudio:()=>true,stop:r=>release({reason:r}),done:new Promise(r=>{release=r;})};}
 const s=createSession({openAudio:open,nativePresentation:{verified:true,allowed:()=>true,open:open}});
 await s.play([item],item.id,'video');const first=s.snapshot().playbackId;assert(Number.isInteger(first));
 await s.hide();assert.equal(s.snapshot().playbackId,first);assert.equal(s.snapshot().kind,'audio');
 await s.play([item],item.id,'audio');assert.notEqual(s.snapshot().playbackId,first);await s.shutdown();
 // The actual cluster snapshot is independent of the UI video phase and does
 // not rearm the HUD visibility timer during a same-track native handoff.
 let phase='playing',verified=12,held=12,stop2;
 const h={phase:()=>phase,position:()=>verified,clusterPosition:()=>held,ownsAudioFocus:()=>verified!==null,stop:r=>stop2({reason:r}),done:new Promise(r=>stop2=r)};
 const v=createSession({openAudio:()=>h,nativePresentation:{verified:true,allowed:()=>true,open:()=>h}});
 await v.play([item],item.id,'video');const sid=v.clusterSnapshot().playbackId;
 assert.equal(v.clusterSnapshot().position,12);phase='buffering';verified=null;assert.equal(v.snapshot().state,'opening');assert.equal(v.clusterSnapshot().state,'playing');assert.equal(v.clusterSnapshot().position,12);assert.equal(v.clusterSnapshot().playbackId,sid);
 held=null;assert.equal(v.clusterSnapshot().state,'opening');assert.equal(v.clusterSnapshot().position,null);
 await v.shutdown();assert.equal(v.clusterSnapshot().state,'idle');assert.equal(v.clusterSnapshot().position,null);
 console.log('HUD timed visibility: persistent choice, exact monotonic expiry, per-playback rearm, priority, calibration and independent DKOMBI verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});
