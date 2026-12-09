'use strict';
// Playback metadata only; independent of vehicle signals and display transport.
const limits={panel:{w:520,h:300,baseX:1135,baseY:190},hud:{w:360,h:120,baseX:380,baseY:155}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function finite(v,fallback){return Number.isFinite(v)?v:fallback;}
// The complete logical scene is selectable. The actual compositor can still refuse a layer.
function hudRectAllowed(r){
 return !!(r&&[r.x,r.y,r.w,r.h].every(Number.isInteger)&&r.w>0&&r.h>0&&r.x>=0&&r.y>=0&&r.x+r.w<=800&&r.y+r.h<=480);
}
// Conservative reference for native speed/limit: never send opaque pixels over it.
const speedZone={x:106,y:310,w:256,h:68};
function protectHudPixels(r,bytes){
 const x0=Math.max(0,speedZone.x-r.x),x1=Math.min(r.w,speedZone.x+speedZone.w-r.x),y0=Math.max(0,speedZone.y-r.y),y1=Math.min(r.h,speedZone.y+speedZone.h-r.y);
 if(x1<=x0||y1<=y0)return bytes;
 const out=new Uint8Array(bytes);
 for(let y=y0;y<y1;y++)out.fill(0,(y*r.w+x0)*4,(y*r.w+x1)*4);
 return out;
}
function box(target,scene,prefs){
 const b=limits[target];
 if(!b||!scene||!Number.isInteger(scene.w)||!Number.isInteger(scene.h)||scene.w<80||scene.h<40)return null;
 const hud=target==='hud',pct=hud?clamp(finite(parseFloat(prefs.hudMediaSize),60),20,120)/100:1;
 const widthScale=hud?clamp(finite(parseFloat(prefs.hudMediaWidth),pct*100),20,120)/100:1;
 const heightScale=hud?clamp(finite(parseFloat(prefs.hudMediaHeight),pct*100),20,120)/100:1;
 if(hud&&scene.w===800&&scene.h===480){
  const w=Math.round(Math.min(b.w*widthScale,scene.w)),h=Math.round(Math.min(b.h*heightScale,scene.h));
  const dx=clamp(finite(Number(prefs.hudMediaX),0),-250,250),dy=clamp(finite(Number(prefs.hudMediaY),0),-250,250);
  const travel=(n,lo,mid,hi)=>Math.round(n<0?mid+(mid-lo)*n/250:mid+(hi-mid)*n/250);
  const x0=Math.round(120+(485-w)/2),y0=140;
  const exact=(value,fallback,max)=>value!==undefined&&value!=='auto'&&Number.isInteger(Number(value))?clamp(Number(value),0,max):fallback;
  return {x:exact(prefs.hudPositionX,travel(dx,0,x0,800-w),800-w),y:exact(prefs.hudPositionY,travel(dy,0,y0,480-h),480-h),w,h};
 }
 // The HUD layout is designed on an 800x480 canvas. Scale the nominal
 // coordinates and card together; clamping reference pixels on a smaller
 // HUD left the X control pinned to the same edge across much of its range.
 const referenceScale=hud?Math.min(scene.w/800,scene.h/480):1;
 const w=Math.round(Math.min(widthScale*referenceScale*b.w,scene.w)),h=Math.round(Math.min(heightScale*referenceScale*b.h,scene.h));
 const dx=hud?clamp(finite(Number(prefs.hudMediaX),0),-250,250):0,dy=hud?clamp(finite(Number(prefs.hudMediaY),0),-250,250):0;
 const ax=hud?Math.round(b.baseX*scene.w/800):b.baseX;
 const ay=hud?Math.round(b.baseY*scene.h/480):b.baseY;
 return {x:clamp(ax+dx,0,scene.w-w),y:clamp(ay+dy,0,scene.h-h),w:w,h:h};
}
function content(prefs,target,session){
 const mode=prefs.clusterMediaDestination,prefix=target==='hud'?'hud':target==='panel'?'kombi':'';
 if(!prefix||!(mode==='both'||mode===prefix)||!session||session.state!=='playing'||!session.item||session.item.localProbe&&!session.item.clusterProbe)return null;
 const i=session.item;
 if(typeof i.id!=='string'||typeof i.title!=='string'||!i.title.trim()||!Number.isFinite(session.position)||session.position<0)return null;
 const dur=Number.isFinite(session.duration)&&session.duration>0?session.duration:finite(i.seconds,0),pos=Math.floor(dur>0?clamp(session.position,0,dur):session.position);
 const c={id:i.id,title:i.title.slice(0,100),artist:String(i.author||'').slice(0,90),duration:dur,position:pos,
  ratio:dur>0?pos/dur:null,cache:session.cache||null,progressColor:prefs.progressColor||'M',bufferColor:prefs.bufferColor||'M',textColor:prefs.mediaTextColor||'white',hud:target==='hud',textSize:target==='hud'?(prefs.hudMediaText||'large'):'normal',cover:prefs[prefix+'Cover']==='on',shadow:prefs[prefix+'Shade']==='on',progress:prefs[prefix+'Progress']==='on'};
 if(target==='panel')c.shadeSettings=require('./kombi-shade').settings(prefs);
 if(target==='hud'){c.hudShadeTransparency=Number.isFinite(parseFloat(prefs.hudShadeTransparency))?parseFloat(prefs.hudShadeTransparency):52;c.showTitle=prefs.hudTitle===undefined?c.progress:prefs.hudTitle==='on';c.showArtist=prefs.hudArtist===undefined?c.progress:prefs.hudArtist==='on';}
 return c.cover||c.shadow||c.progress||c.showTitle||c.showArtist?c:null;
}
// Report effective movement relative to the zero-offset position at this size.
function hudOffset(prefs,key){
 const scene={w:800,h:480},zero=box('hud',scene,Object.assign({},prefs,{hudMediaX:'0',hudMediaY:'0',hudPositionX:'auto',hudPositionY:'auto'})),r=box('hud',scene,prefs);
 if(!zero||!r)return null;
 return key==='hudMediaX'?r.x-zero.x:r.y-zero.y;
}
module.exports={box:box,content:content,hudOffset:hudOffset,hudRectAllowed:hudRectAllowed,speedZone,protectHudPixels};
