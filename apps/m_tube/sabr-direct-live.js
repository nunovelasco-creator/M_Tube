'use strict';
// A single authorized direct SABR session. Only the exact private loopback
// URLs generated here can be used by the local decoder. No generic proxy.
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),crypto=require('crypto');
const reader=require('./sabr-parts'),net=require('./online-audio');
const sources=new WeakMap(),MAX_VIDEO=512*1024*1024,MAX_AUDIO=64*1024*1024,MAX_WINDOWS=4096,MAX_SEGMENTS=16000;
function fail(code){return Object.assign(Error(code),{mediaResponse:true});}
function inspect(data,init){
 let at=0,types=[];
 while(at<data.length){if(data.length-at<8)throw fail('sabr-mp4-boundary');const n=data.readUInt32BE(at),type=data.toString('ascii',at+4,at+8);if(n<8||n>data.length-at||!['ftyp','moov','sidx','styp','moof','mdat','free','skip','mfra'].includes(type))throw fail('sabr-mp4-box');types.push(type);at+=n;}
 if(init?(!types.includes('ftyp')||!types.includes('moov')||types.includes('mdat')||types.includes('moof')):(!types.includes('moof')||!types.includes('mdat')||types.includes('moov')||types.includes('ftyp')))throw fail('sabr-mp4-segment');
 // Fail closed on protected sample/fragment declarations.
 for(const type of ['pssh','encv','enca','sinf','tenc','senc','saiz','saio'])if(data.indexOf(Buffer.from(type))>=0)throw fail('sabr-protected-media');
}
function create(selection,o){
 const x=selection.source,id=x.sabrVideoId,tracks=x.sabrTracks,sizes=x.sabrSizes||{},duration=x.sabrDuration;
 if(!Number.isSafeInteger(duration)||duration<1||!Number.isSafeInteger(sizes.video)||sizes.video<1||sizes.video>([256,512,1024,2048].includes(o.diskMB)?o.diskMB*1024*1024:MAX_VIDEO)||!Number.isSafeInteger(sizes.audio)||sizes.audio<1||sizes.audio>MAX_AUDIO)throw fail('sabr-size-unavailable');
 const root=o.root||os.tmpdir();if(typeof fs.statfsSync==='function'){const st=fs.statfsSync(root);if(st.bavail*st.bsize<sizes.video+2*sizes.audio+512*1024*1024)throw fail('sabr-storage-unavailable');}
 const dir=fs.mkdtempSync(path.join(root,'mtube-sabr-'));fs.chmodSync(dir,0o700);require('./sabr-cache').mark(dir);
 const token='/'+crypto.randomBytes(24).toString('hex'),states=new Map(),sockets=new Set(),responses=new Set();
 let stopped=false,ended=false,problem=null,current=null,server=null,timer=null,windows=0,count=0;const startedAt=Date.now();let warming=o.prefetch===true;
 const warmSeconds=[2,3,4,8].includes(o.startupSeconds)?o.startupSeconds:4;
 const allowed=()=>{try{return !stopped&&o.allowed()===true;}catch(e){return false;}};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(const [kind,itag] of [['audio',tracks.audio],['video',tracks.video]]){
  const file=path.join(dir,kind+'.mp4');fs.closeSync(fs.openSync(file,'wx',0o600));states.set(itag,{kind,itag,file,total:sizes[kind],next:0,end:0,first:null,last:null,init:false,seen:new Map()});
 }
 const audio=states.get(tracks.audio),video=states.get(tracks.video);
 function stop(){
  if(stopped)return;stopped=true;clearInterval(timer);if(current)current.cancel();
  for(const s of responses)s.destroy();for(const s of sockets)s.destroy();if(server)server.close();
  for(const t of states.values())try{fs.unlinkSync(t.file);}catch(e){}require('./sabr-cache').release(dir);try{fs.rmdirSync(dir);}catch(e){}
 }
 function check(){if(!allowed())throw fail('sabr-session-cancelled');if(problem)throw problem;}
 function ranges(){return [audio,video].map(t=>({itag:t.itag,start:0,end:t.end,first:t.first,last:t.last}));}
 function ingest(payload){
  const p=reader.create(id,true);p.push(payload);
  const selected=p.finish().filter(s=>states.has(s.itag)).sort((a,b)=>a.itag-b.itag||a.offset-b.offset);let changed=false;
  for(const s of selected){
   check();const t=states.get(s.itag),z=s.timing;if(!z||!Number.isSafeInteger(s.offset)||s.offset<0)throw fail('sabr-offset');
   const hash=crypto.createHash('sha256').update(s.data).digest('hex'),key=[z.init,z.seq,z.start,z.duration,s.data.length,hash].join(':');
   if(t.seen.has(s.offset)){if(t.seen.get(s.offset)!==key)throw fail('sabr-conflicting-replay');continue;}
   if(++count>MAX_SEGMENTS||s.offset!==t.next||s.data.length>t.total-t.next)throw fail('sabr-byte-continuity');
   inspect(s.data,z.init===true);
   if(z.init===true){if(t.init||s.offset!==0)throw fail('sabr-duplicate-init');t.init=true;}
   else{
    if(!t.init||!Number.isSafeInteger(z.start)||z.start!==t.end||!Number.isSafeInteger(z.duration)||z.duration<=0||!Number.isSafeInteger(z.seq)||z.seq<0||t.last!==null&&z.seq!==t.last+1||z.start+z.duration>duration*1000+3000)throw fail('sabr-time-continuity');
    if(t.first===null)t.first=z.seq;t.last=z.seq;t.end=z.start+z.duration;
   }
   fs.appendFileSync(t.file,s.data);t.seen.set(s.offset,key);t.next+=s.data.length;changed=true;
  }
  if(!changed)throw fail('sabr-no-progress');
 }
 async function receive(body){
  check();if(++windows>MAX_WINDOWS)throw fail('sabr-window-limit');
  current=(o.fetchWindow||net.fetchBytes)({url:selection.endpoint,body,sabr:true,mime:['application/vnd.yt-ump'],limit:16*1024*1024,timeout:15000,allowed,transport:o.transport});
  let b;try{b=await current.promise;}finally{current=null;}check();ingest(b);
 }
 async function pump(){
  await receive(selection.body);
  while(allowed()){
   while(warming&&allowed()&&((audio.end>=warmSeconds*1000&&video.end>=warmSeconds*1000)||audio.next+video.next>=8*1024*1024))await wait(100);
   check();const body=selection.continuation(ranges());if(body===null)break;
   await receive(body);
  }
  check();if(audio.next!==audio.total||video.next!==video.total||audio.end<duration*1000||video.end<duration*1000)throw fail('sabr-incomplete-media');
  ended=true;
 }
 // Range requests are bounded to the declared track size and block until
 // bytes arrive. The decoder cannot request any other URL or read arbitrary files.
 function serve(q,s){
  if(!allowed()||problem||q.method!=='GET'||q.url!==token||responses.size>=3){s.writeHead(403);s.end();return;}
  const range=q.headers.range,m=range===undefined?null:/^bytes=(\d+)-(\d*)$/.exec(range);
  const start=m?Number(m[1]):0,end=m&&m[2]?Math.min(video.total-1,Number(m[2])):video.total-1;
  if(range!==undefined&&!m||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=video.total){s.writeHead(416,{'Content-Range':'bytes */'+video.total});s.end();return;}
  responses.add(s);s.on('close',()=>responses.delete(s));s.on('error',()=>responses.delete(s));
  const headers={'Content-Type':'video/mp4','Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store','Connection':'close'};
  if(m)headers['Content-Range']='bytes '+start+'-'+end+'/'+video.total;
  s.writeHead(m?206:200,headers);
  (async()=>{let pos=start;try{
   while(pos<=end&&!s.destroyed){check();if(pos>=video.next){if(ended)throw fail('sabr-range-incomplete');await wait(50);continue;}
    const size=Math.min(128*1024,end-pos+1,video.next-pos),b=Buffer.alloc(size),fd=fs.openSync(video.file,'r');
    let n;try{n=fs.readSync(fd,b,0,size,pos);}finally{fs.closeSync(fd);}if(n!==size)throw fail('sabr-range-read');
    pos+=n;if(!s.write(b))await new Promise(r=>{const done=()=>{s.removeListener('drain',done);s.removeListener('close',done);r();};s.once('drain',done);s.once('close',done);});
   }if(!s.destroyed)s.end();
  }catch(e){s.destroy();}})();
 }
 const ready=new Promise((yes,no)=>{
  server=http.createServer(serve);server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>{});if(!allowed()||sockets.size>5)s.destroy();});server.once('error',e=>{stop();no(e);});
  server.listen(0,'127.0.0.1',()=>{if(!allowed()){no(fail('sabr-session-cancelled'));return;}yes('http://127.0.0.1:'+server.address().port+token);});
 });
 const done=pump().catch(e=>{problem=e;for(const s of responses)s.destroy();throw e;});done.catch(()=>{});
 timer=setInterval(()=>{if(!allowed())stop();},100);
 // Copy only the session's own audio bytes; native AAC validation and remux
 // remain in aac-file. The session, not a local URL supplied by metadata,
 // owns this capability.
 function transfer(opt){
  let cancelled=false,copied=0;const fd=fs.openSync(opt.file,'wx',0o600);
  const progress=()=>({stage:'transfer',received:copied,total:audio.total,percent:Math.floor(copied/audio.total*100),bytesPerSecond:Math.round(copied*1000/Math.max(1,Date.now()-startedAt))});
  const promise=(async()=>{try{
   while(copied<audio.total){check();if(cancelled||!opt.allowed())throw fail('sabr-audio-cancelled');
    if(copied>=audio.next){if(ended)throw fail('sabr-audio-incomplete');await wait(50);continue;}
    const n=Math.min(128*1024,audio.next-copied),b=Buffer.alloc(n),input=fs.openSync(audio.file,'r');let got;try{got=fs.readSync(input,b,0,n,copied);}finally{fs.closeSync(input);}if(got!==n)throw fail('sabr-audio-read');
    let at=0;while(at<n){const written=fs.writeSync(fd,b,at,n-at,null);if(written<1)throw fail('sabr-audio-write');at+=written;}copied+=n;if(opt.onProgress)opt.onProgress(progress());
   }check();if(audio.end<duration*1000)throw fail('sabr-audio-incomplete');return {bytes:copied};
  }finally{fs.closeSync(fd);}})();
  return {promise,progress,cancel(){cancelled=true;}};
 }
 return {ready,done,stop,transfer,resume(){warming=false;},failure:()=>problem?'sabr-transfer-failed':null,progress:()=>({windows,receivedAudio:audio.next,receivedVideo:video.next,seconds:Math.min(audio.end,video.end)/1000})};
}
function start(id,kind,o){
 if(!/^[A-Za-z0-9_-]{11}$/.test(id)||!['audio','av'].includes(kind))throw fail('sabr-invalid-id');
 let cancelled=false,session=null,permit=o.allowed,warm=o.prefetch===true,reserved=false,claimed=false;
 const allowed=()=>!cancelled&&permit()===true;
 const metadata=require('./tubehaus-direct-engine').execute('sabr',[id],Object.assign({},o,{allowed}));
 const promise=(async()=>{try{
  const selection=await metadata.promise;if(!allowed())throw fail('sabr-session-cancelled');
  session=create(selection,Object.assign({},o,{allowed}));const url=await session.ready;if(!allowed())throw fail('sabr-session-cancelled');
  const x=selection.source,source={id,duration:x.sabrDuration,height:x.height,width:x.width,fps:x.fps,bytes:x.sabrSizes.audio,container:'mp4',codec:x.codec,sabrLive:true,sabrStartupSeconds:[2,3,4,8].includes(o.startupSeconds)?o.startupSeconds:4};
  sources.set(source,{session,url,reserve(){if(!warm||reserved||claimed||!allowed()||session.failure()||session.progress().seconds<=0)return false;reserved=true;const expiry=Date.now()+10000;permit=()=>Date.now()<expiry;return true;},claim(next){if(!warm)return true;if(claimed)return allowed();if(!reserved||!allowed()||typeof next!=='function'||next()!==true)return false;permit=next;claimed=true;warm=false;session.resume();return true;}});return source;
 }catch(e){if(session)session.stop();throw e;}})();
 return {promise,cancel(){cancelled=true;metadata.cancel();if(session)session.stop();}};
}
function port(source){return sources.get(source)||null;}
module.exports={start,create,port};
