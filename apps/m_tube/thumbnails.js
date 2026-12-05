'use strict';
const source=require('./thumbnail-source'),crypto=require('crypto');
function create(o){
 const rec=o.record,cache=new Map(),failed=new Map(),limit=12;
 let working=null,closed=false;
 function evict(id){
  const v=cache.get(id);if(!v)return;cache.delete(id);
  rec.imageById.delete(v.imageId);try{if(o.drop)o.drop(v.imageId);}catch(e){}
 }
 function usable(){try{return !!(!closed&&o.visible()&&rec&&typeof rec.setImage==='function'&&rec.imageById);}catch(e){return false;}}
 function load(ids){
  if(working||!usable())return;
  const keep=new Set(ids.filter(source.validId));
  const id=Array.from(keep).find(x=>!cache.has(x)&&(!failed.has(x)||Date.now()-failed.get(x)>60000));
  if(!id)return;
  working=id;
  (o.fetch||source.thumbnail)(id,usable).then(v=>{
   if(closed||!usable())return;
   while(cache.size>=limit){const old=Array.from(cache.keys()).find(x=>!keep.has(x))||cache.keys().next().value;evict(old);}
   let imageId;do{imageId=crypto.randomBytes(4).readUInt32LE(0);}while(!imageId||rec.imageById.has(imageId));
   rec.setImage(imageId,v.w,v.h,v.data);cache.set(id,{imageId:imageId,w:v.w,h:v.h});failed.delete(id);o.redraw();
  },()=>{failed.set(id,Date.now());while(failed.size>64)failed.delete(failed.keys().next().value);}).then(()=>{working=null;if(!closed)o.redraw();},()=>{working=null;});
 }
 function draw(cv,id,x,y,w,h){
  const v=cache.get(id);if(!v||(typeof cv.image!=='function'&&typeof cv.nativeImage!=='function')||!usable())return false;
  const scale=Math.min(w/v.w,h/v.h),dw=Math.round(v.w*scale),dh=Math.round(v.h*scale);
  (cv.image||cv.nativeImage).call(cv,v.imageId,Math.round(x+(w-dw)/2),Math.round(y+(h-dh)/2),dw,dh);
  return true;
 }
 function close(){closed=true;Array.from(cache.keys()).forEach(evict);failed.clear();}
 return {load:load,draw:draw,close:close};
}
module.exports={create:create};
