'use strict';
const model=require('./cluster-media');
const scene={w:800,h:480};
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function viewport(area){const k=Math.min(area.w/scene.w,area.h/scene.h);return {x:area.x+(area.w-scene.w*k)/2,y:area.y+(area.h-scene.h*k)/2,w:scene.w*k,h:scene.h*k,k};}
function rect(prefs){return model.box('hud',scene,prefs);}
function coordinates(prefs,x,y){
 const p={...prefs,hudPositionX:'auto',hudPositionY:'auto'},r=rect(prefs);
 const px=Math.round(clamp(x,0,800-r.w)),py=Math.round(clamp(y,0,480-r.h));
 const nearest=(key,target,axis)=>{let best=0,dist=Infinity;
  for(let i=-250;i<=250;i++){p[key]=String(i);const d=Math.abs(rect(p)[axis]-target);if(d<dist||(d===dist&&Math.abs(i)<Math.abs(best))){best=i;dist=d;}}
  p[key]=String(best);};
 nearest('hudMediaX',px,'x');nearest('hudMediaY',py,'y');
 return {hudMediaX:p.hudMediaX,hudMediaY:p.hudMediaY,hudPositionX:String(px),hudPositionY:String(py)};
}
// Scale both axes in equal percentage steps and retain the card centre where permitted.
function resize(prefs,step){
 const r=rect(prefs),pct=k=>{const n=parseFloat(prefs[k]);return Number.isFinite(n)?n:parseFloat(prefs.hudMediaSize)||60;};
 const w=pct('hudMediaWidth'),h=pct('hudMediaHeight'),d=clamp(step*10,20-Math.min(w,h),120-Math.max(w,h));
 const sizes={hudMediaWidth:(w+d)+'%',hudMediaHeight:(h+d)+'%'},next={...prefs,...sizes},nr=rect(next);
 return {...sizes,...coordinates(next,r.x+(r.w-nr.w)/2,r.y+(r.h-nr.h)/2)};
}
function begin(prefs,v,x,y){const r=rect(prefs),px=(x-v.x)/v.k,py=(y-v.y)/v.k;if(px<r.x||px>r.x+r.w||py<r.y||py>r.y+r.h)return null;return {dx:px-r.x,dy:py-r.y};}
function drag(prefs,v,anchor,x,y){return coordinates(prefs,clamp((x-v.x)/v.k-anchor.dx,0,800),clamp((y-v.y)/v.k-anchor.dy,0,480));}
function draw(cv,prefs,v,label,pt){
 const fill=(x,y,w,h,c)=>cv.fillRect(Math.round(v.x+x*v.k),Math.round(v.y+y*v.k),Math.max(1,Math.round(w*v.k)),Math.max(1,Math.round(h*v.k)),c);
 fill(0,0,800,480,'#203c4d');
 fill(116,320,236,48,'#713c42');
 label(pt?'Velocidade BMW':'BMW speed',v.x+120*v.k,v.y+349*v.k,Math.max(10,Math.round(20*v.k)),'#fff0f0');
 const r=rect(prefs);fill(r.x,r.y,r.w,r.h,'#4e98c2');fill(r.x+2,r.y+2,r.w-4,r.h-4,'#193d56');
 const p=Math.max(2,Math.round(r.h*.025)),arm=Math.min(Math.floor(r.h*.25),Math.floor(r.w*.15));
 if(arm>p){for(const x of [r.x,r.x+r.w-arm])for(const y of [r.y,r.y+r.h-arm]){fill(x,y===r.y?r.y:r.y+r.h-p,arm,p,'#f5f7ff');fill(x===r.x?r.x:r.x+r.w-p,y,p,arm,'#f5f7ff');}const x=r.x+Math.floor(r.w/2),y=r.y+Math.floor(r.h/2);fill(x-arm,y,arm*2,p,'#6ec6ff');fill(x,y-arm,p,arm*2,'#6ec6ff');}
 const z=model.speedZone,xx=Math.max(r.x,z.x),yy=Math.max(r.y,z.y),ww=Math.min(r.x+r.w,z.x+z.w)-xx,hh=Math.min(r.y+r.h,z.y+z.h)-yy;if(ww>0&&hh>0)fill(xx,yy,ww,hh,'#713c42');
 return r;
}
module.exports={viewport,rect,coordinates,resize,begin,drag,draw};
