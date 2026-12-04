'use strict';
// Playback metadata only; independent of vehicle signals and display transport.
const limits={panel:{w:520,h:300,baseX:1135,baseY:190},hud:{w:360,h:120,baseX:380,baseY:155}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function finite(v,fallback){return Number.isFinite(v)?v:fallback;}
function box(target,scene,prefs){
 const b=limits[target];
 if(!b||!scene||!Number.isInteger(scene.w)||!Number.isInteger(scene.h)||scene.w<80||scene.h<40)return null;
 const hud=target==='hud',pct=hud?clamp(finite(parseFloat(prefs.hudMediaSize),60),40,120)/100:1;
 const scale=Math.min(pct,scene.w/b.w,scene.h/b.h);
 const w=Math.round(b.w*scale),h=Math.round(b.h*scale);
 const dx=hud?clamp(finite(Number(prefs.hudMediaX),0),-120,120):0,dy=hud?clamp(finite(Number(prefs.hudMediaY),0),-120,120):0;
 return {x:clamp(b.baseX+dx,0,scene.w-w),y:clamp(b.baseY+dy,0,scene.h-h),w:w,h:h};
}
function content(prefs,target,session){
 const mode=prefs.clusterMediaDestination,prefix=target==='hud'?'hud':target==='panel'?'kombi':'';
 if(!prefix||!(mode==='both'||mode===prefix)||!session||session.state!=='playing'||!session.item||session.item.localProbe)return null;
 const i=session.item;
 if(typeof i.id!=='string'||typeof i.title!=='string'||!i.title.trim()||!Number.isFinite(session.position)||session.position<0)return null;
 const dur=finite(i.seconds,0),pos=dur>0?clamp(session.position,0,dur):session.position;
 const c={id:i.id,title:i.title.slice(0,100),artist:String(i.author||'').slice(0,90),duration:dur,position:pos,
  ratio:dur>0?pos/dur:null,cover:prefs[prefix+'Cover']==='on',shadow:prefs[prefix+'Shade']==='on',progress:prefs[prefix+'Progress']==='on'};
 return c.cover||c.shadow||c.progress?c:null;
}
module.exports={box:box,content:content};
