'use strict';
// Transparent static artwork/metadata card for either target, never a video layer.
// Implementation is independent of the external clients and vehicle displays.
function stamp(t){
 const s=Math.max(0,Math.floor(t)||0);
 return Math.floor(s/60)+':'+('0'+s%60).slice(-2);
}
function artwork(img){
 return img&&Number.isInteger(img.w)&&Number.isInteger(img.h)&&img.w>0&&img.h>0&&img.w<=1024&&img.h<=1024&&img.data instanceof Uint8Array&&img.data.length===img.w*img.h*4;
}
// Center-crop original artwork without stretching wide video thumbnails.
function sample(img,w,h){
 const scale=Math.max(w/img.w,h/img.h),sx=(img.w-w/scale)/2,sy=(img.h-h/scale)/2;
 const xs=new Int32Array(w),ys=new Int32Array(h);
 for(let x=0;x<w;x++)xs[x]=Math.min(img.w-1,Math.floor(sx+(x+.5)/scale))*4;
 for(let y=0;y<h;y++)ys[y]=Math.min(img.h-1,Math.floor(sy+(y+.5)/scale))*img.w*4;
 return (x,y)=>ys[y]+xs[x];
}
function render(Canvas,w,h,track,img){
 const cv=new Canvas(w,h);
 if(!track)return cv;
 const pad=Math.max(5,Math.round(h*.09)),valid=artwork(img);
 if(track.shadow&&valid){
  const r=track.shadeGeometry||require('./kombi-shade').geometry(w,h,track.hud?{transparency:track.hudShadeTransparency}:track.shadeSettings);
  const shaded=cv.d,source=sample(img,r.w,r.h);
  const left=Math.max(0,-r.x),top=Math.max(0,-r.y),right=Math.min(r.w,w-r.x),bottom=Math.min(r.h,h-r.y);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   const k=((y+r.y)*w+x+r.x)*4,src=source(x,y);
   const a=Math.sin(Math.PI*x/r.w)*Math.sin(Math.PI*y/r.h);
   const alpha=Math.round(img.data[src+3]*a*r.opacity);
   if(alpha){shaded[k]=img.data[src]>>1;shaded[k+1]=img.data[src+1]>>1;shaded[k+2]=img.data[src+2]>>1;shaded[k+3]=alpha;}
  }
 }
 if(!track.hud){
  const titleOn=track.showTitle===undefined?track.progress:track.showTitle,artistOn=track.showArtist===undefined?track.progress:track.showArtist;
  const textWidth=Math.max(1,w-pad*2),size=valid&&track.cover?Math.min(Math.floor(h*((titleOn||artistOn||track.progress) ? .34 : .78)),Math.floor(w*.38)):0;
  if(size>0){
   const cover=new Canvas(size,size),source=sample(img,size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(y*size+x)*4,src=source(x,y);for(let c=0;c<4;c++)cover.d[k+c]=img.data[src+c];
   }
   cv.blit(cover,Math.round((w-size)/2),Math.round(size<h*.5?h*.09:(h-size)/2));
  }
  const palette=require('./media-palette'),white=palette.rgba(palette.hex(track.textColor,'white')),dim=white.slice(0,3).concat(220);
  const measure=(s,n)=>typeof cv.textWidth==='function'?cv.textWidth(s,n,{literal:true}):s.length*n*.6;
  function centered(value,n,y,color){
   let s=String(value||''),min=Math.max(8,Math.floor(n*.64));
   while(n>min&&measure(s,n)>textWidth)n--;
   if(measure(s,n)>textWidth){const a=Array.from(s);while(a.length&&measure(a.join('')+'...',n)>textWidth)a.pop();s=a.length?a.join('')+'...':'';}
   if(s)cv.text(s,Math.max(pad,Math.round((w-measure(s,n))/2)),Math.round(y),n,color,{literal:true});
  }
  if(titleOn)centered(track.title,Math.max(9,Math.floor(h*.12)),h*(size ? .57 : .29),white);
  if(artistOn)centered(track.artist,Math.max(8,Math.floor(h*.09)),h*(size ? .70 : .47),dim);
  if(track.progress){
   centered(stamp(track.position)+(track.duration>0?' / '+stamp(track.duration):''),Math.max(8,Math.floor(h*.075)),h*.82,white);
   if(Number.isFinite(track.ratio)){const bw=Math.max(1,Math.floor(w*.76));require('./m-progress').dual(cv,Math.round((w-bw)/2),Math.round(h*.89),bw,Math.max(3,Math.round(h*.035)),track.ratio,track.cache,true,track.progressColor,track.bufferColor);}
  }
  return cv;
 }
 const size=valid&&track.cover?Math.max(0,Math.min(h-pad*2,Math.floor(w*(track.hud ? .24 : .33)))):0;
 if(size){
  const cover=new Canvas(size,size),source=sample(img,size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const k=(y*size+x)*4,src=source(x,y);
   for(let c=0;c<4;c++)cover.d[k+c]=img.data[src+c];
  }
  cv.blit(cover,pad,Math.round((h-size)/2));
 }
 const titleOn=track.showTitle===undefined?track.progress:track.showTitle,artistOn=track.showArtist===undefined?track.progress:track.showArtist;
 if(track.progress||titleOn||artistOn){
  const x=pad+(size?size+pad:0),right=w-pad,barW=Math.max(1,right-x),font=Math.max(10,Math.floor(h*(track.hud?(track.textSize==='extra' ? .36:track.textSize==='large' ? .30:.23):.16)));
  const palette=require('./media-palette'),white=palette.rgba(palette.hex(track.textColor,'white')),dim=white.slice(0,3).concat(220),line=Math.max(3,Math.round(h*.042));
  const measure=(s,n)=>typeof cv.textWidth==='function'?cv.textWidth(s,n,{literal:true}):s.length*n*.6;
  function fit(value,preferred,min){const s=String(value||'');let n=preferred;while(n>min&&measure(s,n)>barW)n--;if(measure(s,n)<=barW)return {s,n};const chars=Array.from(s);while(chars.length&&measure(chars.join('')+'...',n)>barW)chars.pop();return {s:chars.join('')+(chars.length?'...':''),n};}
  const title=fit(track.title,font,track.hud?Math.max(9,Math.floor(font*.72)):Math.max(10,Math.floor(font*.64)));
  if(titleOn)cv.text(title.s,x,Math.round(h*(track.progress||artistOn ? .34 : .60)),title.n,white,{literal:true});
  if(artistOn&&track.artist&&(track.showArtist!==undefined||!track.hud||h>=80&&track.textSize!=='extra')){const artist=fit(track.artist,Math.max(9,Math.floor(font*(track.hud ? .65 : .73))),Math.max(9,Math.floor(font*.5)));cv.text(artist.s,x,Math.round(h*(titleOn?(track.hud ? .55 : .52):track.progress ? .34 : .60)),artist.n,dim,{literal:true});}
  if(track.progress){const ts=stamp(track.position)+(track.duration>0?' / '+stamp(track.duration):'');
  if(track.hud){const time=fit(ts,Math.max(9,Math.floor(font*.72)),9);cv.text(time.s,x,Math.round(h*.73),time.n,white);}else cv.text(ts,x,Math.round(h*.72),Math.max(9,Math.floor(font*.62)),dim);
  if(Number.isFinite(track.ratio)){
   const y=Math.round(h*.81);
   require('./m-progress').dual(cv,x,y,barW,line,track.ratio,track.cache,true,track.progressColor,track.bufferColor);
  }}
 }
 return cv;
}
function alignment(Canvas,w,h){
 const cv=new Canvas(w,h),p=Math.max(2,Math.round(h*.025)),arm=Math.min(Math.floor(h*.25),Math.floor(w*.15));
 if(arm<=p)return cv;
 const white=[245,247,255,255],blue=[110,198,255,255];
 for(const x of [0,w-arm])for(const y of [0,h-arm]){
  cv.fillRect(x,y===0?0:h-p,arm,p,white);
  cv.fillRect(x===0?0:w-p,y,p,arm,white);
 }
 const x=Math.floor(w/2),y=Math.floor(h/2);
 cv.fillRect(x-arm,y,arm*2,p,blue);
 cv.fillRect(x,y-arm,p,arm*2,blue);
 return cv;
}
module.exports={render:render,alignment:alignment,hasArtwork:artwork};
