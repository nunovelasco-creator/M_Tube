'use strict';
// A single authorized download is the input. Copy only fully committed,
// complete clear fMP4 fragments to a private local file before remuxing.
// Never open a growing file in the BMW player, nor re-request remote bytes.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const CAP=2*1024*1024;
function completePrefix(b){
 let p=0,init=false,ftyp=false,moov=false,pending=false,end=0,fragments=0;
 while(p+8<=b.length){
  const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);
  if(n<8||n>CAP)throw Error('audio-head-unsupported');
  if(type==='mdat'&&!pending)throw Error('audio-head-unsupported');
  if(!['ftyp','moov','sidx','styp','free','skip','wide','moof','mdat','mfra'].includes(type))throw Error('audio-head-unsupported');
  if(n>b.length-p)break;
  if(type==='ftyp'){if(ftyp||moov)throw Error('audio-head-unsupported');ftyp=true;}
  if(type==='moov'){if(!ftyp||moov)throw Error('audio-head-unsupported');moov=true;}
  if(type==='moof'){if(!moov||pending)throw Error('audio-head-unsupported');pending=true;}
  else if(type==='mdat'){pending=false;fragments++;end=p+n;}
  else if(pending)throw Error('audio-head-unsupported');
  p+=n;
 }
 return ftyp&&moov&&fragments?b.subarray(0,end):null;
}
function build(o){
 let stopped=false,proc=null;const snapshot=o.output+'.input';
 const allowed=()=>!stopped&&o.allowed()===true;
 function cancel(){stopped=true;if(proc)try{proc.kill('SIGKILL');}catch(e){}}
 const promise=(async()=>{
  let keep=false;
  try{
   if(!allowed())return null;
   const n=Math.min(CAP,Math.floor(o.committed));if(!Number.isSafeInteger(n)||n<65536)return null;
   const fd=fs.openSync(o.file,'r');let b;
   try{b=Buffer.alloc(n);let got=0;while(got<n){const k=fs.readSync(fd,b,got,n-got,got);if(!k)return null;got+=k;}}finally{fs.closeSync(fd);}
   const prefix=completePrefix(b);if(!prefix)return null;
   fs.writeFileSync(snapshot,prefix,{flag:'wx',mode:0o600});
   // The existing relaxed validator accepts only clear audio-only fragments,
   // with in-file references and no encrypted sample groups.
   o.validate(snapshot,true);if(!allowed())return null;
   await new Promise((resolve,reject)=>{
    proc=cp.execFile(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file','-enable_drefs','0','-use_absolute_path','0','-f','mov','-i',snapshot,'-map','0:a:0','-vn','-sn','-dn','-c:a','copy','-map_metadata','-1','-movflags','+faststart','-fs',String(CAP),'-f','mp4',o.output],{timeout:8000,maxBuffer:64000,killSignal:'SIGKILL'},e=>{proc=null;e?reject(Error('audio-head-remux')):resolve();});
   });
   if(!allowed()||fs.statSync(o.output).size>=CAP)return null;
   const info=o.validate(o.output);if(!(info.seconds>=8))return null;
   keep=true;return info;
  }finally{try{fs.unlinkSync(snapshot);}catch(e){}if(!keep)try{fs.unlinkSync(o.output);}catch(e){}}
 })();
 return {promise,cancel};
}
module.exports={build,completePrefix};
