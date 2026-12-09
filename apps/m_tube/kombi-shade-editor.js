'use strict';
// Visual editor for the background only, inside the existing card grant.
const shade=require('./kombi-shade'),W=520,H=300,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const scene={w:1920,h:720,x:1135,y:190};
function viewport(a,full=false){
 if(!full){const k=Math.min(a.w/W,a.h/H);return {x:a.x+(a.w-W*k)/2,y:a.y+(a.h-H*k)/2,w:W*k,h:H*k,k};}
 const k=Math.min(a.w/scene.w,a.h/scene.h),sx=a.x+(a.w-scene.w*k)/2,sy=a.y+(a.h-scene.h*k)/2;
 return {x:sx+scene.x*k,y:sy+scene.y*k,w:W*k,h:H*k,k,sx,sy,sw:scene.w*k,sh:scene.h*k};
}
function rect(p){return shade.geometry(W,H,shade.settings(p));}
function coordinates(p,x,y){const r=rect(p),px=Math.round(clamp(x,0,W-r.w)),py=Math.round(clamp(y,0,H-r.h));const pct=(v,travel)=>String(travel?Math.round(v/travel*200-100):0);return {kombiShadeX:pct(px,W-r.w),kombiShadeY:pct(py,H-r.h),kombiShadeDiagonal:'0',kombiShadePositionX:String(px),kombiShadePositionY:String(py)};}
function begin(p,v,x,y){const r=rect(p),px=(x-v.x)/v.k,py=(y-v.y)/v.k;return px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h?{dx:px-r.x,dy:py-r.y}:null;}
function drag(p,v,a,x,y){return coordinates(p,(x-v.x)/v.k-a.dx,(y-v.y)/v.k-a.dy);}
function resize(p,step){const r=rect(p),s=shade.settings(p),d=clamp(step*5,10-Math.min(s.width,s.height),100-Math.max(s.width,s.height)),sizes={kombiShadeWidth:(s.width+d)+'%',kombiShadeHeight:(s.height+d)+'%'},next={...p,...sizes},nr=rect(next);return {...sizes,...coordinates(next,r.x+(r.w-nr.w)/2,r.y+(r.h-nr.h)/2)};}
function draw(cv,p,v,label,pt){
 const fill=(x,y,w,h,c)=>{if(w>0&&h>0)cv.fillRect(Math.round(v.x+x*v.k),Math.round(v.y+y*v.k),Math.max(1,Math.round(w*v.k)),Math.max(1,Math.round(h*v.k)),c);};
 if(Number.isFinite(v.sx)){
  const panel=(x,y,w,h,c)=>cv.fillRect(Math.round(v.sx+x*v.k),Math.round(v.sy+y*v.k),Math.max(1,Math.round(w*v.k)),Math.max(1,Math.round(h*v.k)),c);
  panel(0,0,scene.w,scene.h,'#101722');panel(32,34,scene.w-64,5,'#476776');panel(32,680,scene.w-64,5,'#476776');panel(40,70,6,550,'#51b7e7');panel(1874,70,6,550,'#51b7e7');
  label('0 km/h',v.sx+95*v.k,v.sy+340*v.k,Math.max(10,Math.round(52*v.k)),'#f3f6fb');
  label(pt?'Navegação':'Navigation',v.sx+650*v.k,v.sy+345*v.k,Math.max(9,Math.round(40*v.k)),'#a8bdce');
  label('Power %',v.sx+1640*v.k,v.sy+610*v.k,Math.max(9,Math.round(40*v.k)),'#a8bdce');
  panel(scene.x-5,scene.y-5,W+10,H+10,'#4e7892');
 }
 fill(0,0,W,H,'#101722');const r=rect(p);
 for(let y=0;y<r.h;y+=5)for(let x=0;x<r.w;x+=5){const a=r.opacity*Math.sin(Math.PI*x/r.w)*Math.sin(Math.PI*y/r.h),mix=(base,art)=>Math.round(base*(1-a)+art*a).toString(16).padStart(2,'0');fill(r.x+x,r.y+y,Math.min(5,r.w-x),Math.min(5,r.h-y),'#'+mix(16,87)+mix(23,125)+mix(34,180));}
 const c='#6ec6ff';fill(r.x,r.y,r.w,2,c);fill(r.x,r.y+r.h-2,r.w,2,c);fill(r.x,r.y,2,r.h,c);fill(r.x+r.w-2,r.y,2,r.h,c);
 if(p.kombiCover==='on'){fill(210,27,102,102,'#253b56');fill(210,83,102,30,'#437eaa');}
 if(p.kombiProgress==='on'){const center=(s,y,n)=>label(s,v.x+(W-s.length*n*.6)/2*v.k,v.y+y*v.k,Math.max(7,Math.round(n*v.k)),'#ffffff');center(pt?'Faixa de exemplo':'Example track',171,36);center('M_Tube',210,27);center('1:15 / 3:00',246,22);fill(62,267,396,10,'#435066');fill(62,267,158,10,'#51b7e7');}
 return r;
}
module.exports={viewport,rect,coordinates,begin,drag,resize,draw};
