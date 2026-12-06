'use strict';
// A direct authorized media download, incrementally staged on disk rather than
// retained in RAM. BMW's playFile still requires a complete validated file.
const fs=require('fs'),https=require('https'),URL=require('url').URL,uplink=require('./uplink');
const MAX_BYTES=64*1024*1024;
function start(o){
 const u=new URL(o.url),transport=require('./media-redirect').wrap(o.transport||https,o.allowed,o.log);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||typeof o.allowed!=='function'||o.allowed()!==true||
    (!o.transport&&(!/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.hostname)||u.pathname!=='/videoplayback')))
  throw Error('Invalid audio source');
 const trace=code=>{if(o.log)try{o.log(code,'INFO');}catch(e){}};
 const expected=o.bytes;
 if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<1||expected>MAX_BYTES))throw Error('audio-storage-limit');
 let fd=fs.openSync(o.file,'wx',0o600),req=null,res=null,closed=false,total=0,declared=null,watch=null,idle=null,deadline=null,resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 function allowed(){try{return o.allowed()===true;}catch(e){return false;}}
 function finish(e){
  if(closed)return;closed=true;clearInterval(watch);clearTimeout(idle);clearTimeout(deadline);
  if(res)try{res.destroy();}catch(x){}if(req)try{req.destroy();}catch(x){}
  try{fs.closeSync(fd);}catch(x){if(!e)e=x;}fd=null;
  if(e){try{fs.unlinkSync(o.file);}catch(x){}reject(e);}else resolve({bytes:total});
 }
 function activity(){clearTimeout(idle);idle=setTimeout(()=>finish(Error('audio-network-timeout')),30000);}
 watch=setInterval(()=>{if(!allowed())finish(Error('audio-cancelled'));},100);
 deadline=setTimeout(()=>finish(Error('audio-transfer-deadline')),300000);activity();
 try{
  const headers={Accept:'audio/mp4, audio/x-m4a','Accept-Encoding':'identity'};
  const agent=uplink.userAgent(o.userAgent);if(agent)headers['User-Agent']=agent;
  req=transport.get(uplink.addTrustedCA({hostname:u.hostname,port:443,path:u.pathname+u.search,headers,agent:false,rejectUnauthorized:true,lookup:uplink.lookup,method:'GET'}),r=>{
   res=r;if(closed){r.destroy();return;}if(!allowed()){finish(Error('audio-cancelled'));return;}
   trace('HTTP_'+r.statusCode);
   if(r.statusCode!==200){finish(Object.assign(Error('Audio HTTP refusal'),{code:'HTTP_'+r.statusCode}));return;}
   const mime=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase();
   if(['audio/mp4','audio/x-m4a'].indexOf(mime)<0||r.headers['content-encoding']&&r.headers['content-encoding']!=='identity'){finish(Error('Invalid audio response'));return;}
   if(r.headers['content-length']!==undefined){
    const value=String(r.headers['content-length']);declared=Number(value);
    if(!/^\d+$/.test(value)||!Number.isSafeInteger(declared)||declared<1||declared>MAX_BYTES||expected!==undefined&&expected!==declared){finish(Error('Invalid audio length'));return;}
   }
   activity();
   r.on('data',chunk=>{
    if(closed)return;
    if(!allowed()||!Buffer.isBuffer(chunk)||total+chunk.length>MAX_BYTES||declared!==null&&total+chunk.length>declared||expected!==undefined&&total+chunk.length>expected){finish(Error('Audio length or cancellation'));return;}
    if(total===0&&chunk.length)trace('AUDIO_FIRST_BYTES');
    try{let offset=0;while(offset<chunk.length){const n=fs.writeSync(fd,chunk,offset,chunk.length-offset,null);if(n<=0)throw Error('Short audio write');offset+=n;}total+=chunk.length;activity();}catch(e){finish(e);}
   });
   r.on('error',finish);r.on('aborted',()=>finish(Error('Incomplete audio')));
   r.on('end',()=>{if(!allowed()||!total||declared!==null&&total!==declared||expected!==undefined&&total!==expected)finish(Error('Incomplete audio'));else {trace('AUDIO_TRANSFER_DONE');finish();}});
  });
  req.on('error',finish);if(closed)req.destroy();
 }catch(e){finish(e);}
 return {promise:promise,cancel:()=>finish(Error('audio-cancelled'))};
}
module.exports={start:start,MAX_BYTES:MAX_BYTES};
