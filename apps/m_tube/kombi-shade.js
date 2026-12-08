'use strict';
// Adjust only the artwork shading INSIDE the already granted metadata card.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function num(v,def,l,h){const n=parseFloat(v);return Number.isFinite(n)?clamp(n,l,h):def;}
function settings(p){return {transparency:num(p.kombiShadeTransparency,52,0,100),width:num(p.kombiShadeWidth,100,10,100),height:num(p.kombiShadeHeight,100,10,100),x:num(p.kombiShadeX,0,-100,100),y:num(p.kombiShadeY,0,-100,100),diagonal:num(p.kombiShadeDiagonal,0,-100,100),px:p.kombiShadePositionX,py:p.kombiShadePositionY};}
function geometry(w,h,s){
 s=s||{};const sw=Math.max(1,Math.min(w,Math.round(w*num(s.width,100,10,100)/100))),sh=Math.max(1,Math.min(h,Math.round(h*num(s.height,100,10,100)/100)));
 const d=num(s.diagonal,0,-100,100),x=clamp(num(s.x,0,-100,100)+d,-100,100),y=clamp(num(s.y,0,-100,100)+d,-100,100);
 const exact=(v,max,base,ref)=>v!==undefined&&v!=='auto'&&Number.isInteger(Number(v))?Math.round(clamp(Number(v)*ref,0,max)):base;
 return {x:exact(s.px,w-sw,Math.round((w-sw)*(x+100)/200),w/520),y:exact(s.py,h-sh,Math.round((h-sh)*(y+100)/200),h/300),w:sw,h:sh,opacity:(100-num(s.transparency,52,0,100))/100};
}
module.exports={settings,geometry};
