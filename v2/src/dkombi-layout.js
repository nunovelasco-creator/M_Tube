'use strict';
var settings=require('./dkombi-settings');
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function plain(v){return typeof v==='string'?v.slice(0,2048).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim():'';}
function shorten(s,n){var a=Array.from(s);return a.length>n?a.slice(0,n-1).join('')+'…':s;}
function stamp(s){s=Number.isFinite(s)?Math.max(0,Math.floor(s)):0;var h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+('0'+m).slice(-2):m)+':'+('0'+s%60).slice(-2);}
function fit(s,w,preferred,min,mode,measure){
 var n=preferred;s=plain(s);
 function width(t,size){var v=measure(t,size);if(!Number.isFinite(v)||v<0)throw Error('invalid-font-measure');return v;}
 if(mode==='auto')while(n>min&&width(s,n)>w)n--;
 if(width(s,n)>w){
  var a=Array.from(s.replace(/…$/,''));while(a.length&&width(a.join('')+'…',n)>w)a.pop();
  s=a.length?a.join('')+'…':width('…',n)<=w?'…':'';
 }
 return {text:s,fontPx:n,width:s?width(s,n):0};
}
// area is a local rectangle already granted by the existing OEM compositor.
// topReserve is optional artwork/cover space, in local pixels; no new display claim.
function layout(area,track,input,measure){
 if(!area||!Number.isInteger(area.w)||!Number.isInteger(area.h)||area.w<32||area.h<24||area.w>1920||area.h>720||typeof measure!=='function')throw Error('invalid-granted-area');
 var p=settings.normalize(input),t=track||{},w=area.w,h=area.h,scale=h/300,pad=Math.max(2,Math.round(h*.06)),avail=Math.max(1,w-pad*2);
 var reserve=Number.isFinite(area.topReserve)?clamp(Math.round(area.topReserve),0,Math.floor(h*.65)):0;
 var y=Math.max(pad,reserve),bottom=h-pad,lines=[],spec=[];
 if(p.showTitle&&plain(t.title))spec.push({kind:'title',text:shorten(plain(t.title),p.maxTitleChars),px:p.titlePx});
 if(p.showArtist&&plain(t.artist||t.author))spec.push({kind:'artist',text:shorten(plain(t.artist||t.author),p.maxArtistChars),px:p.artistPx});
 var duration=Number.isFinite(t.duration)&&t.duration>0?t.duration:0,pos=Number.isFinite(t.position)?Math.max(0,t.position):0;
 if(duration)pos=Math.min(pos,duration);
 if(p.showTime)spec.push({kind:'time',text:stamp(pos)+(duration?' / '+stamp(duration):''),px:p.timePx});
 var bar=null,gap=Math.max(1,Math.round(h*.025)),barH=p.showProgress?Math.max(1,Math.round(p.barHeightPx*scale)):0;
 if(p.showProgress&&duration&&bottom-y>=barH){var bw=Math.max(1,Math.min(avail,Math.round(avail*p.barWidthPercent/100)));
  bar={x:Math.floor((w-bw)/2),y:bottom-barH,w:bw,h:barH,ratio:clamp(pos/duration,0,1),bufferRatio:Number.isFinite(t.bufferRatio)?clamp(t.bufferRatio,clamp(pos/duration,0,1),1):null};bottom=bar.y-gap;}
 var room=bottom-y-gap*Math.max(0,spec.length-1);
 // Use proportional row heights, then center the actual fitted block.
 var desired=spec.map(function(s){return Math.max(1,Math.round(s.px*scale));});
 var total=desired.reduce(function(a,b){return a+b;},0),factor=total?Math.min(1,Math.max(0,room)/(total*1.25)):0;
 var fitted=[];
 spec.forEach(function(s,i){var n=Math.floor(desired[i]*factor);if(n<1)return;
  var min=Math.max(1,Math.floor(n*p.minTextPercent/100));var f=fit(s.text,avail,n,min,p.textMode,measure);
  if(f.text)fitted.push({kind:s.kind,text:f.text,fontPx:f.fontPx,width:f.width,h:Math.max(1,Math.ceil(f.fontPx*1.25))});
 });
 var used=fitted.reduce(function(a,b){return a+b.h;},0)+gap*Math.max(0,fitted.length-1);
 y+=Math.max(0,Math.floor((bottom-y-used)/2));
 fitted.forEach(function(f){if(y+f.h>bottom)return;lines.push({kind:f.kind,text:f.text,fontPx:f.fontPx,x:Math.max(pad,Math.floor((w-f.width)/2)),y:y,w:f.width,h:f.h});y+=f.h+gap;});
 return {width:w,height:h,lines:lines,bar:bar};
}
// Canvas-like renderer: drawText(text,x,y,fontPx,kind), drawProgress(rect).
// The caller owns clipping and OEM priority; this module never requests a layer.
function render(area,track,prefs,port){
 if(!port||typeof port.measureText!=='function'||typeof port.drawText!=='function'||typeof port.drawProgress!=='function')throw Error('invalid-render-port');
 var model=layout(area,track,prefs,function(s,n){return port.measureText(s,n);});
 model.lines.forEach(function(l){port.drawText(l.text,l.x,l.y,l.fontPx,l.kind);});
 if(model.bar)port.drawProgress(model.bar);
 return model;
}
module.exports={layout:layout,render:render};
