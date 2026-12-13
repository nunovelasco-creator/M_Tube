'use strict';
// A single-source, private HTTP range relay. FFmpeg sees only localhost.
// Upstream HTTPS keeps certificate verification and the Store's DNS lease.
const http=require('http'),https=require('https'),crypto=require('crypto'),URL=require('url').URL;
const uplink=require('./uplink'),origin=require('./resolver').streamURL;
function start(o){
 const source=new URL(origin(o.url)),transport=require('./media-redirect').wrap(o.transport||https,o.allowed,o.log),token='/'+crypto.randomBytes(24).toString('hex');
 const browserPage=o.browserPage===true?require('./browser-media-page'):null;
 const sockets=new Set(),pending=new Set();let closed=false,server,timer,rejectReady,failure=null;
 // Only sanitized upstream status is retained, never headers, URLs or response bodies.
 function failed(status){if(!failure&&Number.isInteger(status)&&status>=300&&status<=599)failure='media-http-'+status;}
 function interrupted(e){if(!failure&&e&&['ECONNRESET','ETIMEDOUT','EPIPE','EAI_AGAIN','ENETUNREACH','EHOSTUNREACH'].includes(e.code))failure='media-network-interrupted';}
 const allowed=()=>{try{return !closed&&o.allowed()===true;}catch(e){return false;}};
 function stop(){if(closed)return;closed=true;clearInterval(timer);if(rejectReady)rejectReady(Error('Media relay unavailable'));pending.forEach(q=>q.destroy());sockets.forEach(s=>s.destroy());if(server)server.close();}
 const ready=new Promise((yes,no)=>{
  rejectReady=no;
  server=http.createServer((q,s)=>{
   if(!allowed()||failure||q.method!=='GET'){s.writeHead(403);s.end();return;}
   if(browserPage&&(q.url==='/player'+token||q.url===token+'/player.js')){
    const html=q.url==='/player'+token;
    s.writeHead(200,{'Content-Type':html?'text/html; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; media-src 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});
    s.end(html?browserPage.html(token,token+'/player.js'):browserPage.javascript);return;
   }
   if(q.url!==token||pending.size>=4){s.writeHead(403);s.end();return;}
   const range=q.headers.range;if(range!==undefined&&!/^bytes=\d+-\d*$/.test(range)){s.writeHead(416);s.end();return;}
   const headers={'Accept-Encoding':'identity',Accept:'video/mp4, video/webm, audio/mp4'};if(range)headers.Range=range;const agent=uplink.userAgent(o.userAgent);if(agent)headers['User-Agent']=agent;
   const requestAt=Date.now();
   let req,response,localClosed=false,upstreamFailed=false,upstreamEnded=false;
   const event=(code,level)=>{if(o.log)try{o.log(code,level||'INFO');}catch(e){}};
   const cancelLocal=()=>{if(localClosed)return;localClosed=true;if(!upstreamEnded&&!upstreamFailed&&allowed())event('RELAY_LOCAL_CANCEL');if(response)response.destroy();if(req)req.destroy();};
   const live=()=>allowed()&&!localClosed&&!s.destroyed&&!(s.socket&&s.socket.destroyed);
   const networkError=e=>{if(!live()||upstreamFailed)return;upstreamFailed=true;interrupted(e);event('RELAY_UPSTREAM_ERROR','ERROR');s.destroy();};
   q.once('aborted',cancelLocal);s.once('close',cancelLocal);
   try{req=transport.get(uplink.addTrustedCA({hostname:source.hostname,port:source.port||443,path:source.pathname+source.search,headers,agent:false,rejectUnauthorized:true,lookup:uplink.lookup}),r=>{
    response=r;if(!live()){cancelLocal();return;}
    if(r.statusCode>=300&&r.statusCode<=599){failed(r.statusCode);r.destroy();s.writeHead(502);s.end();return;}
    const mime=String(r.headers['content-type']||'').split(';')[0].trim();
    const length=Number(r.headers['content-length']),cr=r.headers['content-range'];
    const m=typeof cr==='string'&&/^bytes (\d+)-(\d+)\/(\d+)$/.exec(cr);
    const requested=range&&Number(range.slice(6).split('-')[0]);
    const validRange=r.statusCode===206&&m&&Number(m[1])===requested&&Number(m[2])>=Number(m[1])&&Number(m[3])>Number(m[2])&&Number(m[2])-Number(m[1])+1===length;
    if((!validRange&&!(r.statusCode===200&&(!range||requested===0)))||['video/mp4','video/webm','audio/mp4','audio/x-m4a'].indexOf(mime)<0||!Number.isSafeInteger(length)||length<1){r.destroy();s.writeHead(502);s.end();return;}
    const h={'Content-Type':mime,'Content-Length':String(length),'Accept-Ranges':'bytes','Connection':'close'};if(validRange)h['Content-Range']=cr;
    s.writeHead(r.statusCode,h);r.once('end',()=>{upstreamEnded=true;});r.on('error',networkError);r.on('aborted',()=>networkError({code:'ECONNRESET'}));
    // Sample delivery, not capacity: decoder backpressure can reduce this rate.
    // Count only bytes passing through the existing authorized request.
    if(o.measure===true&&typeof o.log==='function'){
     let received=0,first=0,logged=false,done=false;
     const trace=c=>{try{o.log(c,'INFO');}catch(e){}};
     function sample(){if(logged||!received||!first)return;logged=true;
      trace('RELAY_TTFB_MS_'+Math.min(999999,Math.max(0,first-requestAt)));
      trace('RELAY_DELIVERY_KBPS_'+Math.min(999999,Math.round(received*1000/Math.max(1,Date.now()-first)/1024)));
      trace('RELAY_SAMPLE_KB_'+Math.min(999999,Math.ceil(received/1024)));
     }
     r.on('data',b=>{if(!first)first=Date.now();received+=b.length;if(received>=65536&&Date.now()-first>=1000)sample();});
     const end=()=>{if(!done){done=true;if(received>=16384&&Date.now()-first>=250)sample();}};
     r.once('end',end);s.once('close',end);
    }
    r.pipe(s);
   });pending.add(req);req.on('close',()=>pending.delete(req));req.on('error',networkError);req.setTimeout(30000,()=>{if(live())networkError({code:'ETIMEDOUT'});req.destroy();});if(localClosed)req.destroy();
   }catch(e){s.destroy();}
  });
  server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());if(!allowed()||sockets.size>6)s.destroy();});
  server.once('error',e=>{stop();no(e);});
  server.listen(0,'127.0.0.1',()=>{if(!allowed()){stop();no(Error('Media relay unavailable'));return;}rejectReady=null;yes('http://127.0.0.1:'+server.address().port+(browserPage?'/player':'')+token);});
  timer=setInterval(()=>{if(!allowed())stop();},100);
 });
 return {ready:ready,stop:stop,failure:()=>failure};
}
module.exports={start:start};
