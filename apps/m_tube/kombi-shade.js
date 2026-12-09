'use strict';
// Shade geometry is independent of the metadata card. Legacy geometry remains for migration.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function num(v,def,l,h){const n=parseFloat(v);return Number.isFinite(n)?clamp(n,l,h):def;}
function settings(p){return {transparency:num(p.kombiShadeTransparency,52,0,100),width:num(p.kombiShadeWidth,100,10,100),height:num(p.kombiShadeHeight,100,10,100),x:num(p.kombiShadeX,0,-100,100),y:num(p.kombiShadeY,0,-100,100),diagonal:num(p.kombiShadeDiagonal,0,-100,100),px:p.kombiShadePositionX,py:p.kombiShadePositionY};}
function geometry(w,h,s){
 s=s||{};const sw=Math.max(1,Math.min(w,Math.round(w*num(s.width,100,10,100)/100))),sh=Math.max(1,Math.min(h,Math.round(h*num(s.height,100,10,100)/100)));
 const d=num(s.diagonal,0,-100,100),x=clamp(num(s.x,0,-100,100)+d,-100,100),y=clamp(num(s.y,0,-100,100)+d,-100,100);
 const exact=(v,max,base,ref)=>v!==undefined&&v!=='auto'&&Number.isInteger(Number(v))?Math.round(clamp(Number(v)*ref,0,max)):base;
 return {x:exact(s.px,w-sw,Math.round((w-sw)*(x+100)/200),w/520),y:exact(s.py,h-sh,Math.round((h-sh)*(y+100)/200),h/300),w:sw,h:sh,opacity:(100-num(s.transparency,52,0,100))/100};
}
const scene={w:1920,h:720};
function fullGeometry(p){
 const s=settings(p),w=Math.max(1,Math.round(scene.w*num(p.kombiShadeWidth,27,1,100)/100)),h=Math.max(1,Math.round(scene.h*num(p.kombiShadeHeight,41,1,100)/100));
 const axis=(v,offset,travel)=>v!==undefined&&v!=='auto'&&Number.isInteger(Number(v))?clamp(Number(v),0,travel):Math.round(travel*(clamp(offset+s.diagonal,-100,100)+100)/200);
 return {x:axis(s.px,s.x,scene.w-w),y:axis(s.py,s.y,scene.h-h),w,h,opacity:(100-s.transparency)/100};
}
function migrate(p){
 if(!p||p.kombiShadeSpace==='full')return p;
 const r=geometry(520,300,settings(p));
 return {...p,kombiShadeSpace:'full',kombiShadeWidth:Math.max(1,Math.floor(r.w/1920*100))+'%',kombiShadeHeight:Math.max(1,Math.floor(r.h/720*100))+'%',kombiShadePositionX:String(1135+r.x),kombiShadePositionY:String(190+r.y)};
}
function overlap(r,area){
 if(!r||!area||r.opacity<=0)return null;
 const x=Math.max(r.x,area.x),y=Math.max(r.y,area.y),w=Math.min(r.x+r.w,area.x+area.w)-x,h=Math.min(r.y+r.h,area.y+area.h)-y;
 return w>0&&h>0?{x,y,w,h}:null;
}
function within(r,area){return r&&area&&r.x>=area.x&&r.y>=area.y&&r.x+r.w<=area.x+area.w&&r.y+r.h<=area.y+area.h;}
module.exports={settings,geometry,fullGeometry,migrate,scene,overlap,within};
