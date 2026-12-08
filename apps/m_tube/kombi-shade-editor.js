'use strict';
// Visual editor for the background only, inside the existing card grant.
const shade=require('./kombi-shade'),W=520,H=300,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function viewport(a){const k=Math.min(a.w/W,a.h/H);return {x:a.x+(a.w-W*k)/2,y:a.y+(a.h-H*k)/2,w:W*k,h:H*k,k};}
function rect(p){return shade.geometry(W,H,shade.settings(p));}
function coordinates(p,x,y){const r=rect(p),px=Math.round(clamp(x,0,W-r.w)),py=Math.round(clamp(y,0,H-r.h));const pct=(v,travel)=>String(travel?Math.round(v/travel*200-100):0);return {kombiShadeX:pct(px,W-r.w),kombiShadeY:pct(py,H-r.h),kombiShadeDiagonal:'0',kombiShadePositionX:String(px),kombiShadePositionY:String(py)};}
function begin(p,v,x,y){const r=rect(p),px=(x-v.x)/v.k,py=(y-v.y)/v.k;return px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h?{dx:px-r.x,dy:py-r.y}:null;}
function drag(p,v,a,x,y){return coordinates(p,(x-v.x)/v.k-a.dx,(y-v.y)/v.k-a.dy);}
function resize(p,step){const r=rect(p),s=shade.settings(p),d=clamp(step*5,10-Math.min(s.width,s.height),100-Math.max(s.width,s.height)),sizes={kombiShadeWidth:(s.width+d)+'%',kombiShadeHeight:(s.height+d)+'%'},next={...p,...sizes},nr=rect(next);return {...sizes,...coordinates(next,r.x+(r.w-nr.w)/2,r.y+(r.h-nr.h)/2)};}
function draw(cv,p,v,label,pt){
 const fill=(x,y,w,h,c)=>{if(w>0&&h>0)cv.fillRect(Math.round(v.x+x*v.k),Math.round(v.y+y*v.k),Math.max(1,Math.round(w*v.k)),Math.max(1,Math.round(h*v.k)),c);};
 fill(0,0,W,H,'#101722');const r=rect(p);
 for(let y=0;y<r.h;y+=5)for(let x=0;x<r.w;x+=5){const a=r.opacity*Math.sin(Math.PI*x/r.w)*Math.sin(Math.PI*y/r.h),mix=(base,art)=>Math.round(base*(1-a)+art*a).toString(16).padStart(2,'0');fill(r.x+x,r.y+y,Math.min(5,r.w-x),Math.min(5,r.h-y),'#'+mix(16,87)+mix(23,125)+mix(34,180));}
 const c='#6ec6ff';fill(r.x,r.y,r.w,2,c);fill(r.x,r.y+r.h-2,r.w,2,c);fill(r.x,r.y,2,r.h,c);fill(r.x+r.w-2,r.y,2,r.h,c);
 if(p.kombiCover==='on'){fill(20,62,132,132,'#253b56');fill(25,145,122,40,'#437eaa');}
 if(p.kombiProgress==='on'){const x=p.kombiCover==='on'?170:20;label(pt?'Faixa de exemplo':'Example track',v.x+x*v.k,v.y+105*v.k,Math.round(22*v.k),'#ffffff');label('1:15 / 3:00',v.x+x*v.k,v.y+166*v.k,Math.round(14*v.k),'#d0deef');fill(x,199,W-x-20,5,'#435066');fill(x,199,(W-x-20)*.4,5,'#51b7e7');}
 return r;
}
module.exports={viewport,rect,coordinates,begin,drag,resize,draw};
