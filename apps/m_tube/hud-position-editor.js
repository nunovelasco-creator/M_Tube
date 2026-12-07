'use strict';
const model=require('./cluster-media');
const scene={w:800,h:480};
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function viewport(area){const k=Math.min(area.w/scene.w,area.h/scene.h);return {x:area.x+(area.w-scene.w*k)/2,y:area.y+(area.h-scene.h*k)/2,w:scene.w*k,h:scene.h*k,k};}
function rect(prefs){return model.box('hud',scene,prefs);}
function coordinates(prefs,x,y){
 const p=Object.assign({},prefs);
 const nearest=(key,target,axis)=>{let best=Number(p[key])||0,dist=Infinity;
  for(let i=-250;i<=250;i++){p[key]=String(i);const r=rect(p),d=Math.abs(r[axis]-target);if(d<dist||(d===dist&&Math.abs(i)<Math.abs(best))){best=i;dist=d;}}
  p[key]=String(best);};
 nearest('hudMediaX',x,'x');nearest('hudMediaY',y,'y');
 return {hudMediaX:p.hudMediaX,hudMediaY:p.hudMediaY};
}
function begin(prefs,v,x,y){const r=rect(prefs),px=(x-v.x)/v.k,py=(y-v.y)/v.k;if(px<r.x||px>r.x+r.w||py<r.y||py>r.y+r.h)return null;return {dx:px-r.x,dy:py-r.y};}
function drag(prefs,v,anchor,x,y){return coordinates(prefs,clamp((x-v.x)/v.k-anchor.dx,0,800),clamp((y-v.y)/v.k-anchor.dy,0,480));}
function draw(cv,prefs,v,label,pt){
 const fill=(x,y,w,h,c)=>cv.fillRect(Math.round(v.x+x*v.k),Math.round(v.y+y*v.k),Math.max(1,Math.round(w*v.k)),Math.max(1,Math.round(h*v.k)),c);
 fill(0,0,800,480,'#0a111d');fill(120,100,485,210,'#203c4d');fill(362,310,243,68,'#203c4d');
 fill(116,320,236,48,'#713c42');
 label(pt?'Velocidade BMW':'BMW speed',v.x+120*v.k,v.y+349*v.k,Math.max(10,Math.round(20*v.k)),'#fff0f0');
 const r=rect(prefs);fill(r.x,r.y,r.w,r.h,'#4e98c2');fill(r.x+2,r.y+2,r.w-4,r.h-4,'#193d56');
 label('HUD',v.x+(r.x+5)*v.k,v.y+(r.y+r.h*.65)*v.k,Math.max(8,Math.min(20,Math.round(r.h*v.k*.48))),'#ffffff');
 return r;
}
module.exports={viewport,rect,coordinates,begin,drag,draw};
