'use strict';
// A single authorized bounded MP4 transfer. Local read-only loopback range
// server starts only after completion, so the two consumers share exact bytes.
const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto'),spool=require('./audio-spool');
function start(o){
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('video-source-unavailable');
 const dir=fs.mkdtempSync(path.join(o.root,'mtube-mux-')),file=path.join(dir,'source.mp4'),token='/'+crypto.randomBytes(24).toString('hex');
 let stopped=false,request=null,server=null,guard=null,cleanup=null;
 const sockets=new Set(),streams=new Set(),started=Date.now();
 const allowed=()=>{try{return !stopped&&o.allowed()===true;}catch(e){return false;}};
 function trace(c,l){if(o.log)try{o.log(c,l||'INFO');}catch(e){}}
 function metric(k,n){if(Number.isFinite(n)&&n>=0)trace(k+Math.min(999999,Math.round(n)));}
 async function stop(){
  if(cleanup)return cleanup;stopped=true;clearInterval(guard);
  if(request)request.cancel();
  for(const s of streams)s.destroy();
  for(const s of sockets)s.destroy();
  if(server)server.close();
  cleanup=(async()=>{if(request)await request.promise.catch(()=>{});try{fs.unlinkSync(file);}catch(e){}try{fs.rmdirSync(dir);}catch(e){}})();
  return cleanup;
 }
 const ready=(async()=>{
  try{
   trace('MUXED_TRANSFER_START');
   request=spool.start({url:o.url,file,bytes:o.bytes,userAgent:o.userAgent,allowed,transport:o.transport,muxed:true,onProgress:o.onProgress});
   const result=await request.promise;if(!allowed())throw Error('video-source-unavailable');
   const p=request.progress();metric('MUXED_RATE_KBPS_',p.bytesPerSecond/1024);metric('MUXED_BYTES_KB_',result.bytes/1024);metric('MUXED_TRANSFER_MS_',Date.now()-started);trace('MUXED_TRANSFER_DONE');
   const size=result.bytes;
   return await new Promise((resolve,reject)=>{
    server=http.createServer((q,s)=>{
     if(!allowed()||q.method!=='GET'||q.url!==token||streams.size>=4){s.writeHead(403);s.end();return;}
     const raw=q.headers.range,m=raw&&/^bytes=(\d+)-(\d*)$/.exec(raw);
     const start=m?Number(m[1]):0,end=m&&m[2]?Math.min(size-1,Number(m[2])):size-1;
     if(raw&&!m||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start){s.writeHead(416,{'Content-Range':'bytes */'+size});s.end();return;}
     const headers={'Content-Type':'video/mp4','Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Connection':'close'};
     if(m)headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
     const stream=fs.createReadStream(file,{start,end});streams.add(stream);
     stream.once('close',()=>streams.delete(stream));stream.once('error',()=>s.destroy());s.once('close',()=>stream.destroy());
     s.writeHead(m?206:200,headers);stream.pipe(s);
    });
    server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());if(!allowed()||sockets.size>6)s.destroy();});
    server.once('error',reject);server.listen(0,'127.0.0.1',()=>{if(!allowed()){reject(Error('video-source-unavailable'));return;}resolve('http://127.0.0.1:'+server.address().port+token);});
   });
  }catch(e){await stop();throw e;}
 })();
 guard=setInterval(()=>{if(!allowed())stop().catch(()=>{});},100);
 return {ready,stop};
}
module.exports={start};
