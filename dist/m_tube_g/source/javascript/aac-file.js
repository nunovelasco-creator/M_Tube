'use strict';
// Accept a bounded, ordinary unencrypted audio-only ISO BMFF file.
// No external data references, fragmented movies, or video tracks are accepted.
const fs=require('fs'),path=require('path'),spool=require('./audio-spool');
const LIMIT=16*1024*1024;
function parse(b,normalize,committed){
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
 const fragments=top.filter(x=>x.type==='moof'),fragmented=fragments.length>0;
 const permitted=['ftyp','moov','mdat','free','skip','wide'].concat(normalize?['sidx','styp','moof','mfra']:[]);
 if(top.some(x=>permitted.indexOf(x.type)<0))throw Error('Unsupported top-level box');
 one(top,'ftyp');const mdats=top.filter(x=>x.type==='mdat');if(!mdats.length||(!normalize&&mdats.length!==1)||mdats.some(x=>x.end<=x.p))throw Error('Empty media data');
 const movie=kids(one(top,'moov'));if(movie.some(x=>x.type==='pssh'||x.type==='uuid'||(!normalize&&x.type==='mvex')))throw Error('Unsupported movie');
 if(normalize&&fragmented){
  const ext=kids(one(movie,'mvex'));if(ext.some(x=>!['trex','mehd'].includes(x.type)))throw Error('Unsupported movie');
  one(ext,'trex');
  for(const moof of fragments){const f=kids(moof);if(f.some(x=>!['mfhd','traf'].includes(x.type)))throw Error('Unsupported fragment');one(f,'mfhd');const traf=kids(one(f,'traf'));if(traf.some(x=>!['tfhd','tfdt','trun'].includes(x.type)))throw Error('Unsupported fragment');one(traf,'tfhd');if(!traf.some(x=>x.type==='trun'))throw Error('Unsupported fragment');}
 }else if(movie.some(x=>x.type==='mvex'))throw Error('Unsupported movie');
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
 const offsets=stbl.filter(x=>x.type==='stco'||(normalize&&x.type==='co64'));
 if(offsets.length!==1)throw Error('Expected stco');
 const stco=offsets[0],n=u32(stco.p+4,stco.end),width=stco.type==='co64'?8:4;
 if((!n&&!(normalize&&fragmented))||n>250000||stco.end-stco.p!==8+n*width)throw Error('Invalid audio chunks');
 for(let i=0;i<n;i++){const p=stco.p+8+i*width,pos=width===8?u32(p,stco.end)*4294967296+u32(p+4,stco.end):u32(p,stco.end);if(!Number.isSafeInteger(pos)||!mdats.some(m=>pos>=m.p&&pos<m.end))throw Error('External chunk offset');}
 if(committed!==undefined){
  // Only ordinary fast-start audio, single final mdat, known total length.
  // Validate all sample extents against declared mdat; calculate the longest
  // contiguous prefix of complete AAC packets already on disk.
  const m=mdats[0];
  if(fragmented||mdats.length!==1||m.end!==b.length||m.p>committed||width!==4||!timescale)throw Error('audio-head-unsupported');
  if(stbl.some(x=>!['stsd','stts','stsc','stsz','stco','sgpd','sbgp'].includes(x.type)))throw Error('audio-head-unsupported');
  const sc=one(stbl,'stsc'),sz=one(stbl,'stsz'),ts=one(stbl,'stts');
  const fixed=u32(sz.p+4,sz.end),samples=u32(sz.p+8,sz.end),runs=u32(sc.p+4,sc.end),times=u32(ts.p+4,ts.end);
  if(!samples||samples>500000||!runs||runs>n||!times||times>samples||sz.end-sz.p!==12+(fixed?0:4*samples)||sc.end-sc.p!==8+12*runs||ts.end-ts.p!==8+8*times)throw Error('audio-head-unsupported');
  const layouts=[];
  for(let i=0;i<runs;i++){
   const off=sc.p+8+12*i,first=u32(off,sc.end),per=u32(off+4,sc.end),description=u32(off+8,sc.end);
   if(first<1||first>n||(!i&&first!==1)||(i&&first<=layouts[i-1].first)||!per||per>samples||description!==1)throw Error('audio-head-unsupported');
   layouts.push({first,per});
  }
  let index=0,run=0,complete=0,end=m.p;
  for(let c=1;c<=n;c++){
   if(run+1<layouts.length&&c===layouts[run+1].first)run++;
   let offset=u32(stco.p+8+(c-1)*4,stco.end);
   if(offset<end||offset<m.p||index+layouts[run].per>samples)throw Error('audio-head-unsupported');
   for(let j=0;j<layouts[run].per;j++){
    const len=fixed||u32(sz.p+12+index*4,sz.end);
    if(!len||len>1024*1024||offset+len>m.end)throw Error('audio-head-unsupported');
    offset+=len;index++;
    if(offset<=committed&&complete===index-1)complete++;
   }
   end=offset;
  }
  if(index!==samples)throw Error('audio-head-unsupported');
  let sampleCount=0,completeTicks=0;
  for(let i=0;i<times;i++){
   const off=ts.p+8+8*i,num=u32(off,ts.end),delta=u32(off+4,ts.end);
   if(!num||!delta||sampleCount+num>samples||delta>timescale)throw Error('audio-head-unsupported');
   completeTicks+=Math.max(0,Math.min(num,complete-sampleCount))*delta;
   sampleCount+=num;
  }
  if(sampleCount!==samples||!Number.isSafeInteger(completeTicks))throw Error('audio-head-unsupported');
  // Leave decoder/read-ahead margin; output is independently revalidated.
  return {seconds:Math.max(0,completeTicks/timescale-.25),completeSamples:complete};
 }
 return {channels:channels,rate:rate,bytes:b.length,seconds:seconds};
}
function infoPartial(b,total){
 if(!Buffer.isBuffer(b)||!Number.isSafeInteger(total)||total<=b.length||total>spool.MAX_BYTES)throw Error('audio-head-unsupported');
 // Header/table reads must be inside committed bytes; virtual length is
 // solely for checking the final declared mdat and its sample offsets.
 function check(p,n){if(!Number.isSafeInteger(p)||p<0||p+n>b.length)throw Error('audio-head-unsupported');}
 return parse({length:total,toString:(enc,p,e)=>{check(p,e-p);return b.toString(enc,p,e);},readUInt32BE:p=>{check(p,4);return b.readUInt32BE(p);},readUInt16BE:p=>{check(p,2);return b.readUInt16BE(p);}},false,b.length);
}
function info(b){if(!Buffer.isBuffer(b)||b.length>LIMIT)throw Error('Invalid AAC container');return parse(b);}
function infoFile(file,normalize){
 const fd=fs.openSync(file,'r');
 try{
  const size=fs.fstatSync(fd).size;let page=null,base=-1;
  function get(p,n){if(!Number.isSafeInteger(p)||p<0||p+n>size)throw Error('Truncated audio');
   if(!page||p<base||p+n>base+page.length){base=Math.floor(p/65536)*65536;page=Buffer.alloc(Math.min(size-base,65536+n));let got=0;while(got<page.length){const count=fs.readSync(fd,page,got,page.length-got,base+got);if(!count)throw Error('Truncated audio');got+=count;}}
   return page.slice(p-base,p-base+n);
  }
  return parse({length:size,toString:(enc,p,e)=>get(p,e-p).toString(enc),readUInt32BE:p=>get(p,4).readUInt32BE(0),readUInt16BE:p=>get(p,2).readUInt16BE(0)},normalize===true);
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
 const dir=fs.mkdtempSync(path.join(o.root,'aac-session-')),file=path.join(dir,'track.m4a'),normalized=path.join(dir,'normalized.m4a'),stagedTags=path.join(dir,'metadata.m4a');
 let stopped=false,request=null,handle=null,relay=null,proc=null,reason='stopped',duration=null,stage='transfer',stats=null,bufferedSeconds=0,headControl=null,transferTask=null,handoff=false;
 const headFile=path.join(dir,'head.m4a'),alternateHead=path.join(dir,'head-next.m4a'),startedAt=Date.now();
 function update(next,p){stage=next;if(p)stats=p;if(o.onProgress)try{o.onProgress();}catch(e){}}
 function trace(code,level){if(o.log)try{o.log(code,level||'INFO');}catch(e){}}
 function progress(){return Object.assign({},stats||{received:0,total:null,percent:null,bytesPerSecond:0},{stage:stage,cache:Number.isFinite(duration)&&duration>0?{kind:'audio',loaded:Math.min(duration,bufferedSeconds),capacity:duration}:null});}
 const allowed=()=>!stopped&&o.allowed()===true;
 const startPosition=Number.isFinite(o.position)&&o.position>0?o.position:0;
 function stop(r){if(stopped)return;stopped=true;reason=r||'stopped';if(request)request.cancel();if(headControl)headControl.cancel();if(relay)relay.stop();if(proc){try{proc.kill('SIGKILL');}catch(e){}}if(handle)handle.stop(reason);}
 async function validate(){
  update('validate');trace('AAC_VALIDATE_START');
  try{return infoFile(file).seconds;}catch(e){
   const code=({'Unsupported top-level box':'AAC_BOX_LAYOUT','Unsupported movie':'AAC_MOVIE_LAYOUT','Expected stco':'AAC_CHUNK_TABLE','Invalid audio chunks':'AAC_CHUNK_TABLE','Unsupported AAC parameters':'AAC_PARAMETERS','Unsupported audio sample entry':'AAC_SAMPLE_ENTRY','Unsupported audio protection or sample entry':'AAC_SAMPLE_CONFIG','External data reference':'AAC_EXTERNAL_REF','External chunk offset':'AAC_EXTERNAL_REF','Audio track required':'AAC_NOT_AUDIO'})[e.message]||'AAC_CONTAINER_REJECTED';
   trace(code,'ERROR');
   // Only a bounded, locally stored, structurally checked clear AAC input may be normalized. Never fetch again or relax output validation.
   if(typeof o.ffmpeg!=='string'||!allowed()||!['AAC_BOX_LAYOUT','AAC_MOVIE_LAYOUT','AAC_CHUNK_TABLE'].includes(code))throw e;
   infoFile(file,true);
   if(!allowed())throw Error('audio-cancelled');
   update('remux');trace('AAC_NORMALIZE_START');
   await new Promise((resolve,reject)=>{
    proc=require('child_process').execFile(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file','-enable_drefs','0','-use_absolute_path','0','-f','mov','-i',file,'-map','0:a:0','-vn','-sn','-dn','-c:a','copy','-map_metadata','-1','-movflags','+faststart','-fs','67108864','-f','mp4',normalized],{timeout:30000,maxBuffer:64000,killSignal:'SIGKILL'},err=>{proc=null;err?reject(Error('audio-normalize-failed')):resolve();});
   });
   if(!allowed())throw Error('audio-cancelled');
   update('validate');if(fs.statSync(normalized).size>=64*1024*1024)throw Error('audio-storage-limit');
   const result=infoFile(normalized);if(!(result.seconds>0))throw Error('audio-aac-invalid');
   fs.renameSync(normalized,file);trace('AAC_NORMALIZE_DONE');return result.seconds;
  }
 }
 const done=(async()=>{
  try{
   if(o.progressive!==true&&o.client!=='ffmpeg')trace('OAP_HEAD_DISABLED');
   else if(o.muxed)trace('OAP_HEAD_MUXED_FALLBACK');
   else if(!Number.isFinite(o.sourceDuration)||o.sourceDuration<20)trace('OAP_HEAD_DURATION_FALLBACK');
   else if(typeof o.ffmpeg!=='string')trace('OAP_HEAD_CONVERTER_FALLBACK');
   if(!o.muxed&&Buffer.isBuffer(o.preparedAudio)&&o.preparedAudio.length>0&&o.preparedAudio.length<=8*1024*1024){
    // Same-track bytes fetched and structurally checked by the next-track cache.
    // Revalidate inside this session before the BMW player sees a file.
    fs.writeFileSync(file,o.preparedAudio,{flag:'wx',mode:0o600});
    duration=await validate();if(!Number.isFinite(o.sourceDuration)||Math.abs(duration-o.sourceDuration)>Math.max(1.5,duration*.02))throw Error('audio-duration-mismatch');
    tagFile(file,stagedTags,o.nativeMetadata);fs.chmodSync(dir,0o711);fs.chmodSync(file,0o644);trace('NEXT_AUDIO_USED');
   }else if(o.muxed){
    update('remux');trace('AAC_REMUX_START');
    if(typeof o.ffmpeg!=='string')throw Error('audio-converter-unavailable');
    let url;
    if(o.muxedLocalUrl!==undefined){
     if(typeof o.muxedLocalUrl!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/[0-9a-f]{48}$/.test(o.muxedLocalUrl))throw Error('audio-source-unavailable');
     url=o.muxedLocalUrl;trace('MUXED_LOCAL_DEMUX');
    }else{
     const remote=require('./media-relay');
     relay=remote.start({url:o.url,allowed:allowed,transport:o.transport,userAgent:o.userAgent,log:o.log});
     url=await relay.ready;
    }
    if(!allowed())return {reason:reason};
    await new Promise((resolve,reject)=>{
     proc=require('child_process').execFile(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','http,tcp,file,pipe','-enable_drefs','0','-use_absolute_path','0','-f','mov','-i',url,'-map','0:a:0','-vn','-sn','-dn','-c:a','copy','-movflags','+faststart','-fs','67108864','-f','mp4',file],{timeout:120000,maxBuffer:64000,killSignal:'SIGKILL'},e=>{proc=null;e?reject(e):resolve();});
    });
    if(relay){relay.stop();relay=null;}
    if(fs.statSync(file).size>=64*1024*1024)throw Error('audio-storage-limit');
    duration=await validate();
    tagFile(file,stagedTags,o.nativeMetadata);
    fs.chmodSync(dir,0o711);fs.chmodSync(file,0o644);
   }else{
    request=(typeof o.transferFactory==='function'?o.transferFactory:(o.client==='ffmpeg'?require('./bube-ffmpeg-audio'):spool).start)({ffmpeg:o.ffmpeg,url:o.url,file:file,bytes:o.bytes,allowed:allowed,transport:o.transport,client:o.client,userAgent:o.userAgent,log:o.log,onProgress:p=>update(handoff?'switching':handle?stage:'transfer',p)});
    let transferResult=null;
    transferTask=request.promise.then(v=>(transferResult={ok:true,value:v}),e=>(transferResult={ok:false,error:e}));
    // The same validated prefix can serve a resume only once it contains
    // the requested position and at least eight seconds of playable audio ahead.
    if((o.progressive===true||o.client==='ffmpeg')&&typeof o.ffmpeg==='string'&&Number.isFinite(o.sourceDuration)&&o.sourceDuration>=20&&startPosition+8<o.sourceDuration-3){
     const head=require('./oap-aac-head');
     const sleep=ms=>new Promise(r=>setTimeout(r,ms));
     let previous=0,attempts=0,headInfo=null,headFailure=null;
     const startupMargin=o.sabrProgressive===true?([2,3,4,8].includes(o.sabrStartupSeconds)?o.sabrStartupSeconds:4):8;
     const headCap=2*1024*1024,headStep=65536,initialStep=16384,minHeadBytes=startupMargin<4?16384:startupMargin===4?32768:headStep;
     while(allowed()&&!transferResult&&attempts<headCap/initialStep){
      const p=request.progress();
      const committed=Math.min(headCap,p.received);
      if(committed>=minHeadBytes&&committed-previous>=initialStep){
       previous=committed;attempts++;
       headControl=head.build({file,output:headFile,committed:committed,minSeconds:startupMargin,total:p.total,validatePartial:infoPartial,ffmpeg:o.ffmpeg,allowed:()=>allowed()&&!transferResult,validate:infoFile});
       try{headInfo=await headControl.promise;}catch(e){headFailure=e&&e.message==='audio-head-unsupported'?'OAP_HEAD_FORMAT_FALLBACK':'OAP_HEAD_VALIDATION_FALLBACK';break;}
       finally{headControl=null;}
       if(headInfo&&headInfo.seconds>=startPosition+startupMargin&&headInfo.seconds<o.sourceDuration-3&&!transferResult)break;
       headInfo=null;try{fs.unlinkSync(headFile);}catch(e){}
       if(committed===headCap)break;
      }
      await sleep(100);
     }
     if(headInfo&&allowed()&&!transferResult){
      duration=o.sourceDuration;bufferedSeconds=headInfo.seconds;
      fs.chmodSync(dir,0o711);fs.chmodSync(headFile,0o644);
      tagFile(headFile,stagedTags,o.nativeMetadata);
      if(typeof o.beforePlay==='function'){update('video-buffer');await o.beforePlay();}
      if(!allowed())return {reason};
      if(!transferResult){
       trace('OAP_HEAD_READY');trace('OAP_HEAD_BYTES_KB_'+Math.round(previous/1024));trace('OAP_HEAD_AUDIO_S_'+Math.round(headInfo.seconds));trace('OAP_HEAD_FORMAT_'+(headInfo.prefixFormat||'FMP4'));trace('OAP_HEAD_READY_MS_'+Math.min(999999,Date.now()-startedAt));update('oap');
       handle=o.open({root:dir,file:headFile,allowed,audioOnly:f=>f===headFile&&allowed(),position:startPosition});
       let headResult=null,headPos=startPosition;
       if(startPosition>0){handoff=true;trace('OAP_HEAD_RESUME_READY');update('switching');}
       let headDone=Promise.resolve(handle.done).then(r=>(headResult=r||{reason:'audio-head-failed'}),()=>headResult={reason:'audio-head-failed'});
       let currentHead=headFile,extensionDisabled=false;
       const fullReady=(async()=>{
        const t=await transferTask;request=null;if(!t.ok)throw t.error;
        if(!allowed())throw Error('audio-cancelled');
        const d=await validate();if(!Number.isFinite(d)||d<=0||Math.abs(d-duration)>Math.max(1.5,d*.02))throw Error('audio-duration-mismatch');
        tagFile(file,stagedTags,o.nativeMetadata);fs.chmodSync(file,0o644);return d;
       })();
       // Mark the outcome immediately; no unhandled rejection while playing.
       const ready=fullReady.then(d=>({ok:true,d}),error=>({ok:false,error}));
       let result=null;ready.then(r=>{result=r;});
       // Extend the playable prefix while the single download is still
       // running. Alternate immutable files; never modify a file in use by BMW.
       // The next prefix is validated exactly like the first, and playback is
       // resumed on the native player's verified clock. A handoff can have a gap.
       async function confirmPosition(target,doneResult){
        const until=Date.now()+15000;
        while(allowed()&&!doneResult()){
         const at=handle.position&&handle.position();
         if(handle.ownsAudioFocus&&handle.ownsAudioFocus()===true&&Number.isFinite(at)&&at>=Math.max(0,target-1)&&at<=target+5){
          handoff=false;trace('OAP_HEAD_SWITCH_READY');update('oap');return true;
         }
         if(Date.now()>until){handle.stop('audio-head-switch-timeout');return false;}
         await sleep(100);
        }
        return false;
       }
       if(startPosition>0&&!(await confirmPosition(startPosition,()=>headResult))){
        if(!headResult)handle.stop(allowed()?'audio-head-switch-timeout':reason);
        await headDone;if(request)request.cancel();await ready;return allowed()?headResult:{reason};
       }
       while(allowed()&&!result&&(!headResult||headResult.reason==='ended')){
        if(headResult){headPos=headInfo.seconds;handoff=true;update('switching');}
        else {const at=handle.position&&handle.position();if(Number.isFinite(at)&&at>=0)headPos=Math.min(headInfo.seconds,at);}
        const p=request&&request.progress();
        if(!extensionDisabled&&p&&headInfo.seconds-headPos<=12){
         const committed=Math.min(headCap,p.received);
         if(committed-previous>=headStep||(committed===headCap&&committed>previous)){
          previous=committed;
          const nextFile=currentHead===headFile?alternateHead:headFile;
          let next=null;
          try{
           headControl=head.build({file,output:nextFile,committed,total:p.total,validatePartial:infoPartial,ffmpeg:o.ffmpeg,allowed:()=>allowed()&&!transferResult,validate:infoFile});
           next=await headControl.promise;
          }catch(e){extensionDisabled=true;trace('OAP_HEAD_EXTENSION_UNAVAILABLE','INFO');}
          finally{headControl=null;}
          if(next&&next.seconds>=headInfo.seconds+8&&next.seconds<duration-2&&allowed()&&!result&&!transferResult&&(!headResult||headResult.reason==='ended')){
           // Recheck the position after the remux; the native clock has advanced.
           if(headResult)headPos=headInfo.seconds;
           else{const at=handle.position&&handle.position();if(Number.isFinite(at)&&at>=0)headPos=Math.min(headInfo.seconds,at);}
           const target=Math.max(0,Math.min(headPos,next.seconds-.1));
           handoff=true;update('switching');trace('OAP_HEAD_EXTEND');
           const old=currentHead,selected=nextFile;
           fs.chmodSync(selected,0o644);tagFile(selected,stagedTags,o.nativeMetadata);
           let replaced=false;
           if(!headResult&&typeof handle.replaceFile==='function')replaced=await handle.replaceFile({file:selected,position:target,audioOnly:f=>f===selected&&allowed()});
           if(!replaced){
            if(!headResult)handle.stop('audio-head-extend');
            await headDone;
            if(!allowed())return {reason};
            if(result&&!result.ok)throw result.error;
            handle=o.open({root:dir,file:selected,allowed,audioOnly:f=>f===selected&&allowed(),position:target});
            headResult=null;headDone=Promise.resolve(handle.done).then(r=>(headResult=r||{reason:'audio-head-failed'}),()=>headResult={reason:'audio-head-failed'});
           }else trace('OAP_HEAD_SAME_ROUTE');
           currentHead=selected;headInfo=next;bufferedSeconds=next.seconds;
           try{fs.unlinkSync(old);}catch(e){}
           if(!await confirmPosition(target,()=>headResult))break;
           trace('OAP_HEAD_EXTENDED_S_'+Math.min(999999,Math.round(headInfo.seconds)));
          }else{try{fs.unlinkSync(nextFile);}catch(e){}}
          if(committed===headCap)extensionDisabled=true;
         }
        }
        if(!result&&!headResult)await sleep(100);
        else if(!result&&headResult&&headResult.reason==='ended')await sleep(250);
       }
       if(!allowed()){handle.stop(reason);await headDone;await ready;return {reason};}
       if(headResult&&headResult.reason!=='ended'){if(request)request.cancel();await ready;return headResult;}
       if(result&&!result.ok){handle.stop(result.error&&result.error.message||'audio-transfer-io');await headDone;throw result.error;}
       handoff=true;trace('OAP_HEAD_SWITCH');
       update('switching');
       const final=await ready;
       if(!allowed()){handle.stop(reason);await headDone;return {reason};}
       if(!final.ok){handle.stop('audio-transfer-io');await headDone;throw final.error;}
       if(!headResult){const at=handle.position&&handle.position();if(Number.isFinite(at)&&at>=0)headPos=Math.min(headInfo.seconds,at);}
       else headPos=headInfo.seconds;
       duration=final.d;bufferedSeconds=duration;const target=Math.max(0,Math.min(headPos,duration-.1));
       let replaced=false;
       if(!headResult&&typeof handle.replaceFile==='function')replaced=await handle.replaceFile({file,position:target,audioOnly:f=>f===file&&allowed()});
       if(!replaced){
        if(!headResult)handle.stop('audio-head-switch');
        await headDone;handle=null;
        if(!allowed())return {reason};
        handle=o.open({root:dir,file,allowed,audioOnly:f=>f===file&&allowed(),position:target});
       }else trace('OAP_HEAD_SAME_ROUTE');
       let finished=null;const fullDone=Promise.resolve(handle.done).then(r=>(finished=r||{reason:'audio-output-failed'}),()=>finished={reason:'audio-output-failed'});
       await confirmPosition(target,()=>finished);
       if(!allowed())handle.stop(reason);
       return await fullDone;
      }
     }
     if(allowed())trace(headFailure||'OAP_HEAD_INSUFFICIENT');
     try{fs.unlinkSync(headFile);}catch(e){}
    }
    const t=await transferTask;request=null;if(!t.ok)throw t.error;
    if(!allowed())return {reason};duration=await validate();if((o.client==='ffmpeg'||typeof o.transferFactory==='function')&&Number.isFinite(o.sourceDuration)&&Math.abs(duration-o.sourceDuration)>Math.max(1.5,o.sourceDuration*.02))throw Error('audio-duration-mismatch');
    tagFile(file,stagedTags,o.nativeMetadata);
    fs.chmodSync(dir,0o711);fs.chmodSync(file,0o644);
   }
   if(!allowed())return {reason:reason};
   bufferedSeconds=duration;trace('AAC_READY');
   if(typeof o.beforePlay==='function'){update('video-buffer');await o.beforePlay();if(!allowed())return {reason:reason};}
   update('oap');trace('OAP_OPEN_START');
   handle=o.open({root:dir,file:file,allowed:allowed,audioOnly:f=>f===file&&allowed(),position:o.position});
   if(stopped)handle.stop(reason);return await handle.done;
  }catch(e){const code=stopped?reason:relay&&relay.failure()?'audio-'+relay.failure():e&&/^HTTP_[345]\d\d$/.test(e.code||'')?'audio-http-'+e.code.slice(5):e&&/^audio-[a-z-]{1,48}$/.test(e.message||'')?e.message:stage==='video-buffer'?'bube-prebuffer-failed':stage==='validate'?'audio-aac-invalid':stage==='oap'?'audio-oap-open-failed':o.muxed?'audio-remux-failed':'audio-transfer-io';if(!stopped)trace(code,'ERROR');return {reason:code};}
  finally{if(headControl)headControl.cancel();if(request)request.cancel();if(transferTask)await transferTask;if(relay)relay.stop();for(const f of [file,normalized,stagedTags,headFile,alternateHead])try{fs.unlinkSync(f);}catch(e){}try{fs.rmdirSync(dir);}catch(e){}}
 })();
 return {done:done,stop:stop,progress:progress,seekTo:seconds=>!!(!handoff&&allowed()&&handle&&typeof handle.seekTo==='function'&&handle.seekTo(seconds)),canPrefetch:()=>!request&&!handoff&&allowed()&&!!(handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus()),verifyAudioFocus:()=>!handoff&&allowed()&&handle?(handle.verifyAudioFocus?handle.verifyAudioFocus():!!(handle.ownsAudioFocus&&handle.ownsAudioFocus())):false,phase:()=>handoff?'switching':handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus()?'playing':'audio',ownsAudioFocus:()=>!!(!handoff&&handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus()),position:()=>!handoff&&handle&&typeof handle.position==='function'?handle.position():null,duration:()=>duration};
}
module.exports={info:info,infoFile:infoFile,infoPartial,start:start,startProbe:startProbe,tagFile:tagFile};
