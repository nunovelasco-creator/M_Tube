'use strict';
// Same-origin, owned media page. Decode through Chromium's real HTMLMediaElement.
// WebAudio captures only this element's sound; its normal browser output is silent.
// No code from the provider, no DRM, ad suppression, token generation or identity changes.
function html(media,script){
 if(!/^\/[a-f0-9]{48}$/.test(media)||script!==media+'/player.js')throw Error('Invalid local media path');
 return '<!doctype html><meta charset="utf-8"><title>M_Tube</title><video id="m-tube-media" playsinline preload="auto" src="'+media+'"></video><script src="'+script+'"></script>';
}
const javascript=String.raw`
(function(){
 'use strict';
 var v=document.getElementById('m-tube-media'),ctx=null,processor=null,source=null,queue=[],bytes=0,dropped=0;
 var canvas=document.createElement('canvas'),c=canvas.getContext('2d',{alpha:false,willReadFrequently:true}),lastFrame=-1,lastWidth=0,lastHeight=0,frameBuffer=null;
 function encode(b){if(typeof b.toBase64==='function')return b.toBase64();var out='';for(var i=0;i<b.length;i+=8192)out+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(out);}
 window.__mTubeStartAudio=async function(){
  if(!ctx){
   ctx=new AudioContext({sampleRate:48000});
   if(ctx.sampleRate!==48000)throw Error('PCM rate unavailable');
   source=ctx.createMediaElementSource(v);
   // The processor output remains silent: the private PCM recipient owns playback.
   processor=ctx.createScriptProcessor(2048,2,2);
   processor.onaudioprocess=function(e){
    if(v.paused||v.ended||v.readyState<2)return;
    var l=e.inputBuffer.getChannelData(0),r=e.inputBuffer.getChannelData(1),p=new Uint8Array(l.length*4),d=new DataView(p.buffer);
    for(var i=0;i<l.length;i++){
     d.setInt16(i*4,Math.max(-32768,Math.min(32767,Math.round(l[i]*32768))),true);
     d.setInt16(i*4+2,Math.max(-32768,Math.min(32767,Math.round(r[i]*32768))),true);
    }
    queue.push(p);bytes+=p.length;
    while(bytes>192000){var old=queue.shift();bytes-=old.length;dropped+=old.length;}
   };
   source.connect(processor);processor.connect(ctx.destination);
  }
  await ctx.resume();return ctx.state==='running';
 };
 function clamp(n){return Math.max(0,Math.min(255,n));}
 async function frame(w,h){
  if(v.readyState<2||!v.videoWidth||!v.videoHeight)return null;
  var count=v.getVideoPlaybackQuality().totalVideoFrames;
  if(count===lastFrame&&lastWidth===w&&lastHeight===h)return null;
  // Fast path: avoid canvas readback and JS RGB conversion when the decoded
  // frame already has the required size, layout, limited range and matrix.
  // The fallback retains the existing canvas scaling and colour conversion.
  if(typeof VideoFrame==='function'&&v.videoWidth===w&&v.videoHeight===h){
   var vf=null;
   try{
    vf=new VideoFrame(v,{timestamp:Math.round(v.currentTime*1000000)});
    var rect=vf.visibleRect,cs=vf.colorSpace,n=w*h;
    if(vf.format==='I420'&&rect&&rect.x===0&&rect.y===0&&rect.width===w&&rect.height===h&&cs&&cs.fullRange===false&&(cs.matrix==='smpte170m'||cs.matrix==='bt470bg')){
     if(!frameBuffer||frameBuffer.length!==n*3/2)frameBuffer=new Uint8Array(n*3/2);
     await vf.copyTo(frameBuffer,{layout:[{offset:0,stride:w},{offset:n,stride:w/2},{offset:n+n/4,stride:w/2}]});
     lastFrame=count;lastWidth=w;lastHeight=h;return encode(frameBuffer);
    }
   }catch(e){}finally{if(vf)vf.close();}
  }
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  c.fillStyle='#000';c.fillRect(0,0,w,h);
  var scale=Math.min(w/v.videoWidth,h/v.videoHeight),dw=Math.round(v.videoWidth*scale),dh=Math.round(v.videoHeight*scale);
  c.drawImage(v,Math.floor((w-dw)/2),Math.floor((h-dh)/2),dw,dh);
  var rgba=c.getImageData(0,0,w,h).data,n=w*h;
  if(!frameBuffer||frameBuffer.length!==n*3/2)frameBuffer=new Uint8Array(n*3/2);
  var b=frameBuffer,u=n,z=n+n/4;
  for(var y=0;y<h;y+=2)for(var x=0;x<w;x+=2){
   var rs=0,gs=0,bs=0;
   for(var dy=0;dy<2;dy++)for(var dx=0;dx<2;dx++){
    var i=(y+dy)*w+x+dx,j=i*4,r=rgba[j],g=rgba[j+1],a=rgba[j+2];
    b[i]=clamp(((66*r+129*g+25*a+128)>>8)+16);rs+=r;gs+=g;bs+=a;
   }
   var r0=rs>>2,g0=gs>>2,b0=bs>>2;
   b[u++]=clamp(((-38*r0-74*g0+112*b0+128)>>8)+128);
   b[z++]=clamp(((112*r0-94*g0-18*b0+128)>>8)+128);
  }
  lastFrame=count;lastWidth=w;lastHeight=h;return encode(b);
 }
 window.__mTubePacket=async function(w,h,picture){
  var image=picture?await frame(w,h):null;
  var audio=new Uint8Array(bytes),at=0;while(queue.length){var p=queue.shift();audio.set(p,at);at+=p.length;}bytes=0;
  var loss=dropped;dropped=0;
  return {position:v.currentTime,duration:Number.isFinite(v.duration)?v.duration:null,ended:v.ended,paused:v.paused,error:v.error?v.error.code:null,
   pcm:encode(audio),dropped:loss,picture:image};
 };
})();
`;
module.exports={html:html,javascript:javascript};
