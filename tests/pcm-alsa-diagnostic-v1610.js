'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {create}=require('../dist/m_tube_pcm/source/javascript/native-pcm-port');
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pcm-diag-')),binary=path.join(dir,'fixture');
 try{
  fs.writeFileSync(binary,"#!/bin/sh\nprintf 'Permission denied; string-not-for-log\\n' >&2\nexit 1\n",{mode:0o700});
  let live=[],logs=[],released=[];
  const sig={proxy:async()=>({getValue:async()=>live}),call:async(p,m,a)=>{
   if(m==='getListMainSources')return [{name:'CarLifeMedia',sourceID:7}];
   if(m==='getListMainSinks')return [{name:'MediaSinkFront',sinkID:9}];
   if(m==='connect'){live=[{sourceID:7,sinkID:9,mainConnectionID:3,connectionState:2}];return {amError:0,mainConnectionID:3};}
   if(m==='disconnect'){released.push(a.mainConnectionID);return {amError:0};}
   throw Error(m);
  }};
  const port=create({verified:true,binary,sig,allowed:()=>true,log:(...x)=>logs.push(x)});
  const h=await port.open({sampleRate:48000,channels:2,format:'s16le',allowed:()=>true});
  await h.done;
  assert.deepEqual(logs,[['PCM_ALSA_DENIED','WARN']]);
  assert.deepEqual(released,[3]);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
