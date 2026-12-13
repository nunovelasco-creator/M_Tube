'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-sabr-progressive-'));
 try{
  const file=path.join(root,'fixture.m4a');
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=45','-ac','2','-ar','48000','-c:a','aac','-b:a','96k','-movflags','empty_moov+default_base_moof','-frag_duration','1000000','-f','mp4',file]);
  const data=fs.readFileSync(file);
  for(const edition of ['m_tube','m_tube_g']){
   const base=path.resolve('dist',edition,'source/javascript'),aac=require(path.join(base,'aac-file')),host=fs.readFileSync(path.join(base,'native-host.js'),'utf8');
   assert(host.includes('progressive:!!live||progressiveOap()'),'live mode must enable progressive OAP');
   let transferCount=0,received=0,complete=false,append,finishTransfer,stopNative,opened=[],replacements=[],logs=[],before=0;
   const transferFactory=o=>{
    transferCount++;fs.writeFileSync(o.file,Buffer.alloc(0),{flag:'wx',mode:0o600});
    let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});
    const progress=()=>({received,total:data.length,percent:Math.round(received*100/data.length),bytesPerSecond:0});
    append=end=>{fs.appendFileSync(o.file,data.subarray(received,end));received=end;if(o.onProgress)o.onProgress(progress());};
    finishTransfer=()=>{append(data.length);complete=true;resolve({bytes:received});};
    append(Math.floor(data.length*.15));
    return {promise,progress,cancel:()=>reject(Error('audio-cancelled'))};
   };
   const h=aac.start({root,bytes:data.length,sourceDuration:45,progressive:true,sabrProgressive:true,transferFactory,allowed:()=>true,ffmpeg:'ffmpeg',beforePlay:async()=>{before++;},log:c=>logs.push(c),open:o=>{
    const info=aac.infoFile(o.file);assert(o.audioOnly(o.file));opened.push({file:o.file,seconds:info.seconds,complete});
    let pos=o.position||2;
    return {done:new Promise(r=>{stopNative=r;}),stop:r=>stopNative({reason:r}),position:()=>pos,ownsAudioFocus:()=>true,replaceFile:async n=>{assert(n.audioOnly(n.file));replacements.push({file:n.file,seconds:aac.infoFile(n.file).seconds});pos=n.position;return true;}};
   }});
   try{
    for(let i=0;i<100&&!opened.length;i++)await wait(50);
    assert.equal(opened.length,1);assert(!opened[0].complete);assert(opened[0].seconds>=4&&opened[0].seconds<8);assert.equal(before,1);assert.equal(transferCount,1);
    append(Math.floor(data.length*.8));
    for(let i=0;i<100&&!replacements.length;i++)await wait(50);
    assert(replacements.length>=1);assert(replacements[0].seconds>opened[0].seconds);assert(!complete);
    finishTransfer();
    for(let i=0;i<240&&!replacements.some(x=>x.file.endsWith('/track.m4a'));i++)await wait(50);
    assert(replacements.some(x=>x.file.endsWith('/track.m4a')),'logs='+logs.join(','));assert.equal(opened.length,1);assert.equal(transferCount,1);assert(logs.includes('OAP_HEAD_SAME_ROUTE'));
    console.log(edition+' SABR transfer port: initial validated fMP4 audio '+opened[0].seconds.toFixed(2)+' s before EOF, extension and final replacement on simulated native route');
   }finally{h.stop('test');await h.done;}
  }
 }finally{fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
