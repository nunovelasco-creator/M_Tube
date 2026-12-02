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
  labels=[];buttons.BTN_PLAY();draw();assert.ok(labels.includes('A aguardar autorização validada do veículo'));assert.equal(opened,0);
  labels=[];buttons.BTN_STOP();draw();assert.ok(labels.includes('Reprodução terminada'));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('QWERTY server settings and opt-in iDrive navigation are reachable',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-config-'));
 try{
  let start,draw,tap,input,focus,labels=[],buttons={},grabs=[];
  const cv={clear(){return this},text(v){labels.push(v)},fillRect(){}};
  const ctx={dataDir:root,settings:{get:()=> 'en',onChange:()=>{}},ui:{onClick:(id,f)=>buttons[id]=f,text:()=>{},isVisible:()=>true,hasFocus:()=>true,onFocus:f=>focus=f,onVisible:()=>{},image:()=>{}},canvas:()=>cv,loop:(n,f,cb)=>draw=cb,log:{info:()=>{},warn:()=>{}},onTap:f=>tap=f,app:{on:()=>{}},onPanic:()=>{},controller:{grab:on=>grabs.push(on),onInput:f=>input=f}};
  function req(n){if(n==='./kit/mgu')return {run:x=>start=x.start};if(n==='./kit/record')return {};if(n==='./native-video')return {createNativeVideo:()=>({stop(){},draw:()=>false})};return requireApp(n);}
  vm.runInNewContext(fs.readFileSync(new URL('../apps/tubehaus_mgu/main.js',import.meta.url),'utf8'),{require:req});
  await start(ctx);
  tap(1320,40);draw();assert.ok(labels.includes('TubeHaus HTTPS'));
  labels=[];tap(270,175);draw();assert.ok(labels.includes('https://'));assert.deepEqual(labels.slice(labels.indexOf('https://')+1,labels.indexOf('https://')+11),Array.from('QWERTYUIOP'));
  // Append "example.org" and save using touch.
  const keyList='QWERTYUIOPASDFGHJKL'.split('').concat(['backspace'],'ZXCVBNM'.split(''),['.', '-', ':'],'1234567890'.split(''),['space','/','_','clear','enter']);
  for(const key of 'EXAMPLE.ORG'.split('').concat(['enter'])){const i=keyList.indexOf(key);tap(250+(i%10)*130,190+Math.floor(i/10)*60);}
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'tubehaus.json'),'utf8')).server,'https://example.org/');
  tap(900,40);assert.deepEqual(grabs,[true]);
  input({frontRotaryEncoderOperation:10,frontRotaryEncoderPushButton:0});
  input({frontRotaryEncoderOperation:11,frontRotaryEncoderPushButton:0});
  input({frontRotaryEncoderOperation:11,frontRotaryEncoderPushButton:1});
  labels=[];draw();assert.ok(labels.includes('HOME  /  0 VIDEOS'));
  focus('MAIN',false);assert.deepEqual(grabs,[true,false]);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
