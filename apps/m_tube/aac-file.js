'use strict';
// Accept a bounded, ordinary unencrypted audio-only ISO BMFF file.
// No external data references, fragmented movies, or video tracks are accepted.
const fs=require('fs'),path=require('path'),spool=require('./audio-spool');
const LIMIT=16*1024*1024;
function parse(b){
 if(b.length<64||b.length>0x7fffffff)throw Error('Invalid AAC container');
 let count=0;
 function boxes(start,end){
  const out=[];let p=start;
  while(p<end){
   if(++count>4096||end-p<8)throw Error('Invalid box table');
   const size=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);
   if(size<8||size>end-p)throw Error('Invalid box size');
   out.push({type:type,p:p+8,end:p+size});p+=size;
  }
  return out;
 }
 function one(a,t){const x=a.filter(v=>v.type===t);if(x.length!==1)throw Error('Expected '+t);return x[0];}
 function kids(x){return boxes(x.p,x.end);}
 function u32(p,end){if(p+4>end)throw Error('Truncated field');return b.readUInt32BE(p);}
 const top=boxes(0,b.length);
 if(top.some(x=>['ftyp','moov','mdat','free','skip','wide'].indexOf(x.type)<0))throw Error('Unsupported top-level box');
 one(top,'ftyp');const mdat=one(top,'mdat');if(mdat.end<=mdat.p)throw Error('Empty media data');
 const movie=kids(one(top,'moov'));if(movie.some(x=>x.type==='mvex'||x.type==='pssh'))throw Error('Unsupported movie');
 const track=kids(one(movie,'trak')),media=kids(one(track,'mdia')),hdlr=one(media,'hdlr');
 if(hdlr.end-hdlr.p<12||b.toString('ascii',hdlr.p+8,hdlr.p+12)!=='soun')throw Error('Audio track required');
 const header=one(media,'mdhd'),version=u32(header.p,header.end)>>>24;
 let timescale,ticks;
 if(version===0){
  timescale=u32(header.p+12,header.end);ticks=u32(header.p+16,header.end);
  if(ticks===0xffffffff)ticks=0;
 }else if(version===1){
  timescale=u32(header.p+20,header.end);
  ticks=u32(header.p+24,header.end)*4294967296+u32(header.p+28,header.end);
 }else throw Error('Unsupported media time header');
 const seconds=timescale&&ticks>0&&Number.isSafeInteger(ticks)?ticks/timescale:null;
 const minf=kids(one(media,'minf')),dinf=kids(one(minf,'dinf')),dref=one(dinf,'dref');
 if(dref.end-dref.p<8||u32(dref.p+4,dref.end)!==1)throw Error('External data reference');
 const ref=one(boxes(dref.p+8,dref.end),'url ');
 if(ref.end-ref.p!==4||u32(ref.p,ref.end)!==1)throw Error('External data reference');
 const stbl=kids(one(minf,'stbl')),stsd=one(stbl,'stsd');
 if(stsd.end-stsd.p<8||u32(stsd.p+4,stsd.end)!==1)throw Error('Unexpected sample descriptions');
 const entry=one(boxes(stsd.p+8,stsd.end),'mp4a');
 if(entry.end-entry.p<28||b.readUInt16BE(entry.p+6)!==1||b.readUInt16BE(entry.p+8)!==0)throw Error('Unsupported audio sample entry');
 const channels=b.readUInt16BE(entry.p+16),rate=b.readUInt32BE(entry.p+24)>>>16;
 if(channels<1||channels>2||rate<8000||rate>48000)throw Error('Unsupported AAC parameters');
 const config=boxes(entry.p+28,entry.end);one(config,'esds');
 if(config.some(x=>['esds','btrt'].indexOf(x.type)<0))throw Error('Unsupported audio protection or sample entry');
 if(stbl.some(x=>['senc','saiz','saio'].indexOf(x.type)>=0))throw Error('Unsupported sample encryption');
 for(const g of stbl.filter(x=>x.type==='sbgp'||x.type==='sgpd')){if(g.end-g.p<8||['roll','prol'].indexOf(b.toString('ascii',g.p+4,g.p+8))<0)throw Error('Unsupported sample group');}
 // Check every chunk offset points into the only in-file mdat.
 const stco=one(stbl,'stco'),n=u32(stco.p+4,stco.end);
 if(!n||n>250000||stco.end-stco.p!==8+n*4)throw Error('Invalid audio chunks');
 for(let i=0;i<n;i++){const pos=u32(stco.p+8+i*4,stco.end);if(pos<mdat.p||pos>=mdat.end)throw Error('External chunk offset');}
 return {channels:channels,rate:rate,bytes:b.length,seconds:seconds};
}
function info(b){if(!Buffer.isBuffer(b)||b.length>LIMIT)throw Error('Invalid AAC container');return parse(b);}
function infoFile(file){
 const fd=fs.openSync(file,'r');
 try{
  const size=fs.fstatSync(fd).size;let page=null,base=-1;
  function get(p,n){if(!Number.isSafeInteger(p)||p<0||p+n>size)throw Error('Truncated audio');
   if(!page||p<base||p+n>base+page.length){base=Math.floor(p/65536)*65536;page=Buffer.alloc(Math.min(size-base,65536+n));let got=0;while(got<page.length){const count=fs.readSync(fd,page,got,page.length-got,base+got);if(!count)throw Error('Truncated audio');got+=count;}}
   return page.slice(p-base,p-base+n);
  }
  return parse({length:size,toString:(enc,p,e)=>get(p,e-p).toString(enc),readUInt32BE:p=>get(p,4).readUInt32BE(0),readUInt16BE:p=>get(p,2).readUInt16BE(0)});
 }finally{fs.closeSync(fd);}
}
// Local probe uses the same validated file and native route as online audio.
function startProbe(o){
 if(o.allowed()!==true)throw Error('audio-route-unavailable');
 const data=require('./audio-test-tone')(),duration=info(data).seconds;
 const dir=fs.mkdtempSync(path.join(o.root,'aac-probe-')),file=path.join(dir,'track.m4a');
 let handle=null,timer;
 function cleanup(){clearTimeout(timer);try{fs.unlinkSync(file);}catch(e){}try{fs.rmdirSync(dir);}catch(e){}}
 try{
  fs.chmodSync(dir,0o711);fs.writeFileSync(file,data,{flag:'wx',mode:0o644});
  handle=o.open({root:dir,file:file,allowed:o.allowed,audioOnly:f=>f===file&&o.allowed()===true,position:0});
  timer=setTimeout(()=>handle.stop('audio-test-timeout'),12000);
  const done=Promise.resolve(handle.done).then(r=>{cleanup();return r;},e=>{cleanup();throw e;});
  return {done:done,stop:r=>handle.stop(r),ownsAudioFocus:()=>handle.ownsAudioFocus&&handle.ownsAudioFocus(),position:()=>handle.position&&handle.position(),duration:()=>duration};
 }catch(e){cleanup();throw e;}
}
// Optional metadata uses the normal BMW media player, never a custom layer.
function taggedAudio(data,values){
 if(!values||data.length>8*1024*1024)return data;
 try{return require('./aac-native-metadata').write(data,values);}
 catch(e){return data;} // Unsupported metadata must not interrupt playback.
}
function tagFile(file,stagedTags,values){
 if(!values)return;
 try{
  if(fs.statSync(file).size>8*1024*1024)return;
  const data=fs.readFileSync(file),updated=taggedAudio(data,values);
  if(updated!==data){fs.writeFileSync(stagedTags,updated,{flag:'wx',mode:0o644});fs.renameSync(stagedTags,file);}
 }catch(e){} // Optional tags cannot break playback.
 finally{try{fs.unlinkSync(stagedTags);}catch(e){}}
}
function start(o){
 if(o.allowed()!==true||typeof o.open!=='function')throw Error('Audio unavailable');
 const dir=fs.mkdtempSync(path.join(o.root,'aac-session-')),file=path.join(dir,'track.m4a'),stagedTags=path.join(dir,'metadata.m4a');
 let stopped=false,request=null,handle=null,relay=null,proc=null,reason='stopped',duration=null,stage='transfer',stats=null;
 function update(next,p){stage=next;if(p)stats=p;if(o.onProgress)try{o.onProgress();}catch(e){}}
 function trace(code,level){if(o.log)try{o.log(code,level||'INFO');}catch(e){}}
 function progress(){return Object.assign({},stats||{received:0,total:null,percent:null,bytesPerSecond:0},{stage:stage});}
 const allowed=()=>!stopped&&o.allowed()===true;
 function stop(r){if(stopped)return;stopped=true;reason=r||'stopped';if(request)request.cancel();if(relay)relay.stop();if(proc){try{proc.kill('SIGKILL');}catch(e){}}if(handle)handle.stop(reason);}
 const done=(async()=>{
  try{
   if(o.muxed){
    update('remux');trace('AAC_REMUX_START');
    if(typeof o.ffmpeg!=='string')throw Error('audio-converter-unavailable');
    const remote=require('./media-relay');
    relay=remote.start({url:o.url,allowed:allowed,transport:o.transport,userAgent:o.userAgent,log:o.log});
    const url=await relay.ready;if(!allowed())return {reason:reason};
    await new Promise((resolve,reject)=>{
     proc=require('child_process').execFile(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','http,tcp,file,pipe','-f','mov','-i',url,'-map','0:a:0','-vn','-sn','-dn','-c:a','copy','-movflags','+faststart','-fs','67108864','-f','mp4',file],{timeout:120000,maxBuffer:64000,killSignal:'SIGKILL'},e=>{proc=null;e?reject(e):resolve();});
    });
    relay.stop();relay=null;
    if(fs.statSync(file).size>=64*1024*1024)throw Error('audio-storage-limit');
    update('validate');trace('AAC_VALIDATE_START');duration=infoFile(file).seconds;
    tagFile(file,stagedTags,o.nativeMetadata);
    fs.chmodSync(dir,0o711);fs.chmodSync(file,0o644);
   }else{
    request=spool.start({url:o.url,file:file,bytes:o.bytes,allowed:allowed,transport:o.transport,userAgent:o.userAgent,log:o.log,onProgress:p=>update('transfer',p)});
    await request.promise;request=null;
    if(!allowed())return {reason:reason};update('validate');trace('AAC_VALIDATE_START');duration=infoFile(file).seconds;
    tagFile(file,stagedTags,o.nativeMetadata);
    fs.chmodSync(dir,0o711);fs.chmodSync(file,0o644);
   }
   if(!allowed())return {reason:reason};
   trace('AAC_READY');update('oap');trace('OAP_OPEN_START');
   handle=o.open({root:dir,file:file,allowed:allowed,audioOnly:f=>f===file&&allowed(),position:o.position});
   if(stopped)handle.stop(reason);return await handle.done;
  }catch(e){const code=stopped?reason:relay&&relay.failure()?'audio-'+relay.failure():e&&/^HTTP_[345]\d\d$/.test(e.code||'')?'audio-http-'+e.code.slice(5):e&&/^audio-[a-z-]{1,48}$/.test(e.message||'')?e.message:stage==='validate'?'audio-aac-invalid':stage==='oap'?'audio-oap-open-failed':o.muxed?'audio-remux-failed':'audio-transfer-io';if(!stopped)trace(code,'ERROR');return {reason:code};}
  finally{if(relay)relay.stop();for(const f of [file,stagedTags])try{fs.unlinkSync(f);}catch(e){}try{fs.rmdirSync(dir);}catch(e){}}
 })();
 return {done:done,stop:stop,progress:progress,phase:()=>handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus()?'playing':'audio',ownsAudioFocus:()=>!!(handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus()),position:()=>handle&&typeof handle.position==='function'?handle.position():null,duration:()=>duration};
}
module.exports={info:info,infoFile:infoFile,start:start,startProbe:startProbe,tagFile:tagFile};
