'use strict';
// Pass a staged App Kit tree containing the app's production JS in apps/tubehaus_mgu.
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const root=path.resolve(process.argv[2]);
const Display=require(path.join(root,'kit/runtime/display')).Display;
const rec=require(path.join(root,'kit/runtime/record'));
const host=require(path.join(root,'apps/tubehaus_mgu/native-host'));
let spellCalls=0,tick,output,vis=true,grabs=[];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tube-ccu-'));
const display=Object.assign(Object.create(Display.prototype),{own:()=>true,sheet:null,active:()=>true,_ccu(){assert.fail('App must own the focus while the page is visible');}});
const ctx={dataDir:dir,display:display,ui:{isVisible:()=>vis,hasFocus:()=>true,image:(_,r)=>{output=r;},close(){}},
 controller:{onInput:f=>{display.onCcu=f;},grab:b=>grabs.push(b)},app:{getUseCaseFactory(){spellCalls++;return Promise.reject(Error('fixture'));}},
 loop:(_,__,fn)=>{tick=fn;},canvas:(w,h)=>new rec.Recorder(w,h)};
const app=host.start(ctx,rec);
(async()=>{
 tick();assert(output.targets.some(t=>t.key==='search'));assert(grabs.includes(true));
 const dispatch=(press)=>display._dispatchAppController({frontRotaryEncoderOperation:0,frontRotaryEncoderPushButton:press,frontRotaryEncoderDeflection:0});
 dispatch('1');await new Promise(r=>setImmediate(r));assert.equal(spellCalls,1);tick();
 dispatch('1');await new Promise(r=>setImmediate(r));assert.equal(spellCalls,1);tick();
 dispatch('0');dispatch('1');await new Promise(r=>setImmediate(r));assert.equal(spellCalls,2);
 vis=false;dispatch('0');dispatch('1');await new Promise(r=>setImmediate(r));assert.equal(spellCalls,2);
 await app.shutdown();fs.rmdirSync(dir);console.log('Native first press, repeat suppression and hidden focus verified');
})().catch(e=>{console.error(e);process.exitCode=1;});
