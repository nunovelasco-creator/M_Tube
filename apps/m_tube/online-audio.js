'use strict';
const fs=require('fs');
const https=require('https');
const uplink=require('./uplink');
const URL=require('url').URL;
const LIMIT=16*1024*1024;
// Explicitly licensed/authorized PCM audio. Never asks BMW to open an unverified media container.
function waveInfo(b){
 if(!Buffer.isBuffer(b)||b.length<44||b.length>LIMIT||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE'||b.readUInt32LE(4)!==b.length-8)throw Error('Invalid PCM WAV');
 let fmt=null,data=null,i=12;
 while(i+8<=b.length){
  const tag=b.toString('ascii',i,i+4),n=b.readUInt32LE(i+4),p=i+8;
  if(n>b.length-p||p+n+(n%2)>b.length)throw Error('Invalid WAV chunk');
  if(tag==='fmt '){
   if(fmt||n!==16||b.readUInt16LE(p)!==1)throw Error('PCM only');
   const channels=b.readUInt16LE(p+2),rate=b.readUInt32LE(p+4),align=b.readUInt16LE(p+12),bits=b.readUInt16LE(p+14);
   if((channels!==1&&channels!==2)||[22050,32000,44100,48000].indexOf(rate)<0||bits!==16||align!==channels*2||b.readUInt32LE(p+8)!==rate*align)throw Error('Unsupported PCM format');
   fmt={rate:rate,align:align,channels:channels};
  }else if(tag==='data'){if(data!==null)throw Error('Multiple audio chunks');data=n;}
  else throw Error('Unsupported WAV chunk');
  i=p+n+(n%2);
 }
 if(i!==b.length||!fmt||!data||data%fmt.align)throw Error('Incomplete PCM audio');
 return {seconds:data/(fmt.rate*fmt.align),rate:fmt.rate,channels:fmt.channels};
}
function fetchBytes(o){
 const u=new URL(o.url);
 if(u.protocol!=='https:'||u.username||u.password||u.hash||!Number.isInteger(o.limit)||o.limit<1||o.limit>LIMIT||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('Invalid media request');
 const transport=o.transport||https;
 let req,res,closed=false,timer,watch,resolve,reject,total=0,chunks=[];
 const promise=new Promise((a,b)=>{resolve=a;reject=b;});
 function finish(err,b){
  if(closed)return;closed=true;clearTimeout(timer);clearInterval(watch);
  if(res)res.destroy();if(req)req.destroy();chunks=[];
  if(err)reject(err);else resolve(b);
 }
 function allowed(){try{return o.allowed()===true;}catch(e){return false;}}
 const timeout=Number.isInteger(o.timeout)?Math.max(1000,Math.min(30000,o.timeout)):30000;
 timer=setTimeout(()=>finish(Error('Media request timeout')),timeout);
 watch=setInterval(()=>{if(!allowed())finish(Error('Authorization lost'));},100);
 try{
  const headers={Accept:o.mime.join(', '),'Accept-Encoding':'identity'};
  if(o.tubehausServer===true){const auth=require('./tubehaus-server-account').headerFor(u.href);if(auth)headers.Authorization=auth;}
  const agent=uplink.userAgent(o.userAgent);if(agent)headers['User-Agent']=agent;
  if(o.tubehausWeb===true&&u.hostname==='www.youtube.com'&&['/youtubei/v1/search','/youtubei/v1/player'].includes(u.pathname)&&/^[a-z]{2}(?:-[A-Z]{2})?$/.test(o.language||''))headers['Accept-Language']=o.language;
  const post=o.body!==undefined;
  if(post){
   const sabr=o.sabr===true&&/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.hostname)&&u.pathname==='/videoplayback'&&!u.port&&Buffer.isBuffer(o.body)&&o.body.length>0&&o.body.length<=65536;
   const search=u.hostname==='www.youtube.com'&&u.pathname==='/youtubei/v1/search'&&typeof o.body==='string'&&Buffer.byteLength(o.body)<=8192;
   const tubehaus=o.tubehausWeb===true&&u.hostname==='www.youtube.com'&&u.pathname==='/youtubei/v1/player'&&typeof o.body==='string'&&Buffer.byteLength(o.body)<=8192;
   const pair=o.tubehausPair===true&&u.pathname==='/api/p/auth/app/start'&&!u.search&&o.body===JSON.stringify({name:'M_Tube'});
   if(!sabr&&!search&&!tubehaus&&!pair)throw Error('Unsupported request');
   headers['Content-Type']=sabr?'application/x-protobuf':'application/json';headers['Content-Length']=Buffer.byteLength(o.body);
  }
  const options=uplink.addTrustedCA({hostname:u.hostname,port:u.port||443,path:u.pathname+u.search,rejectUnauthorized:true,agent:false,lookup:uplink.lookup,headers:headers,method:post?'POST':'GET'});
  const receive=r=>{
   res=r;if(closed||!allowed()){r.destroy();finish(Error('Cancelled'));return;}
   const mime=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase(),n=Number(r.headers['content-length']||0);
   // Report only a bounded stage, status and media type. Never expose a URL,
   // response body, redirect destination, cookie, token or streaming query.
   const stage=o.sabr===true?'SABR':u.hostname==='www.youtube.com'&&u.pathname==='/watch'?'YouTube pagina':u.pathname==='/youtubei/v1/search'?'YouTube pesquisa':'Media';
   const type=/^[a-z0-9][a-z0-9.+_-]{0,40}\/[a-z0-9][a-z0-9.+_-]{0,55}$/.test(mime)?mime:'desconhecido';
   const status=Number.isInteger(r.statusCode)&&r.statusCode>=100&&r.statusCode<=599?r.statusCode:0;
   let detail=null,code=null;
   if(status!==200){detail='HTTP '+status;code='HTTP_'+status;}
   else if(o.mime.indexOf(mime)<0){detail='HTTP 200 tipo '+type;code='RESPONSE_FORMAT';}
   else if(!Number.isFinite(n)||n<0||n>o.limit){detail='HTTP 200 tamanho invalido/limite';code='RESPONSE_FORMAT';}
   if(detail){finish(Object.assign(Error(stage+': '+detail),{code:code,mediaResponse:true}));return;}
   r.on('data',b=>{if(closed)return;total+=b.length;if(total>o.limit||!allowed()){finish(Error('Media limit or authorization lost'));return;}chunks.push(b);});
   r.on('error',finish);r.on('aborted',()=>finish(Error('Incomplete media response')));
   r.on('end',()=>{if(!allowed()||!total||(n&&n!==total)){finish(Error('Incomplete media'));return;}finish(null,Buffer.concat(chunks,total));});
  };
  if(post){req=transport.request(options,receive);req.on('error',finish);req.end(o.body);}else{req=transport.get(options,receive);req.on('error',finish);}
 }catch(e){finish(e);}
 return {promise:promise,cancel:()=>finish(Error('Cancelled'))};
}
function startOnlineAudio(o){
 if(!o.allowed()||typeof o.open!=='function')throw Error('Audio unavailable');
 const path=require('path'),dir=fs.mkdtempSync(path.join(o.root,'audio-session-')),file=path.join(dir,'track.wav');
 let stopped=false,request=null,handle=null,reason='stopped';
 const allowed=()=>!stopped&&o.allowed()===true;
 function stop(r){if(stopped)return;stopped=true;reason=r||'stopped';if(request)request.cancel();if(handle)handle.stop(reason);}
 const done=(async()=>{
  try{
   request=fetchBytes({url:o.url,mime:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'],limit:LIMIT,allowed:allowed,transport:o.transport});
   const data=await request.promise;request=null;
   waveInfo(data);
   if(!allowed())return {reason:reason};
   fs.writeFileSync(file,data,{flag:'wx',mode:0o600});
   if(!allowed())return {reason:reason};
   handle=o.open({root:dir,file:file,allowed:allowed,audioOnly:f=>f===file&&allowed()});
   if(stopped)handle.stop(reason);
   return await handle.done;
  }catch(e){return {reason:stopped?reason:'audio-source-error'};}
  finally{try{fs.unlinkSync(file);}catch(e){}try{fs.rmdirSync(dir);}catch(e){}}
 })();
 return {done:done,stop:stop,ownsAudioFocus:()=>!!(handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus()),position:()=>handle&&typeof handle.position==='function'?handle.position():null};
}
module.exports={waveInfo:waveInfo,fetchBytes:fetchBytes,startOnlineAudio:startOnlineAudio};
