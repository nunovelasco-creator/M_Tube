'use strict';
const progress=require('./m-progress');
function create(now){now=now||Date.now;let until=0;return {show:()=>{until=now()+5000;},hide:()=>{until=0;},visible:()=>now()<until};}
function clock(s){return Math.floor(s/60)+':'+('0'+Math.floor(s%60)).slice(-2);}
function render(cv,rect,m,prefs,full){m=m||{};prefs=prefs||{};
 const duration=Number.isFinite(m.duration)&&m.duration>0?m.duration:Number(m.item&&m.item.seconds)||0;
 const pos=Number.isFinite(m.position)&&m.position>=0?m.position:0,ratio=duration>0?Math.min(1,pos/duration):0;
 const opacity=full?Math.max(0,Math.min(100,100-parseInt(prefs.fullscreenBarTransparency||'25',10)))/100:1;
 const alpha=n=>('0'+Math.round(n*opacity).toString(16)).slice(-2);
 const tint=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)?c+alpha(255):c;
 if(opacity===0)return;
 const x=Math.round(rect.x+10),w=Math.max(1,Math.round(rect.w-20)),y=Math.round(rect.y+rect.h-32);
 const target={fillRect:(a,b,c,d,e)=>cv.fillRect(a,b,c,d,tint(e))};
 cv.fillRect(x-5,y-3,w+10,32,'#101722'+alpha(205));
 progress.dual(target,x,y,w,7,ratio,m.progress&&m.progress.cache,false,prefs.progressColor,prefs.bufferColor);
 cv.text(clock(pos)+' / '+(duration>0?clock(duration):'--:--'),x,y+27,15,tint('#f3f6fb'),{literal:true,font:'m-tube-latin'});
}
module.exports={create,render};
