'use strict';
// Standard HTTPS media redirects only. Never retry a refusal or change the
// provider's identity, credentials or signed URL. No arbitrary redirect hosts.
const URL=require('url').URL,EventEmitter=require('events'),https=require('https');
function target(location,base){
 if(typeof location!=='string'||location.length>16384||/[\r\n]/.test(location))throw Error('invalid media redirect');
 const u=new URL(location,base);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!/(^|\.)googlevideo\.com$/i.test(u.hostname)||u.pathname!=='/videoplayback')throw Error('invalid media redirect');
 return u;
}
function wrap(transport,allowed,log){
 transport=transport||https;
 return {get:function(opts,receive){
  const outer=new EventEmitter();let req=null,res=null,closed=false,hop=0,timerMs=0,onTimeout,seq=0;
  let current=new URL('https://'+opts.hostname+(opts.port&&String(opts.port)!=='443'?':'+opts.port:'')+opts.path);const registered=require('./tubehaus-server-media').admitted(current.href),providerOrigin=/(^|\.)googlevideo\.com$/i.test(current.hostname)&&current.pathname==='/videoplayback'&&!current.port;const visited=new Set([current.href]);
  const permit=()=>{try{return !closed&&allowed()===true;}catch(e){return false;}};
  outer.destroy=function(){if(closed)return;closed=true;seq++;if(res)try{res.destroy();}catch(e){}if(req)try{req.destroy();}catch(e){}outer.emit('close');};
  function fail(e){if(closed)return;outer.emit('error',e);outer.destroy();}
  outer.setTimeout=function(ms,cb){timerMs=ms;onTimeout=cb;if(req&&req.setTimeout)req.setTimeout(ms,cb);return outer;};
  function next(){
   if(!permit()){fail(Error('media-cancelled'));return;}
   const n=++seq;const headers=Object.assign({},opts.headers);
   // Do not forward secrets or arbitrary origin headers, even on same host.
   for(const k of Object.keys(headers))if(!/^(accept|accept-encoding|range|user-agent)$/i.test(k))delete headers[k];
   if(registered){const auth=require('./tubehaus-server-account').headerFor(current.href);if(auth)headers.Authorization=auth;}
   try{
    req=transport.get(Object.assign({},opts,{hostname:current.hostname,port:current.port||443,path:current.pathname+current.search,headers,rejectUnauthorized:true}),r=>{
     if(closed||n!==seq){r.destroy();return;}res=r;
     if(!permit()){r.destroy();outer.destroy();return;}
     if([301,302,303,307,308].indexOf(r.statusCode)>=0){
      let u;try{if(registered||!providerOrigin)throw Error('server redirects disabled');u=target(r.headers.location,current.href);if(hop>=4||visited.has(u.href))throw Error('redirect limit');}
      catch(e){receive(r);return;} // original HTTP status remains visible
      hop++;visited.add(u.href);current=u;
      seq++;res=null;const previous=req;req=null;
      r.destroy();if(previous)try{previous.destroy();}catch(e){}
      if(log)try{log('MEDIA_REDIRECT','INFO');}catch(e){}
      process.nextTick(next);return;
     }
     receive(r);
    });
    req.on('error',e=>{if(n===seq&&!closed)fail(e);});
    req.on('close',()=>{if(n===seq&&!closed)outer.emit('close');});
    if(timerMs&&req.setTimeout)req.setTimeout(timerMs,onTimeout);
   }catch(e){fail(e);}
  }
  process.nextTick(next);return outer;
 }};
}
module.exports={target:target,wrap:wrap};
