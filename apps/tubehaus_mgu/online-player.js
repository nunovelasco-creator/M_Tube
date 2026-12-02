'use strict';
const https=require('https');
const uplink=require('./uplink');
const URL=require('url').URL;
const child=require('child_process');
// Authorized direct MP4 streams only; no service extraction, redirects, DRM or cached downloads.
// The caller must supply a trusted, independently enforced presentation authorization.
function startOnlineVideo(opts){
 const u=new URL(opts.url),w=opts.width||640,h=opts.height||360,fps=opts.fps||15;
 if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('HTTPS media URL required');
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w>1280||h>720||w%2||h%2||!Number.isInteger(fps)||fps<1||fps>30)throw Error('Unsupported frame format');
 if(typeof opts.allowed!=='function'||typeof opts.frame!=='function'||typeof opts.blank!=='function'||opts.allowed()!==true)throw Error('Playback not permitted');
 const bytes=w*h*3/2,buf=Buffer.alloc(bytes);
 const vf='fps='+fps+',scale='+w+':'+h+':force_original_aspect_ratio=decrease,pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2,scale='+w+':'+h+':out_color_matrix=bt709:out_range=tv,format=yuv420p';
 let req=null,res=null,proc=null,closed=false,used=0,frames=0,total=0,watch=null,idle=null,kill=null,resolveDone;
 const done=new Promise(resolve=>{resolveDone=resolve;});
 const MAX=512*1024*1024;
 function allowed(){try{return opts.allowed()===true;}catch(e){return false;}}
 function finish(reason){
  if(closed)return;closed=true;clearInterval(watch);clearTimeout(idle);
  try{opts.blank();}catch(e){}
  if(res)res.destroy();if(req)req.destroy();
  if(proc){
   try{proc.stdin.destroy();proc.kill('SIGTERM');}catch(e){}
   kill=setTimeout(()=>{try{proc.kill('SIGKILL');}catch(e){}},1000);
  }else resolveDone({reason:reason,frames:frames});
  result=reason;
 }
 let result='ended';
 function touch(){clearTimeout(idle);idle=setTimeout(()=>finish('network-timeout'),15000);}
 watch=setInterval(()=>{if(!allowed())finish('interlock');},100);
 touch();
 try{
  req=https.get({hostname:u.hostname,port:u.port||443,path:u.pathname+u.search,rejectUnauthorized:true,agent:false,lookup:uplink.lookup,headers:{Accept:'video/mp4','Accept-Encoding':'identity'}},r=>{
   res=r;
   if(closed||!allowed()){r.destroy();finish('interlock');return;}
   const ct=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase();
   if(r.statusCode!==200||ct!=='video/mp4'||Number(r.headers['content-length']||0)>MAX){finish('unsupported-response');return;}
   proc=child.spawn(opts.ffmpeg||'ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','pipe','-f','mov','-re','-i','pipe:0','-map','0:v:0','-an','-sn','-dn','-vf',vf,'-f','rawvideo','-pix_fmt','yuv420p','pipe:1'],{stdio:['pipe','pipe','pipe'],windowsHide:true});
   proc.stderr.on('data',()=>{});
   proc.stdin.on('error',()=>finish('decoder-input-error'));
   proc.on('error',()=>finish('decoder-error'));
   proc.on('close',code=>{
    clearTimeout(kill);
    if(!closed){closed=true;clearInterval(watch);clearTimeout(idle);try{opts.blank();}catch(e){}if(res)res.destroy();if(req)req.destroy();result=code===0&&used===0&&frames>0?'ended':'decoder-error';}
    resolveDone({reason:result,frames:frames,code:code});
   });
   proc.stdout.on('data',chunk=>{
    if(closed)return;
    try{let i=0;while(i<chunk.length&&!closed){if(!allowed()){finish('interlock');break;}const n=Math.min(bytes-used,chunk.length-i);chunk.copy(buf,used,i,i+n);used+=n;i+=n;if(used===bytes){if(!allowed()){finish('interlock');break;}if(opts.frame(Buffer.from(buf),{width:w,height:h,seq:++frames})===false){finish('sink-refused');break;}used=0;}}}catch(e){finish('sink-error');}
   });
   r.on('data',b=>{if(closed)return;total+=b.length;if(total>MAX){finish('media-limit');return;}touch();});
   r.on('error',()=>finish('network-error'));r.on('aborted',()=>finish('network-aborted'));
   r.on('end',()=>{clearTimeout(idle);if(!closed)idle=setTimeout(()=>finish('decoder-timeout'),30000);});
   r.pipe(proc.stdin);
  });
  req.on('error',()=>finish('network-error'));
 }catch(e){finish('network-error');}
 return {stop:()=>finish('stopped'),done:done};
}
module.exports={startOnlineVideo:startOnlineVideo};
