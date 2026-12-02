'use strict';
const fs=require('fs');
const child=require('child_process');
const path=require('path');
// Local, authorized files only. No shell, network, streaming URLs or vehicle state simulation.
function startLocalVideo(opts){
 const w=opts.width||640,h=opts.height||360,fps=opts.fps||15;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w>1280||h>720||w%2||h%2||!Number.isInteger(fps)||fps<1||fps>30)throw Error('Unsupported frame format');
 if(typeof opts.allowed!=='function'||typeof opts.frame!=='function'||typeof opts.blank!=='function')throw Error('Required playback ports missing');
 if(opts.allowed()!==true)throw Error('Playback not permitted');
 const file=fs.realpathSync(opts.file),root=fs.realpathSync(opts.root);
 const rel=path.relative(root,file);
 if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||!fs.statSync(file).isFile())throw Error('Local media outside library');
 if(!/\.(mp4|m4v|mov|webm|mkv)$/i.test(file))throw Error('Unsupported local file');
 const bytes=w*h*3/2,buf=Buffer.alloc(bytes);let used=0,ended=false,reason='ended',stderr='',count=0,watch=null,killTimer=null;
 const vf='fps='+fps+',scale='+w+':'+h+':force_original_aspect_ratio=decrease,pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2,scale='+w+':'+h+':out_color_matrix=bt709:out_range=tv,format=yuv420p';
 const proc=child.spawn(opts.ffmpeg||'ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file,pipe','-re','-i',file,'-map','0:v:0','-an','-sn','-dn','-vf',vf,'-f','rawvideo','-pix_fmt','yuv420p','pipe:1'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 let resolveDone;const done=new Promise(resolve=>{resolveDone=resolve;});
 function permitted(){try{return opts.allowed()===true;}catch(e){return false;}}
 function stop(why){if(ended)return;ended=true;reason=why||'stopped';if(watch)clearInterval(watch);watch=null;try{opts.blank();}catch(e){}try{proc.kill('SIGTERM');}catch(e){}killTimer=setTimeout(()=>{try{proc.kill('SIGKILL');}catch(e){}},1000);}
 watch=setInterval(()=>{if(!permitted())stop('interlock');},100);
 proc.stderr.on('data',b=>{if(stderr.length<2048)stderr+=(b.toString()).slice(0,2048-stderr.length);});
 proc.stdout.on('data',chunk=>{if(ended)return;try{let i=0;while(i<chunk.length&&!ended){if(!permitted()){stop('interlock');break;}const n=Math.min(bytes-used,chunk.length-i);chunk.copy(buf,used,i,i+n);used+=n;i+=n;if(used===bytes){if(!permitted()){stop('interlock');break;}if(opts.frame(Buffer.from(buf),{width:w,height:h,seq:++count})===false){stop('sink-refused');break;}used=0;}}}catch(e){stop('sink-error');}});
 proc.on('error',()=>stop('decoder-error'));
 proc.on('close',code=>{if(watch)clearInterval(watch);if(killTimer)clearTimeout(killTimer);if(!ended){ended=true;reason=code===0&&used===0?'ended':'decoder-error';try{opts.blank();}catch(e){}}resolveDone({reason:reason,frames:count,code:code});});
 return {stop:stop,done:done};
}
module.exports={startLocalVideo:startLocalVideo};
