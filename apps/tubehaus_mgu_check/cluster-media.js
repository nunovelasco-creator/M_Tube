'use strict';
// Playback metadata only; independent of vehicle signals and display transport.
const limits={panel:{w:520,h:300,baseX:1135,baseY:190},hud:{w:360,h:120,baseX:380,baseY:155}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function finite(v,fallback){return Number.isFinite(v)?v:fallback;}
function box(target,scene,prefs){
 const b=limits[target];
 if(!b||!scene||!Number.isInteger(scene.w)||!Number.isInteger(scene.h)||scene.w<80||scene.h<40)return null;
 const hud=target==='hud',pct=hud?clamp(finite(parseFloat(prefs.hudMediaSize),60),20,120)/100:1;
 // Redline documents the physical 800x480 projection window (120,100,485,278)
 // and the BMW speed region beginning at y=320. Keep the whole static card
 // within the upper part of that window, even at maximum offset or size.
 if(hud&&scene.w===800&&scene.h===480){
  const safe={x:120,y:100,w:485,h:210},scale=Math.min(pct,safe.w/b.w,safe.h/b.h);
  const w=Math.round(b.w*scale),h=Math.round(b.h*scale);
  const dx=clamp(finite(Number(prefs.hudMediaX),0),-250,250),dy=clamp(finite(Number(prefs.hudMediaY),0),-250,250);
  return {x:clamp(Math.round(safe.x+(safe.w-w)/2)+dx,safe.x,safe.x+safe.w-w),y:clamp(140+dy,safe.y,safe.y+safe.h-h),w:w,h:h};
 }
 // The HUD layout is designed on an 800x480 canvas. Scale the nominal
 // coordinates and card together; clamping reference pixels on a smaller
 // HUD left the X control pinned to the same edge across much of its range.
 const referenceScale=hud?Math.min(scene.w/800,scene.h/480):1;
 const scale=Math.min(pct*referenceScale,scene.w/b.w,scene.h/b.h);
 const w=Math.round(b.w*scale),h=Math.round(b.h*scale);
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
  ratio:dur>0?pos/dur:null,cover:prefs[prefix+'Cover']==='on',shadow:prefs[prefix+'Shade']==='on',progress:prefs[prefix+'Progress']==='on'};
 return c.cover||c.shadow||c.progress?c:null;
}
// Report effective movement relative to the zero-offset position at this size.
function hudOffset(prefs,key){
 const scene={w:800,h:480},zero=box('hud',scene,Object.assign({},prefs,{hudMediaX:'0',hudMediaY:'0'})),r=box('hud',scene,prefs);
 if(!zero||!r)return null;
 return key==='hudMediaX'?r.x-zero.x:r.y-zero.y;
}
module.exports={box:box,content:content,hudOffset:hudOffset};
