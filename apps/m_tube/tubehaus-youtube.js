'use strict';
// HTTPS transport for the youtubei bridge. Header-faithful: the engine's own
// client identity is forwarded instead of being rebuilt. No redirects.
var https=require('https'),URL=require('url').URL,uplink=require('./uplink');
var MAX=6*1024*1024,agent=null,active=new Set();
var ALLOW={'User-Agent':1,'X-YouTube-Client-Name':1,'X-YouTube-Client-Version':1,
 'X-Goog-Api-Format-Version':1,'X-Goog-Visitor-Id':1,'Origin':1,'Referer':1,
 'Accept-Language':1,'Accept':1,'Content-Type':1};
var WEBUA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';
function fault(code){return Object.assign(Error(code),{code:code,mediaResponse:true});}
function keepAlive(){if(!agent)agent=new https.Agent({keepAlive:true,maxSockets:4,maxFreeSockets:2});return agent;}
function route(method,url){
 var u=new URL(url),p=u.pathname;
 if(u.protocol!=='https:'||u.hostname!=='www.youtube.com'||u.username||u.password||u.hash)throw fault('tubehaus-route-denied');
 if(method==='POST'&&!(/^\/youtubei\/v1\/(?:search|player)$/.test(p)&&u.search==='?prettyPrint=false'))throw fault('tubehaus-route-denied');
 if(method==='GET'&&p!=='/'&&p!=='/generate_204'&&p!=='/iframe_api'&&p!=='/sw.js_data'&&p.indexOf('/s/player/')!==0)throw fault('tubehaus-route-denied');
 return u;
}
function headersFor(o,method){
 var out={Accept:'application/json','Accept-Encoding':'identity'};
 if(o.headers&&typeof o.headers==='object'){
  for(var k in o.headers)if(ALLOW[k]===1&&typeof o.headers[k]==='string'&&o.headers[k].length<=1024)out[k]=o.headers[k];
 }
 if(o.cookie)out.Cookie=o.cookie;
 if(method==='POST'){out['Content-Type']='application/json';out['Content-Length']=Buffer.byteLength(o.body);}
 return out;
}
function fetchBytes(o){
 var u=route(o.method,o.url),limit=Number.isInteger(o.limit)?Math.min(MAX,o.limit):MAX;
 if(limit<1)throw fault('RESPONSE_FORMAT');
 if(typeof o.allowed!=='function'||o.allowed()!==true)throw fault('CANCELLED');
 var req,res,closed=false,timer,watch,size=0,chunks=[],resolve,reject;
 var promise=new Promise(function(a,b){resolve=a;reject=b;});
 function permitted(){try{return o.allowed()===true;}catch(e){return false;}}
 function finish(err,buf){
  if(closed)return;closed=true;active.delete(cancel);clearTimeout(timer);clearInterval(watch);
  if(res)res.destroy();if(req)req.destroy();
  if(err){chunks=[];reject(err);}else resolve(buf);
 }
 function cancel(){finish(fault('CANCELLED'));}
 active.add(cancel);
 timer=setTimeout(function(){finish(fault('TIMEOUT'));},Number.isInteger(o.timeout)?o.timeout:9000);
 watch=setInterval(function(){if(!permitted())finish(fault('CANCELLED'));},100);
 try{
  var options=uplink.addTrustedCA({hostname:u.hostname,port:443,path:u.pathname+u.search,method:o.method,
   headers:headersFor(o,o.method),agent:keepAlive(),lookup:uplink.lookup,rejectUnauthorized:true});
  req=(o.transport||https).request(options,function(r){
   res=r;r.on('error',function(){finish(fault('NETWORK'));});
   if(closed||!permitted()){r.destroy();finish(fault('CANCELLED'));return;}
   var status=r.statusCode;
   if(status<200||status>299){finish(fault(Number.isInteger(status)?'HTTP_'+status:'RESPONSE_FORMAT'));return;}
   r.on('data',function(b){size+=b.length;if(size>limit||!permitted()){finish(fault(!permitted()?'CANCELLED':'RESPONSE_FORMAT'));return;}chunks.push(b);});
   r.on('end',function(){if(!permitted())finish(fault('CANCELLED'));else if(!size&&status!==204)finish(fault('INCOMPLETE'));else finish(null,Buffer.concat(chunks,size));});
  });
  req.on('error',function(){finish(fault('NETWORK'));});
  if(o.body!==undefined)req.end(o.body);else req.end();
 }catch(e){finish(fault('NETWORK'));}
 return {promise:promise,cancel:cancel};
}
// Visitor identity: one request, cached, invalidated only by reroll.
var visitorId=null,visitorAt=0,stsValue=null,stsAt=0;
function visitor(allowed,fetch){
 var ttl=visitorId?20*60*1000:60*1000;
 if(visitorAt&&Date.now()-visitorAt<ttl)return Promise.resolve(visitorId);
 var f=fetch||fetchBytes;
 var opts={url:"https://www.youtube.com/sw.js_data",method:"GET",headers:{"User-Agent":WEBUA,"Accept-Language":"en"},cookie:"SOCS=CAI",limit:1536*1024,timeout:9000,allowed:allowed};
 function grab(b){var q=String.fromCharCode(34),t=b.toString("utf8"),i=t.indexOf(q+"Cgt");i=i<0?-1:i+1;var j=i<0?-1:t.indexOf(q,i);return i<0?null:(j<0?t.slice(i):t.slice(i,j));}
 function once(){return f(opts).promise.then(grab,function(){return null;});}
 return once().then(function(v){return v||once();}).then(function(v){visitorId=v||null;visitorAt=v?Date.now():0;return visitorId;},function(){visitorId=null;visitorAt=0;return null;});
}

function reroll(allowed,fetch){visitorId=null;visitorAt=0;return visitor(allowed,fetch);}
function sts(allowed,fetch){
 var ttl=stsValue?30*60*1000:60*1000;
 if(stsAt&&Date.now()-stsAt<ttl)return Promise.resolve(stsValue);
 var f=fetch||fetchBytes;
 var opts={method:"GET",headers:{"User-Agent":WEBUA,"Accept-Language":"en"},cookie:"SOCS=CAI",limit:512*1024,timeout:9000,allowed:allowed};
 function read(b){var m=/"STS":(\d{4,9})/.exec(b.toString("utf8"));stsValue=m?Number(m[1]):null;stsAt=Date.now();return stsValue;}
 return f(Object.assign({url:"https://www.youtube.com/iframe_api"},opts)).promise.then(function(b){
  var m=/"jsUrl":"([^"]+base\.js)"/.exec(b.toString("utf8"));
  if(!m)return read(b);
  var u=m[1].split("\\/").join("/");if(u.charAt(0)==="/")u="https://www.youtube.com"+u;
  return f(Object.assign({url:u},opts)).promise.then(read,function(){return null;});
 },function(){stsValue=null;stsAt=Date.now();return null;});
}

function close(){active.forEach(function(c){c();});if(agent)agent.destroy();agent=null;}
module.exports={fetchBytes:fetchBytes,visitor:visitor,reroll:reroll,sts:sts,close:close};
