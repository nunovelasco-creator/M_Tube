'use strict';
// BMW M-inspired graphical primitives; no renderer configuration or vehicle controls.
function round(cv,x,y,w,h,r,c){if(typeof cv.roundRect==='function')cv.roundRect(x,y,w,h,r,c);else cv.fillRect(x,y,w,h,c);}
function line(cv,x,y,X,Y,w,c){if(typeof cv.line==='function')cv.line(x,y,X,Y,w,c);else cv.fillRect(Math.min(x,X),Math.min(y,Y),Math.max(w,Math.abs(X-x)),Math.max(w,Math.abs(Y-y)),c);}
function circle(cv,x,y,r,c){if(typeof cv.circle==='function')cv.circle(x,y,r,c);else round(cv,x-r,y-r,r*2,r*2,r,c);}
function panel(cv,x,y,w,h,r,active){round(cv,x,y+3,w,h,r,'#080a0d');round(cv,x,y,w,h,r,active?'#467692':'#353b43');round(cv,x+1,y+1,w-2,h-2,Math.max(1,r-1),active?'#233b50':'#1c2026');}
function carbon(cv,w,h){cv.fillRect(0,0,w,h,'#101216');for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=64){const offset=(y/32)%2?32:0;const at=x+offset;if(at>=w)continue;cv.fillRect(at,y,Math.min(32,w-at),Math.min(16,h-y),'#15181d');if(y+16<h)cv.fillRect(at,y+16,Math.min(32,w-at),Math.min(16,h-y-16),'#12151a');}}
function icon(cv,k,x,y,c){const l=(a,b,d,e)=>line(cv,x+a,y+b,x+d,y+e,2.8,c);const p=(a,b,r)=>circle(cv,x+a,y+b,r,c);
 switch(k){
 case 'home':l(-13,-2,0,-13);l(0,-13,13,-2);l(-10,-3,-10,12);l(10,-3,10,12);l(-10,12,10,12);l(-3,12,-3,3);l(3,3,3,12);l(-3,3,3,3);break;
 case 'shorts':l(3,-14,-9,2);l(-9,2,1,2);l(1,2,-3,14);l(-3,14,10,-3);l(10,-3,0,-3);l(0,-3,3,-14);break;
 case 'subscriptions':case 'library':l(-12,-7,12,-7);l(-12,-7,-12,11);l(-12,11,12,11);l(12,11,12,-7);l(-5,-12,8,-12);l(-3,-3,-3,7);l(-3,-3,6,2);l(6,2,-3,7);break;
 case 'music':l(4,-13,4,8);l(4,-13,13,-9);p(-1,9,5);break;
 case 'resume':l(-10,-11,-10,5);l(-10,-11,10,-3);l(10,-3,-10,5);l(-12,11,12,11);line(cv,x-12,y+11,x+1,y+11,3.8,c);break;
 case 'favorites':l(0,11,-11,0);l(-11,0,-12,-6);l(-12,-6,-7,-11);l(-7,-11,0,-5);l(0,-5,7,-11);l(7,-11,12,-6);l(12,-6,11,0);l(11,0,0,11);break;
 case 'history':l(-12,-5,-12,-12);l(-12,-5,-5,-5);if(cv.arc)cv.arc(x,y,10,13,310,270,c);l(0,-7,0,1);l(0,1,6,5);break;
 case 'settings':for(let i=0;i<8;i++){const a=i*Math.PI/4;l(Math.sin(a)*9,Math.cos(a)*9,Math.sin(a)*14,Math.cos(a)*14);}if(cv.arc)cv.arc(x,y,8,11,0,360,c);break;
 case 'search':if(cv.arc)cv.arc(x-3,y-3,7,10,0,360,c);else p(-3,-3,7);l(5,5,13,13);break;
 case 'back':l(12,0,-12,0);l(-12,0,-2,-10);l(-12,0,-2,10);break;
 case 'power':if(cv.arc)cv.arc(x,y,10,13,40,320,c);l(0,-15,0,-1);break;
 case 'like':l(-12,-2,-6,-2);l(-12,-2,-12,11);l(-12,11,-6,11);l(-6,11,-6,-2);l(-6,-2,-1,-12);l(-1,-12,3,-10);l(3,-10,2,-3);l(2,-3,11,-3);l(11,-3,13,0);l(13,0,10,11);l(10,11,-6,11);break;
 case 'plus':l(-10,0,10,0);l(0,-10,0,10);break;
 default:l(-4,-8,6,0);l(6,0,-4,8);
 }}
// A single integrated tricolour mark, without a separate letter M.
function mBadge(cv,x,y){
 ['#56bceb','#2654a9','#e52b43'].forEach((c,i)=>{
  const left=x+i*15;
  if(typeof cv.quad==='function')cv.quad([[left,y+22],[left+13,y+22],[left+26,y],[left+13,y]],c);
  else line(cv,left+5,y+20,left+18,y+2,9,c);
 });
}
const stripes=['#56bceb','#2654a9','#e52b43'];
function cornerMark(cv,x,y){
 stripes.forEach((c,i)=>{
  const left=x+i*9;
  if(typeof cv.quad==='function')cv.quad([[left,y+5],[left+7,y+5],[left+10,y],[left+3,y]],c);
  else cv.fillRect(left,y,7,5,c);
 });
}
function raised(cv,b,o){
 const x=b.x,y=b.y,w=b.w,h=b.h,r=10,accent=o.focus||b.active,graphite=o.graphite&&!o.light;
 const rim=graphite?(o.focus?'#ff5368':b.active?'#e52b43':'#4a5058'):(o.focus?'#68d2ff':b.active?'#408eb7':o.light?'#9aaec0':'#485e75');
 // Keep both the shadow and bevel inside the hit area.
 round(cv,x,y+3,w,h-3,r,o.light?'#aab8c7':'#06090e');
 round(cv,x,y,w,h-3,r,rim);
 const i=o.focus?3:1;
 const top=graphite?(accent?'#493035':'#343c45'):o.light?(accent?'#e4f6ff':'#fbfdff'):(accent?'#315875':'#304158');
 const mid=graphite?(accent?'#242025':'#1c2229'):o.light?(accent?'#d0e7f6':'#eaf0f6'):(accent?'#213c53':'#222f40');
 const low=graphite?'#090c10':o.light?'#b8c9da':accent?'#162b41':'#101924';
 round(cv,x+i,y+i,w-2*i,h-3-2*i,r-i,mid);
 if(typeof cv.card==='function')cv.card(x+i,y+i,w-2*i,h-3-2*i,r-i,[[0,top],[.35,mid],[1,low]]);
 if(o.material&&o.material(x+6,y+5,w-12,h-14)){
  // Translucent coat: keeps the selected material visible and white labels legible.
  if(typeof cv.gradientRect==='function')cv.gradientRect(x+6,y+5,w-12,h-14,[[0,'#38618155'],[.42,'#10172263'],[1,'#070d16b8']]);
  else cv.fillRect(x+6,y+5,w-12,h-14,'#10172263');
 }
 cv.fillRect(x+13,y+i+2,w-26,1,o.light?'#ffffffd0':'#d9f3ff60');
 cv.fillRect(x+12,y+h-5,w-24,1,o.light?'#6c819b70':'#04070bc4');
}
module.exports={round:round,panel:panel,carbon:carbon,icon:icon,mBadge:mBadge,cornerMark:cornerMark,raised:raised};
