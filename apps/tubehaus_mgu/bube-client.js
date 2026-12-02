'use strict';
// Bube public control-socket protocol (GPL source archive 543a23b).
// Independent implementation; no account, token or cookie access, no root service changes.
const net=require('net'),fs=require('fs');
const SOCKET='/run/drake1804-ytplay/ctl.sock',ID=/^[A-Za-z0-9_-]{11}$/;
function available(){try{return fs.statSync(SOCKET).isSocket();}catch(e){return false;}}
function validId(id){return typeof id==='string'&&ID.test(id);}
function request(command,opts){
 opts=opts||{};const transport=opts.net||net,limit=opts.limit||512*1024;
 if(!/^(?:thumb [A-Za-z0-9_-]{11}|status|play [A-Za-z0-9_-]{11}|stop)$/.test(command))return Promise.reject(Error('Invalid Bube command'));
 return new Promise((resolve,reject)=>{
  let socket=null,done=false,buf='',timer;
  const finish=(err,val)=>{if(done)return;done=true;clearTimeout(timer);if(socket)socket.destroy();if(err)reject(err);else resolve(val);};
  timer=setTimeout(()=>finish(Error('Bube timeout')),opts.timeout||12000);
  try{
   socket=transport.createConnection(opts.socket||SOCKET);
   socket.setEncoding('utf8');
   socket.once('connect',()=>{socket.write(command+'\n');});
   socket.on('data',d=>{
    if(done)return;buf+=d;if(buf.length>limit){finish(Error('Bube response too large'));return;}
    const i=buf.indexOf('\n');if(i<0)return;
    try{const a=JSON.parse(buf.slice(0,i));if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Invalid Bube response');finish(null,a);}catch(e){finish(e);}
   });
   socket.on('error',finish);socket.once('close',()=>finish(Error('Bube disconnected')));
  }catch(e){finish(e);}
 });
}
function pixels(a){
 if(!a||a.ok!==true||!Number.isInteger(a.w)||!Number.isInteger(a.h)||a.w<1||a.h<1||a.w>320||a.h>180||typeof a.rgba!=='string'||a.rgba.length!==Math.ceil(a.w*a.h*4/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.rgba))throw Error('Invalid thumbnail');
 const data=Buffer.from(a.rgba,'base64');if(data.length!==a.w*a.h*4)throw Error('Invalid pixel length');
 // Native IMAGE uses premultiplied RGBA; Bube produces opaque pixels.
 for(let i=0;i<data.length;i+=4){const alpha=data[i+3];if(alpha!==255){data[i]=Math.round(data[i]*alpha/255);data[i+1]=Math.round(data[i+1]*alpha/255);data[i+2]=Math.round(data[i+2]*alpha/255);}}
 return {w:a.w,h:a.h,data:data};
}
function thumbnail(id,opts){if(!validId(id))return Promise.reject(Error('Invalid video id'));return request('thumb '+id,opts).then(pixels);}
module.exports={available:available,validId:validId,request:request,thumbnail:thumbnail,pixels:pixels};
