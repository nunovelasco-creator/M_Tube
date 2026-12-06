'use strict';
// A single standard metadata request, using the same proxy, TLS checks,
// format selection and resolver flags as M_Tube. No media download, alternate
// client identity, provider refusal retries, credentials or signed URL output.
const path=require('path'),fs=require('fs'),os=require('os'),assert=require('assert');
const resolver=require('../apps/m_tube/resolver');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-source-bench-'));
const started=Date.now();
let last='';
const opts={root,python:process.argv[2],ydl:process.argv[3],qjs:path.resolve('native/m-tube-player/m-tube-qjs'),ffmpeg:path.resolve('native/m-tube-player/m-tube-ffmpeg'),ca:process.argv[4],precompiled:true,bubeApi:true,kind:'av',quality:720,allowed:()=>true,
 log(stage,code,level){last=code;console.log((Date.now()-started)+'ms '+stage+' '+level+' '+code);}};
async function run(){
 const h=resolver.resolve('aqz-KE-bpKQ',opts);
 try{
  const v=await h.promise;
  assert.equal(v.id,'aqz-KE-bpKQ');
  assert(v.duration>0&&v.height<=720&&v.url&&v.audioUrl);
  console.log('SOURCE_RESOLVED '+(Date.now()-started)+'ms; height='+v.height+'; duration='+v.duration+'; codec='+v.codec);
 }catch(e){
  const code=typeof e.code==='string'&&/^[A-Z_0-9]{1,48}$/.test(e.code)?e.code:'SOURCE_UNAVAILABLE';
  console.log('SOURCE_NOT_VERIFIED '+code+'; last='+last+'; elapsed='+(Date.now()-started)+'ms');
  process.exitCode=1;
 }finally{h.cancel();fs.rmSync(root,{recursive:true,force:true});}
}
run().catch(()=>{console.error('Source bench setup failed');process.exitCode=1;});
