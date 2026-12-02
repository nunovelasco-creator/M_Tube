'use strict';
const output=require('./video-output');
const online=require('./online-player');
// Integration port, not a bypass: an independent verified vehicle interlock must be injected by the platform.
// No config-file or UI flag can grant this authorization.
function createNativeVideo(o){
 const ctx=o.ctx,authorization=o.authorization,record=o.record;
 let session=null;
 function allowed(){
  try{
   const gpu=ctx.display&&ctx.display.gpu;
   return authorization&&authorization.allowed()===true&&ctx.ui.isVisible('MAIN')===true&&ctx.ui.hasFocus('MAIN')===true&&ctx.display.active('MAIN')===true&&gpu&&gpu.native===true&&gpu.onScreen===true&&gpu.info&&gpu.info.frontGate===true&&gpu.info.video===true;
  }catch(e){return false;}
 }
 function stop(){const s=session;session=null;if(s){s.out.stop();if(s.decoder)s.decoder.stop();}}
 function start(url){
  if(!allowed())throw Error('Verified parked state and foreground video renderer required');
  stop();
  const out=output.createVideoOutput({width:640,height:360,root:o.root,allowed:allowed,record:record,redraw:o.redraw,drop:id=>{const g=ctx.display.gpu;if(g&&typeof g.dropVideo==='function')g.dropVideo(id);}});
  const s={out:out,decoder:null};session=s;
  try{s.decoder=online.startOnlineVideo({url:url,width:640,height:360,fps:15,allowed:allowed,frame:b=>out.frame(b),blank:()=>out.stop()});}
  catch(e){stop();throw e;}
  s.decoder.done.then(()=>{if(session===s)stop();},()=>{if(session===s)stop();});
  return s.decoder.done;
 }
 function draw(cv,x,y,w,h){if(!allowed()){stop();return false;}return !!(session&&session.out.draw(cv,x,y,w,h));}
 if(ctx.ui&&ctx.ui.onVisible)ctx.ui.onVisible((name,on)=>{if(name==='MAIN'&&!on)stop();});
 if(ctx.ui&&ctx.ui.onFocus)ctx.ui.onFocus((name,on)=>{if(name==='MAIN'&&!on)stop();});
 if(ctx.app&&ctx.app.on)ctx.app.on('shutdown',stop);
 if(ctx.onPanic)ctx.onPanic(on=>{if(on)stop();});
 return {allowed:allowed,start:start,draw:draw,stop:stop};
}
module.exports={createNativeVideo:createNativeVideo};
