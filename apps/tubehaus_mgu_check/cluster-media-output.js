'use strict';
// Adapter for the installed cluster-render client, not a bypass.
// A per-target grant from the host is mandatory before creating a layer.
function create(client,grant){
 const refs=new Map();
 let closed=false;
 function scene(target){
  if(closed||!client.ready||client.backend!=='id7'||!['panel','hud'].includes(target))return null;
  const found=String(client.targets||'').split(',').map(x=>/^\s*(panel|hud):(\d{2,4})x(\d{2,4})\s*$/.exec(x)).find(x=>x&&x[1]===target);
  if(!found)return null;const w=Number(found[2]),h=Number(found[3]);
  return w>=80&&h>=40&&w<=1920&&h<=720?{w:w,h:h}:null;
 }
 function canShow(target,rect){
  const s=scene(target);
  if(!s||!rect||![rect.x,rect.y,rect.w,rect.h].every(Number.isInteger)||
     rect.x<0||rect.y<0||rect.w<1||rect.h<1||rect.x+rect.w>s.w||rect.y+rect.h>s.h)return false;
  try{return typeof grant==='function'&&grant(target,rect)===true;}catch(e){return false;}
 }
 function drop(id){if(!refs.delete(id))return;client.drop(id);}
 function disconnect(){for(const id of refs.keys())try{drop(id);}catch(e){}}
 if(typeof client.on==='function')client.on('disconnected',disconnect);
 function add(target,rect){
  if(!canShow(target,rect))return 0;
  const r={...rect};
  const id=client.image({target:target,klass:'overlay',x:r.x,y:r.y,w:r.w,h:r.h,iw:r.w,ih:r.h,
   visible:0,yield:1,exclusive:0,contend:0,prewarm:0,preload:0});
  if(!id)return 0;refs.set(id,{target:target,rect:r});return id;
 }
 function draw(id,bytes){
  const l=refs.get(id);
  if(!l)return false;
  // A denial retires our layer, including one painted in a previous frame.
  // Never leave it on-screen until a separate controller polling cycle.
  function retire(){try{drop(id);}catch(e){}return false;}
  if(!canShow(l.target,l.rect)||!(bytes instanceof Uint8Array)||bytes.length!==l.rect.w*l.rect.h*4)return retire();
  try{
   if(client.pixels(id,null,Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength))!==true)return retire();
   if(!canShow(l.target,l.rect))return retire();
   if(client.set(id,{visible:1})===false)return retire();
   return true;
  }catch(e){return retire();}
 }
 function close(){closed=true;disconnect();if(typeof client.removeListener==='function')client.removeListener('disconnected',disconnect);}
 return {scene:scene,canShow:canShow,create:add,draw:draw,drop:drop,exists:id=>refs.has(id),close:close};
}
module.exports={create:create};
