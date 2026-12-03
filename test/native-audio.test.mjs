import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import audio from '../apps/tubehaus_mgu/native-audio.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('native audio owns only its route, waits for service, retries PLAY and resumes in milliseconds',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-audio-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=path.join(root,'track.m4a');fs.writeFileSync(file,'mock audio file');let active=false,playing=false,seek=0;const calls=[],availability=[];
 const sig={proxy:async name=>({name,shutdown:async()=>{},getValue:async field=>field==='playerState'?(playing?'PLAYER_STATE_PLAY':'PLAYER_STATE_PAUSE'):{elapsed:seek}}),onAvailable:async(p,cb)=>{availability.push(p.name);cb(true);},call:async(p,m,a)=>{
  calls.push([m,a]);if(m==='getListMainSources')return [{name:'OapGenericMedia',sourceID:1046}];if(m==='getListMainSinks')return [{name:'MediaSink_Front',sinkID:1024}];if(m==='getListMainConnections')return active?[{sourceID:1046,mainConnectionID:8,connectionState:2}]:[];
  if(m==='connect'){active=true;return {amError:'E_OK',mainConnectionID:8};}
  if(m==='playFile')return {EntError:'OK'};
  if(m==='sendButtonEvent'&&a.button==='PLAY'&&a.action==='PRESS')playing=true;
  if(m==='setTime')seek=a.newTimeElapsed;
  if(m==='disconnect')active=false;return {};
 }};
 const h=audio.startNativeAudio({root,file,sig,allowed:()=>true,audioOnly:()=>true,position:12.5});
 t.after(()=>h.stop('test-cleanup'));for(let i=0;i<60&&!h.ownsAudioFocus();i++)await sleep(100);
 assert.equal(availability.length,2);assert.equal(seek,12500);assert.ok(h.position()>=12.5&&h.position()<14);assert.ok(calls.some(([m,a])=>m==='sendButtonEvent'&&a.button==='PLAY'));
 h.stop('test-stop');assert.equal((await h.done).reason,'test-stop');assert.equal(active,false);assert.deepEqual(calls.filter(([m])=>m==='disconnect').map(([,a])=>a.mainConnectionID),[8]);
});
test('existing shared audio route is never disconnected',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-audio-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const file=path.join(root,'track.m4a');fs.writeFileSync(file,'fixture');let writes=0;
 const sig={proxy:async()=>({shutdown:async()=>{}}),call:async(p,m)=>{if(m==='getListMainSources')return [{name:'OapGenericMedia',sourceID:1046}];if(m==='getListMainSinks')return [{name:'MediaSink_Front',sinkID:1024}];if(m==='getListMainConnections')return [{sourceID:1046,mainConnectionID:99,connectionState:2}];writes++;throw Error('unexpected write');}};
 const h=audio.startNativeAudio({root,file,sig,allowed:()=>true,audioOnly:()=>true});assert.equal((await h.done).reason,'OAP audio already owned by another session');assert.equal(writes,0);
});
test('ID7 read-only field works without list methods and stops only the app route',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-audio-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=path.join(root,'track.m4a');fs.writeFileSync(file,'fixture');
 const foreign={sourceID:55,mainConnectionID:66,connectionState:2};let owned=false;const writes=[];
 const sig={proxy:async name=>({getValue:async field=>{
  if(field==='listOfMainConnections')return {data:owned?[foreign,{sourceID:1046,sinkID:1024,mainConnectionID:88,connectionState:2}]:[foreign]};
  if(field==='playerState')return 'PLAYER_STATE_PLAY';if(field==='currentItemTime')return {elapsed:250};
  throw Error(name+' unexpected field');
 }}),call:async(p,m,a)=>{
  if(m.startsWith('getList'))throw Error('not in ID7 config');
  writes.push([m,a]);
  if(m==='connect'){assert.deepEqual(a,{sourceID:1046,sinkID:1024});owned=true;return {amError:'E_OK',mainConnectionID:88};}
  if(m==='playFile'){assert.equal(a.languageCode,7695972);return {EntError:'OK'};}
  if(m==='disconnect')owned=false;
 }};
 const h=audio.startNativeAudio({root,file,sig,allowed:()=>true,audioOnly:()=>true});
 t.after(()=>h.stop('cleanup'));for(let i=0;i<30&&!h.ownsAudioFocus();i++)await sleep(50);
 assert.ok(h.ownsAudioFocus());h.stop('test-stop');assert.equal((await h.done).reason,'test-stop');
 assert.deepEqual(writes.filter(([m])=>m==='disconnect'),[['disconnect',{mainConnectionID:88}]]);
});
