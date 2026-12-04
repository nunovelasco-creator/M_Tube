'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const root=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const req=s=>require(path.join(root,s));
const {Display}=req('kit/display');
const spec=req('kit/app-spec.json');
let layout='full';
const d=Object.create(Display.prototype);
Object.assign(d,{screen:spec.screens[0],gpu:{ready:true,native:true,touch:true,screen:{w:1920,h:720},place:()=>{}},
 settings:{get:()=>layout},log:{info:()=>{}},recorders:new Map(),_grab:()=>{},_hmiBar:()=>{},buttons:()=>[],_layoutChanged:()=>{}});
d._place();
assert.deepStrictEqual([d.place.immersive,d.place.ox,d.place.oy,d.place.w,d.place.h,d.place.scale],[true,0,0,1920,720,1.2]);
d.gpu.touch=false;d._place();assert.strictEqual(d.place.immersive,undefined);
d.gpu.touch=true;layout='standard';d._place();assert.strictEqual(d.place.full,false);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-background-'));
let opens=0,stops=0,close=0,at=0;
const app=req('application').createApplication({dir:dir,nativePresentation:{verified:false,allowed:()=>{throw Error('must never check unverified adapter');}},
 openAudio:(_track,o)=>{
  opens++;let done;
  return {position:()=>at,done:new Promise(r=>{done=r;}),stop:why=>{stops++;done({reason:why});},ownsAudioFocus:()=>o.allowed()};
 },
 closePage:()=>{close++;}
});
const track={id:'DemoVideo01',title:'Local regression fixture'};
(async()=>{
 assert.strictEqual(await app.choose(track),false);
 assert.strictEqual(opens,0,'no automatic fallback on requested video');
 assert.strictEqual(await app.audio(track),true);
 at=12;
 await app.hide();assert.strictEqual(app.visible(),false);assert.strictEqual(app.data().media.state,'playing');
 at=36;
 app.show();assert.strictEqual(app.visible(),true);assert.strictEqual(app.data().media.state,'playing');
 assert.strictEqual(opens,1);assert.strictEqual(stops,0);
 await app.powerOff();assert.strictEqual(stops,1);assert.strictEqual(close,1);assert.strictEqual(app.data().media.state,'idle');
 app.show();assert.strictEqual(opens,1);assert.strictEqual(stops,1);
 console.log('ID7 edge-to-edge geometry, normal fallback, hidden audio keeps the session, Shutdown releases it.');
})().catch(e=>{console.error(e);process.exitCode=1;});
