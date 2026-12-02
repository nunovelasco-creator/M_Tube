import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const requireApp=createRequire(new URL('../apps/tubehaus_mgu/main.js',import.meta.url));
test('native UI starts and refuses playback without vehicle authorization',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-ui-'));
 try{
  fs.writeFileSync(path.join(root,'authorized-media.json'),JSON.stringify({schema:1,items:[{id:'abcdefghijk',title:'Licensed test clip',video:'https://example.org/sample.mp4'}]}));
  let start,draw,labels=[],buttons={},opened=0;
  const cv={clear(){return this},text(v){labels.push(v)},fillRect(){}};
  const ctx={dataDir:root,settings:{get:()=> 'pt-PT',onChange:()=>{}},ui:{onClick:(id,f)=>buttons[id]=f,text:()=>{},isVisible:()=>true,onVisible:()=>{},image:()=>{}},canvas:()=>cv,loop:(n,f,cb)=>draw=cb,log:{info:()=>{},warn:()=>{}},onTap:()=>{},app:{on:()=>{}},onPanic:()=>{}};
  function req(n){
   if(n==='./kit/mgu')return {run:x=>start=x.start};
   if(n==='./kit/record')return {};
   if(n==='./native-video')return {createNativeVideo:()=>({start:()=>{opened++;throw Error('Forbidden decoder start');},stop:()=>{},draw:()=>false})};
   return requireApp(n);
  }
  vm.runInNewContext(fs.readFileSync(new URL('../apps/tubehaus_mgu/main.js',import.meta.url),'utf8'),{require:req});
  await start(ctx);draw();assert.ok(labels.includes('Licensed test clip'));
  labels=[];buttons.BTN_PLAY();draw();assert.ok(labels.includes('A aguardar autorização validada do veículo · speed-unavailable'),JSON.stringify(labels));assert.equal(opened,0);
  labels=[];buttons.BTN_STOP();draw();assert.ok(labels.includes('Reprodução terminada'));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('BMW native speller edits server address and returns focus to application',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-config-'));
 try{
  let start,draw,tap,input,focus,labels=[],buttons={},grabs=[],titles=[],typed='https://example.org/';
  const cv={clear(){return this},text(v){labels.push(v)},fillRect(){}};
  const ctx={dataDir:root,settings:{get:()=> 'en',onChange:()=>{}},ui:{onClick:(id,f)=>buttons[id]=f,text:()=>{},isVisible:()=>true,hasFocus:()=>true,onFocus:f=>focus=f,onVisible:()=>{},image:()=>{}},canvas:()=>cv,loop:(n,f,cb)=>draw=cb,log:{info:()=>{},warn:()=>{}},onTap:f=>tap=f,app:{on:()=>{}},onPanic:()=>{},controller:{grab:on=>grabs.push(on),onInput:f=>input=f}};
  function req(n){if(n==='./kit/mgu')return {run:x=>start=x.start};if(n==='./kit/record')return {};if(n==='./native-video')return {createNativeVideo:()=>({stop(){},draw:()=>false})};if(n==='./native-speller')return {spell:async(app,title)=>{assert.equal(app,ctx.app);titles.push(title);return typed;}};return requireApp(n);}
  vm.runInNewContext(fs.readFileSync(new URL('../apps/tubehaus_mgu/main.js',import.meta.url),'utf8'),{require:req});
  await start(ctx);
  tap(1320,40);draw();assert.ok(labels.includes('Optional TubeHaus server'));
  tap(270,175);await new Promise(r=>setImmediate(r));draw();
  assert.deepEqual(titles,['Server address']);assert.equal(JSON.parse(fs.readFileSync(path.join(root,'tubehaus.json'),'utf8')).server,'https://example.org/');
  assert.ok(!labels.includes('Q'));typed=null;tap(270,175);await new Promise(r=>setImmediate(r));
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'tubehaus.json'),'utf8')).server,'https://example.org/');
  tap(900,40);assert.deepEqual(grabs,[true]);
  input({frontRotaryEncoderOperation:10,frontRotaryEncoderPushButton:0});
  input({frontRotaryEncoderOperation:11,frontRotaryEncoderPushButton:0});
  input({frontRotaryEncoderOperation:11,frontRotaryEncoderPushButton:1});
  labels=[];draw();assert.ok(labels.includes('HOME  /  0 VIDEOS'));
  focus('MAIN',false);assert.deepEqual(grabs,[true,false]);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

for(const nativePort of [true,false]) test('select video and stop on movement; native authorization port '+nativePort,async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-cinema-'));
 try{
  fs.writeFileSync(path.join(root,'authorized-media.json'),JSON.stringify({schema:1,items:[{id:'abcdefghijk',title:'Licensed test clip',video:'https://example.org/sample.mp4'}]}));
  let start,draw,tap,input,vis,labels=[],buttons={},frames=[],cinemas=[],started=0,stopped=0,parked=true,shown=true;
  const cv={clear(){return this},text(v){labels.push(v)},fillRect(){},xf(){return this}};
  const ctx={dataDir:root,settings:{get:()=> 'en',onChange:()=>{}},ui:{onClick:(id,f)=>buttons[id]=f,text:()=>{},isVisible:()=>shown,hasFocus:()=>true,onVisible:f=>vis=f,image:()=>{}},canvas:()=>cv,loop:(n,f,cb)=>draw=cb,log:{info:()=>{},warn:()=>{}},onTap:f=>tap=f,app:{on:()=>{}},onPanic:()=>{},controller:{grab:()=>{},onInput:f=>input=f},mediaAuthorization:nativePort?{allowed:()=>true}:undefined,display:{setCinema:on=>{cinemas.push(on);return on;},cinemaArea:()=>({x:84,y:80,w:1836,h:640})}};
  function req(n){
   if(n==='./kit/mgu')return {run:x=>start=x.start};
   if(n==='./kit/record')return {};
   if(n==='./vehicle-state')return {watchVehicle:()=>({start:()=>Promise.resolve(),stop(){},snapshot:()=>({parked,nativeParked:false,brake:null,speedKmh:parked?0:10,gearbox:parked?'P':'D',selection:parked?'P':'D',power:null})})};
   if(n==='./native-video')return {createNativeVideo:o=>({allowed:()=>o.authorization.allowed(),start:()=>{started++;return new Promise(()=>{});},stop:()=>stopped++,draw:(cv,x,y,w,h)=>{if(!o.authorization.allowed())return false;frames.push([x,y,w,h]);return true;}})};
   return requireApp(n);
  }
  vm.runInNewContext(fs.readFileSync(new URL('../apps/tubehaus_mgu/main.js',import.meta.url),'utf8'),{require:req});
  await start(ctx);draw();labels=[];
  tap(360,155);draw();assert.equal(started,1);assert.deepEqual(frames.at(-1),[84,80,1836,640]);assert.equal(labels.length,0);assert.equal(cinemas.at(-1),true);
  tap(800,200);labels=[];draw();assert.equal(cinemas.at(-1),false);assert.deepEqual(frames.at(-1),[246,102,930,318]);assert.ok(labels.includes('Fullscreen'));assert.equal(stopped,0);
  tap(300,460);labels=[];draw();assert.equal(started,1);assert.equal(labels.length,0);assert.equal(cinemas.at(-1),true);
  input({frontRotaryEncoderOperation:2,frontRotaryEncoderPushButton:0});
  input({frontRotaryEncoderOperation:2,frontRotaryEncoderPushButton:1});
  labels=[];draw();assert.ok(labels.includes('Fullscreen'));assert.equal(started,1);assert.equal(stopped,0);
  tap(300,460);draw();parked=false;draw();assert.equal(cinemas.at(-1),false);assert.equal(stopped,1);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('native search waits for BMW HMI focus after confirmed text',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-search-'));
 try{
  let start,draw,tap,focus,focused=true,queries=[],labels=[],finish;
  const cv={clear(){return this},text(v){labels.push(v)},fillRect(){}};
  const ctx={dataDir:root,settings:{get:()=> 'pt-PT',onChange:()=>{}},ui:{onClick:()=>{},text:()=>{},isVisible:()=>true,hasFocus:()=>focused,onFocus:f=>focus=f,onVisible:()=>{},image:()=>{}},canvas:()=>cv,loop:(n,f,cb)=>draw=cb,log:{info:()=>{},warn:()=>{}},onTap:f=>tap=f,app:{on:()=>{}},onPanic:()=>{}};
  function req(n){
   if(n==='./kit/mgu')return {run:x=>start=x.start};
   if(n==='./kit/record')return {};
   if(n==='./native-video')return {createNativeVideo:()=>({stop(){},draw:()=>false})};
   if(n==='./native-speller')return {spell:(app,title)=>{assert.equal(title,'Pesquisar vídeos');return new Promise(r=>finish=r);}};
   if(n==='./public-media')return {search:q=>{queries.push(q);return {cancel(){},promise:Promise.resolve([{id:'abcdefghijk',title:'Jazz result'}])};}};
   return requireApp(n);
  }
  vm.runInNewContext(fs.readFileSync(new URL('../apps/tubehaus_mgu/main.js',import.meta.url),'utf8'),{require:req});
  await start(ctx);tap(100,134);focused=false;focus('MAIN',false);finish('Jazz português');
  await new Promise(r=>setImmediate(r));assert.deepEqual(queries,[]);
  focused=true;focus('MAIN',true);await new Promise(r=>setImmediate(r));draw();
  assert.deepEqual(queries,['Jazz português']);assert.ok(labels.includes('Jazz result'));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
