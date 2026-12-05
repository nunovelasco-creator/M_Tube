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
function render(Canvas,w,h,track,img){
 const cv=new Canvas(w,h);
 if(!track)return cv;
 const pad=Math.max(5,Math.round(h*.09)),valid=artwork(img);
 if(track.shadow&&valid){
  const shaded=cv.d;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=(y*w+x)*4,src=(Math.floor(y*img.h/h)*img.w+Math.floor(x*img.w/w))*4;
   const a=Math.sin(Math.PI*x/w)*Math.sin(Math.PI*y/h);
   const alpha=Math.round(img.data[src+3]*a*.48);
   if(alpha){shaded[k]=img.data[src]>>1;shaded[k+1]=img.data[src+1]>>1;shaded[k+2]=img.data[src+2]>>1;shaded[k+3]=alpha;}
  }
 }
 const size=valid&&track.cover?Math.min(h-pad*2,Math.floor(w*.33)):0;
 if(size)cv.drawImage(img.data,img.w,img.h,pad,Math.round((h-size)/2),size,size);
 if(track.progress){
  const x=pad+(size?size+pad:0),right=w-pad,barW=Math.max(1,right-x),font=Math.max(10,Math.floor(h*.16));
  const white=[250,250,250,255],dim=[215,220,232,220],line=Math.max(2,Math.round(h*.024));
  const limit=Math.max(6,Math.floor(barW/(font*.55)));
  const label=s=>Array.from(s||'').slice(0,limit).join('');
  cv.text(label(track.title),x,Math.round(h*.34),font,white);
  if(track.artist)cv.text(label(track.artist),x,Math.round(h*.52),Math.max(9,Math.floor(font*.73)),dim);
  const ts=stamp(track.position)+(track.duration>0?' / '+stamp(track.duration):'');
  cv.text(ts,x,Math.round(h*.72),Math.max(9,Math.floor(font*.62)),dim);
  if(Number.isFinite(track.ratio)){
   const y=Math.round(h*.81);
   cv.fillRect(x,y,barW,line,[210,222,239,130]);
   cv.fillRect(x,y,Math.round(barW*track.ratio),line,[244,74,63,255]);
  }
 }
 return cv;
}
module.exports={render:render,hasArtwork:artwork};
