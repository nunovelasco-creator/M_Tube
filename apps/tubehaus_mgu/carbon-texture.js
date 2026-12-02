'use strict';
// A 2x2 twill weave with individual filaments, curved tow highlights and a satin clearcoat.
// Cached as one RGBA texture for the native renderer; no per-frame pixel generation.
function generate(w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1600*600)throw Error('Invalid carbon texture size');
 const rgba=Buffer.alloc(w*h*4),pitch=12;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/pitch,v=y/pitch,ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
  const warp=((ix+iy)%4+4)%4<2;
  const cross=warp?fx:fy,along=warp?fy:fx;
  const crown=Math.pow(Math.max(0,Math.sin(Math.PI*cross)),0.65);
  const filament=0.5+0.5*Math.cos(cross*2*Math.PI*7);
  const edge=Math.min(1,cross*13,(1-cross)*13);
  const bend=0.78+0.22*Math.sin(Math.PI*along);
  const highlight=Math.exp(-Math.pow((cross-0.31)/0.19,2));
  const seam=Math.min(1,along*18,(1-along)*18);
  const lit=0.72+0.28*Math.exp(-Math.pow((x/w-0.32-y/h*0.36)/0.36,2));
  const grain=((x*17+y*31+x*y*3)%11-5)*0.22;
  const base=(9+edge*(5+14*crown*bend+6*highlight+filament*3)*(.89+.11*seam)) * lit +grain;
  const p=(y*w+x)*4;rgba[p]=Math.round(base);rgba[p+1]=Math.round(base+1.5);rgba[p+2]=Math.round(base+3);rgba[p+3]=255;
 }
 return rgba;
}
function create(record,drop){
 let id=null;
 function draw(cv,w,h){
  if(!record||!record.imageById||typeof record.setImage!=='function'||typeof cv.nativeImage!=='function')return false;
  if(id===null){
   id=0x43415242;while(record.imageById.has(id))id=(id+1)>>>0;
   // Full logical resolution retains the fine diagonal fibre detail.
   try{record.setImage(id,1600,600,generate(1600,600));}catch(e){id=null;return false;}
  }
  cv.nativeImage(id,0,0,w,h);return true;
 }
 function close(){if(id!==null){record.imageById.delete(id);if(drop)try{drop(id);}catch(e){}id=null;}}
 return {draw:draw,close:close};
}
module.exports={generate:generate,create:create};
