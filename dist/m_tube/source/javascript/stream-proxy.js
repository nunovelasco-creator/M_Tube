'use strict';
// Private loopback CONNECT proxy, only for this process's public media resolver/decoder.
// Network policy and TLS authentication remain in force. No system proxy/DNS changes.
const net=require('net'),http=require('http'),crypto=require('crypto'),uplink=require('./uplink');
function allowedHost(h){return /^(?:[a-z0-9-]+\.)*(?:youtube\.com|googlevideo\.com|ytimg\.com|youtube-nocookie\.com)$/i.test(h);}
function publicIPv4(ip){
 if(net.isIP(ip)!==4)return false;
 const a=ip.split('.').map(Number);
 return !(a[0]===0||a[0]===10||a[0]===127||a[0]>=224||a[0]===169&&a[1]===254||a[0]===172&&a[1]>=16&&a[1]<=31||a[0]===192&&[0,168].indexOf(a[1])>=0||a[0]===100&&a[1]>=64&&a[1]<=127||a[0]===198&&(a[1]===18||a[1]===19));
}
function start(permit,o){
 o=o||{};const trace=(code,level)=>{if(o.log)try{o.log(code,level);}catch(e){}};const sockets=new Set(),secret=crypto.randomBytes(24).toString('hex'),auth='Basic '+Buffer.from('tubehaus:'+secret).toString('base64');
 let closed=false,timer,server;
 const allowed=()=>{try{return !closed&&permit()===true;}catch(e){return false;}};
 function stop(){if(closed)return;closed=true;clearInterval(timer);sockets.forEach(s=>s.destroy());if(server)server.close();}
 function track(s){sockets.add(s);s.on('error',()=>s.destroy());s.on('close',()=>sockets.delete(s));s.setTimeout(30000,()=>s.destroy());}
 const ready=new Promise((resolve,reject)=>{
  if(!allowed()){reject(Error('Proxy not permitted'));return;}
  server=http.createServer((q,s)=>{s.writeHead(405,{'Connection':'close'});s.end();});
  server.on('connection',s=>{track(s);if(sockets.size>16||!allowed())s.destroy();});
  server.on('connect',(req,client,head)=>{
   const m=/^([A-Za-z0-9.-]{1,253}):443$/.exec(req.url||'');
   if(req.headers['proxy-authorization']!==auth){client.end('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="M_Tube"\r\nConnection: close\r\n\r\n');return;}
   if(!allowed()||!m||!allowedHost(m[1])||sockets.size>16){client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
   trace('RESOLVER_DNS_START','INFO');
   (o.lookup||uplink.lookup)(m[1],{family:4},(err,ip)=>{
    if(err||!publicIPv4(ip)||!allowed()||client.destroyed){if(err)trace('RESOLVER_DNS_FAILED','ERROR');client.destroy();return;}
    trace('RESOLVER_DNS_READY','INFO');
    const peer=net.connect({host:ip,port:443});track(peer);
    peer.once('error',()=>trace('RESOLVER_CONNECT_FAILED','ERROR'));
    client.on('close',()=>peer.destroy());peer.on('close',()=>client.destroy());
    peer.once('connect',()=>{
     if(!allowed()||client.destroyed){peer.destroy();return;}
     trace('RESOLVER_CONNECT_READY','INFO');
     client.write('HTTP/1.1 200 Connection Established\r\n\r\n');if(head.length)peer.write(head);
     client.pipe(peer);peer.pipe(client);
    });
   });
  });
  server.once('error',e=>{stop();reject(e);});
  server.listen(0,'127.0.0.1',()=>{if(!allowed()){stop();reject(Error('Authorization lost'));return;}resolve('http://tubehaus:'+secret+'@127.0.0.1:'+server.address().port);});
  timer=setInterval(()=>{if(!allowed())stop();},100);
 });
 return {ready:ready,stop:stop};
}
module.exports={start:start,allowedHost:allowedHost,publicIPv4:publicIPv4};
