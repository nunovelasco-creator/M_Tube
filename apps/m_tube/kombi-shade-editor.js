'use strict';
// Entire logical DKOMBI canvas; artwork selection is independent of display grants.
const shade=require('./kombi-shade'),W=1920,H=720,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function viewport(a){const k=Math.min(a.w/W,a.h/H);return {x:a.x+(a.w-W*k)/2,y:a.y+(a.h-H*k)/2,w:W*k,h:H*k,k};}
function rect(p){return shade.fullGeometry(p);}
function coordinates(p,x,y){const r=rect(p),px=Math.round(clamp(x,0,W-r.w)),py=Math.round(clamp(y,0,H-r.h));const pct=(v,travel)=>String(travel?Math.round(v/travel*200-100):0);return {kombiShadeX:pct(px,W-r.w),kombiShadeY:pct(py,H-r.h),kombiShadeDiagonal:'0',kombiShadePositionX:String(px),kombiShadePositionY:String(py)};}
function begin(p,v,x,y){const r=rect(p),px=(x-v.x)/v.k,py=(y-v.y)/v.k;return px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h?{dx:px-r.x,dy:py-r.y}:null;}
function drag(p,v,a,x,y){return coordinates(p,(x-v.x)/v.k-a.dx,(y-v.y)/v.k-a.dy);}
function resizeAxis(p,key,value){const r=rect(p),sizes={[key]:value},next={...p,...sizes},nr=rect(next);return {...sizes,...coordinates(next,r.x+(r.w-nr.w)/2,r.y+(r.h-nr.h)/2)};}
function resize(p,step){const r=rect(p),sizes={kombiShadeWidth:clamp(Math.round(r.w/W*100)+step*5,1,100)+'%',kombiShadeHeight:clamp(Math.round(r.h/H*100)+step*5,1,100)+'%'},next={...p,...sizes},nr=rect(next);return {...sizes,...coordinates(next,r.x+(r.w-nr.w)/2,r.y+(r.h-nr.h)/2)};}
function draw(cv,p,v,label,pt){
 const fill=(x,y,w,h,c)=>{if(w>0&&h>0)cv.fillRect(Math.round(v.x+x*v.k),Math.round(v.y+y*v.k),Math.max(1,Math.round(w*v.k)),Math.max(1,Math.round(h*v.k)),c);};
 fill(0,0,W,H,'#101722');fill(32,34,W-64,5,'#476776');fill(32,680,W-64,5,'#476776');fill(40,70,6,550,'#51b7e7');fill(1874,70,6,550,'#51b7e7');
 const r=rect(p),step=Math.max(5,Math.round(3/v.k));
 for(let y=0;y<r.h;y+=step)for(let x=0;x<r.w;x+=step){const a=r.opacity*Math.sin(Math.PI*x/r.w)*Math.sin(Math.PI*y/r.h),mix=(base,art)=>Math.round(base*(1-a)+art*a).toString(16).padStart(2,'0');fill(r.x+x,r.y+y,Math.min(step,r.w-x),Math.min(step,r.h-y),'#'+mix(16,87)+mix(23,125)+mix(34,180));}
 const c='#6ec6ff',b=Math.max(2,Math.round(1/v.k));fill(r.x,r.y,r.w,b,c);fill(r.x,r.y+r.h-b,r.w,b,c);fill(r.x,r.y,b,r.h,c);fill(r.x+r.w-b,r.y,b,r.h,c);
 const text=(s,x,y,n,color='#ffffff')=>label(s,v.x+x*v.k,v.y+y*v.k,Math.max(7,Math.round(n*v.k)),color);
 text('0 km/h',95,340,52);text(pt?'Navegação':'Navigation',650,345,40,'#a8bdce');text('Power %',1640,610,40,'#a8bdce');
 if(p.kombiCover==='on'){fill(1345,217,102,102,'#253b56');fill(1345,273,102,30,'#437eaa');}
 if(p.kombiProgress==='on'){const center=(s,y,n)=>text(s,1135+(520-s.length*n*.6)/2,190+y,n);center(pt?'Faixa de exemplo':'Example track',171,36);center('M_Tube',210,27);center('1:15 / 3:00',246,22);fill(1197,457,396,10,'#435066');fill(1197,457,158,10,'#51b7e7');}
 return r;
}
module.exports={viewport,rect,coordinates,begin,drag,resize,resizeAxis,draw};
