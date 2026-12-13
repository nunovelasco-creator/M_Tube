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
function ordinaryPrefix(b,total,validatePartial){
 // The moov must be fully present before the final (partly downloaded) mdat.
 // Never infer a missing moov or synthesize missing sample bytes.
 let pos=0,moov=false,ftyp=false;
 while(pos+8<=b.length){
  const n=b.readUInt32BE(pos),t=b.toString('ascii',pos+4,pos+8);
  if(n<8)return null;
  if(t==='mdat'){
   if(!ftyp||!moov||!Number.isSafeInteger(total)||pos+n!==total||pos+n<=b.length||typeof validatePartial!=='function')return null;
   const plan=validatePartial(b,total);return plan.seconds>=8?plan:null;
  }
  if(!['ftyp','moov','free','skip','wide'].includes(t))return null;
  if(n>b.length-pos)return null;
  if(t==='ftyp')ftyp=true;if(t==='moov')moov=true;
  pos+=n;
 }
 return null;
}
function build(o){
 let stopped=false,proc=null;const snapshot=o.output+'.input';
 const allowed=()=>!stopped&&o.allowed()===true;
 function cancel(){stopped=true;if(proc)try{proc.kill('SIGKILL');}catch(e){}}
 const promise=(async()=>{
  let keep=false;
  try{
   if(!allowed())return null;
   const minimum=[2,3,4,8].includes(o.minSeconds)?o.minSeconds:8;
   const n=Math.min(CAP,Math.floor(o.committed));if(!Number.isSafeInteger(n)||n<(minimum<4?16384:minimum===4?32768:65536))return null;
   const fd=fs.openSync(o.file,'r');let b;
   try{b=Buffer.alloc(n);let got=0;while(got<n){const k=fs.readSync(fd,b,got,n-got,got);if(!k)return null;got+=k;}}finally{fs.closeSync(fd);}
   let prefix,plan=null;
   try{prefix=completePrefix(b);}catch(e){
    if(e.message!=='audio-head-unsupported')throw e;
    plan=ordinaryPrefix(b,o.total,o.validatePartial);
    if(!plan){
     // An ordinary moov-first file may simply need more committed samples.
     // Otherwise keep the normal complete-file fallback.
     let pos=0,moov=false;
     while(pos+8<=b.length){const n=b.readUInt32BE(pos),t=b.toString('ascii',pos+4,pos+8);if(n<8)break;if(t==='mdat'&&moov&&Number.isSafeInteger(o.total)&&pos+n===o.total)return null;if(n>b.length-pos)break;if(t==='moov')moov=true;pos+=n;}
     throw e;
    }
    prefix=b;
   }
   if(!prefix)return null;
   fs.writeFileSync(snapshot,prefix,{flag:'wx',mode:0o600});
   // The existing relaxed validator accepts only clear audio-only fragments,
   // with in-file references and no encrypted sample groups.
   if(!plan)o.validate(snapshot,true);if(!allowed())return null;
   await new Promise((resolve,reject)=>{
    proc=cp.execFile(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file','-enable_drefs','0','-use_absolute_path','0','-f','mov','-i',snapshot,'-map','0:a:0','-vn','-sn','-dn',...(plan?['-t',plan.seconds.toFixed(3)]:[]),'-c:a','copy','-map_metadata','-1','-movflags','+faststart','-fs',String(CAP),'-f','mp4',o.output],{timeout:8000,maxBuffer:64000,killSignal:'SIGKILL'},e=>{proc=null;e?reject(Error('audio-head-remux')):resolve();});
   });
   if(!allowed()||fs.statSync(o.output).size>=CAP)return null;
   const info=o.validate(o.output);if(!(info.seconds>=minimum)||plan&&info.seconds>plan.seconds+.1)return null;
   info.prefixFormat=plan?'MP4':'FMP4';
   keep=true;return info;
  }finally{try{fs.unlinkSync(snapshot);}catch(e){}if(!keep)try{fs.unlinkSync(o.output);}catch(e){}}
 })();
 return {promise,cancel};
}
module.exports={build,completePrefix};
