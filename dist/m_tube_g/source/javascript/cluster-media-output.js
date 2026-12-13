'use strict';
// Adapter for the installed cluster-render client, not a bypass.
// A per-target grant from the host is mandatory before creating a layer.
function create(client,grant){
 const refs=new Map(),yielded=new Set();
 let closed=false, connectionGeneration=0;
 function scene(target){
  if(closed||!client.ready||client.backend!=='id7'||!['panel','hud'].includes(target))return null;
  const found=String(client.targets||'').split(',').map(x=>/^\s*(panel|hud):(\d{2,4})x(\d{2,4})\s*$/.exec(x)).find(x=>x&&x[1]===target);
  if(!found)return null;const w=Number(found[2]),h=Number(found[3]);
  return w>=80&&h>=40&&w<=1920&&h<=720?{w:w,h:h}:null;
 }
 function canShow(target,rect){
  const s=scene(target);
  if(yielded.has(target)||!s||!rect||![rect.x,rect.y,rect.w,rect.h].every(Number.isInteger)||
     rect.x<0||rect.y<0||rect.w<1||rect.h<1||rect.x+rect.w>s.w||rect.y+rect.h>s.h)return false;
  try{return typeof grant==='function'&&grant(target,rect)===true;}catch(e){return false;}
 }
 function drop(id){if(!refs.delete(id))return;client.drop(id);}
 function discard(id){try{drop(id);}catch(e){}}
 function disconnect(){connectionGeneration++;yielded.clear();for(const id of refs.keys())discard(id);}
 // These renderer events can only deny an existing host grant, never issue one.
 function onTarget(target,state,holder,reason,guideDisabled,disabled){
  if(target!=='panel'&&target!=='hud')return;
  if(disabled||guideDisabled||['parked','waiting','unavailable'].includes(state)||holder==='stock'||holder==='foreign'){
   yielded.add(target);
   for(const [id,l] of refs)if(l.target===target)discard(id);
  }else if(state==='idle'||state==='shown')yielded.delete(target);
 }
 function onLayer(id,state){if(state==='suspended'||state==='error')discard(id);}
 function onRefused(op,id){if(op==='layer'||op==='set'||op==='frame')discard(id);}
 const events={disconnected:disconnect,target:onTarget,layer:onLayer,refused:onRefused};
 if(typeof client.on==='function')Object.keys(events).forEach(name=>client.on(name,events[name]));
 function add(target,rect,role){
  if(!canShow(target,rect))return 0;
  const r={...rect},originalScene=scene(target);
  if(!originalScene)return 0;
  const generation=connectionGeneration;
  const id=client.image({target:target,klass:role==='shade'?'ambient':'overlay',x:r.x,y:r.y,w:r.w,h:r.h,iw:r.w,ih:r.h,
   visible:0,yield:1,exclusive:0,contend:0,prewarm:0,preload:0});
  if(!id)return 0;
  const layer={target:target,rect:r,scene:originalScene};
  refs.set(id,layer);
  if(generation!==connectionGeneration||!validScene(layer)||!canShow(target,r)||refs.get(id)!==layer){
   discard(id);return 0;
  }
  return id;
 }
 function validScene(l){
  const cur=scene(l.target);
  return !!cur&&cur.w===l.scene.w&&cur.h===l.scene.h;
 }
 function exists(id){
  const l=refs.get(id);
  if(!l)return false;
  if(!validScene(l)){discard(id);return false;}
  return true;
 }
 function draw(id,bytes){
  const l=refs.get(id);
  if(!l)return false;
  // A denial retires our layer, including one painted in a previous frame.
  // Never leave it on-screen until a separate controller polling cycle.
  function retire(){try{drop(id);}catch(e){}return false;}
  function stillGranted(){return refs.get(id)===l&&validScene(l)&&canShow(l.target,l.rect)&&refs.get(id)===l;}
  if(!stillGranted()||!(bytes instanceof Uint8Array)||bytes.length!==l.rect.w*l.rect.h*4)return retire();
  try{
   const pixels=l.target==='hud'&&l.scene.w===800&&l.scene.h===480?require('./cluster-media').protectHudPixels(l.rect,bytes):bytes;
   if(client.pixels(id,null,Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength))!==true)return retire();
   if(!stillGranted())return retire();
   if(client.set(id,{visible:1})===false||!stillGranted())return retire();
   return true;
  }catch(e){return retire();}
 }
 function close(){closed=true;disconnect();if(typeof client.removeListener==='function')Object.keys(events).forEach(name=>client.removeListener(name,events[name]));}
 return {scene:scene,canShow:canShow,create:add,draw:draw,drop:drop,exists:exists,close:close};
}
module.exports={create:create};
