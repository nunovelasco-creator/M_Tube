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
 case 'history':l(-12,-5,-12,-12);l(-12,-5,-5,-5);if(cv.arc)cv.arc(x,y,10,13,310,270,c);l(0,-7,0,1);l(0,1,6,5);break;
 case 'settings':for(let i=0;i<8;i++){const a=i*Math.PI/4;l(Math.sin(a)*9,Math.cos(a)*9,Math.sin(a)*14,Math.cos(a)*14);}if(cv.arc)cv.arc(x,y,8,11,0,360,c);break;
 case 'search':if(cv.arc)cv.arc(x-3,y-3,7,10,0,360,c);else p(-3,-3,7);l(5,5,13,13);break;
 case 'back':l(12,0,-12,0);l(-12,0,-2,-10);l(-12,0,-2,10);break;
 case 'power':if(cv.arc)cv.arc(x,y,10,13,40,320,c);l(0,-15,0,-1);break;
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
module.exports={round:round,panel:panel,carbon:carbon,icon:icon,mBadge:mBadge};
