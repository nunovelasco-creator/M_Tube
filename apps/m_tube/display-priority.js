'use strict';
// UI transport lifecycle only: no vehicle signals and no permission inference.
// The caller's existing presentation contract still decides if a picture can open.
function create(o){
 let renderer=null,previous=false,closed=false;
 function visible(){
  try{return !!(renderer&&renderer.ready===true&&renderer.native===true&&renderer.front===true&&renderer.onScreen===true&&o.focused()===true);}
  catch(e){return false;}
 }
 function change(){
  if(closed)return;
  const next=visible(),was=previous;previous=next;
  if(was&&!next)o.lost();else if(!was&&next)o.restored();
 }
 function detach(){
  if(renderer&&typeof renderer.removeListener==='function'){
   renderer.removeListener('state',change);renderer.removeListener('close',change);
  }
  renderer=null;
 }
 function sync(){
  if(closed)return;
  const next=o.getRenderer();
  if(next!==renderer){
   if(previous){previous=false;o.lost();}
   detach();renderer=next;
   if(renderer&&typeof renderer.on==='function'){renderer.on('state',change);renderer.on('close',change);}
  }
  change();
 }
 function close(){if(closed)return;closed=true;detach();previous=false;}
 return {sync:sync,close:close};
}
module.exports={create:create};
