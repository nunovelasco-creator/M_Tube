'use strict';
// HTTPS transport for an explicitly configured, authorized metadata service.
// No provider identity rotation, arbitrary proxy, challenge handling or redirects.
var https=require('https'),zlib=require('zlib'),URL=require('url').URL,uplink=require('./uplink');
var agents=new Map(),active=new Set(),MAX=4*1024*1024;
function fault(code){return Object.assign(Error(code),{code:code,mediaResponse:true});}
function origin(value){
 var u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw fault('SERVER_ORIGIN_INVALID');
 return u.origin;
}
function agentFor(key){
 if(agents.has(key))return agents.get(key);
 if(agents.size>=4){var first=agents.keys().next().value;agents.get(first).destroy();agents.delete(first);}
 var a=new https.Agent({keepAlive:true,maxSockets:4,maxFreeSockets:2});agents.set(key,a);return a;
}
function request(o){
 var u=new URL(o.url),key=origin(o.server);
 if(u.origin!==key||u.username||u.password||u.hash||!(/^\/api\/(?:p\/health|v1\/search|v1\/videos\/[A-Za-z0-9_-]{11})$/.test(u.pathname)))throw fault('SERVER_PATH_INVALID');
 if(typeof o.allowed!=='function'||o.allowed()!==true)throw fault('CANCELLED');
 var limit=Number.isInteger(o.limit)?Math.min(MAX,o.limit):MAX;if(limit<1)throw fault('RESPONSE_FORMAT');
 var req,res,decoder,timer,watch,closed=false,wire=0,size=0,chunks=[],yes,no;
 var promise=new Promise(function(a,b){yes=a;no=b;});
 function permitted(){try{return o.allowed()===true;}catch(e){return false;}}
 function finish(e){
  if(closed)return;closed=true;active.delete(cancel);clearTimeout(timer);clearInterval(watch);
  if(e){if(decoder&&decoder!==res){if(res)res.unpipe(decoder);decoder.destroy();}if(res)res.destroy();if(req)req.destroy();chunks=[];no(e);}
  else{var b=Buffer.concat(chunks,size);chunks=[];yes(b);}
 }
 function cancel(){finish(fault('CANCELLED'));}
 active.add(cancel);
 timer=setTimeout(function(){finish(fault('TIMEOUT'));},12000);
 watch=setInterval(function(){if(!permitted())finish(fault('CANCELLED'));},100);
 try{
  var headers={Accept:'application/json','Accept-Encoding':'gzip, identity'};
  var auth=require('./tubehaus-server-account').headerFor(u.href);if(auth)headers.Authorization=auth;
  var options=uplink.addTrustedCA({hostname:u.hostname,port:u.port||443,path:u.pathname+u.search,method:'GET',headers:headers,agent:agentFor(key),lookup:uplink.lookup,rejectUnauthorized:true});
  req=(o.transport||https).get(options,function(r){
   res=r;r.on('error',function(){finish(fault('NETWORK'));});r.on('aborted',function(){finish(fault('INCOMPLETE'));});if(closed||!permitted()){r.destroy();finish(fault('CANCELLED'));return;}
   var status=r.statusCode,mime=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase(),encoding=String(r.headers['content-encoding']||'identity').toLowerCase(),declared=r.headers['content-length'];
   if(status!==200){finish(fault(Number.isInteger(status)&&status>=100&&status<=599?'HTTP_'+status:'RESPONSE_FORMAT'));return;}
   if(mime!=='application/json'||['identity','gzip'].indexOf(encoding)<0||(declared!==undefined&&(!/^\d+$/.test(String(declared))||Number(declared)>limit))){finish(fault('RESPONSE_FORMAT'));return;}
   r.on('data',function(b){wire+=b.length;if(wire>limit||!permitted())finish(fault(!permitted()?'CANCELLED':'RESPONSE_FORMAT'));});
   decoder=encoding==='gzip'?zlib.createGunzip():r;
   decoder.on('error',function(){finish(fault('RESPONSE_FORMAT'));});
   decoder.on('data',function(b){if(closed)return;size+=b.length;if(size>limit||!permitted()){finish(fault(!permitted()?'CANCELLED':'RESPONSE_FORMAT'));return;}chunks.push(b);});
   decoder.on('end',function(){if(!permitted())finish(fault('CANCELLED'));else if(!size||(declared!==undefined&&wire!==Number(declared)))finish(fault('INCOMPLETE'));else finish();});
   if(decoder!==r)r.pipe(decoder);
  });
  req.on('error',function(){finish(fault('NETWORK'));});
 }catch(e){finish(fault('NETWORK'));}
 return {promise:promise,cancel:cancel};
}
function close(){active.forEach(function(cancel){cancel();});agents.forEach(function(a){a.destroy();});agents.clear();}
module.exports={request:request,close:close};
