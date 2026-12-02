'use strict';
// UI-facing media controller. Authorization is a platform port, never a setting or source-file field.
function createPlayback(o){
 let active=null,serial=0;
 function notify(){if(o.change)o.change(snapshot());}
 function snapshot(){return active?{id:active.item.id,title:active.item.title,kind:active.kind,state:active.state}:null;}
 function allowed(kind){
  try{return o.authorization&&o.authorization.allowed(kind)===true;}catch(e){return false;}
 }
 function stop(reason){const a=active;active=null;serial++;if(a&&a.handle){a.handle.stop(reason||'stopped');notify();return Promise.resolve(a.handle.done).catch(()=>{});}notify();return Promise.resolve();}
 function start(item,kind){
  if(kind!=='video'&&kind!=='audio')throw Error('Invalid media kind');
  if(!item||!allowed(kind))throw Error('Playback not authorized');
  const source=o.sources().find(x=>x.id===item.id);
  if(!source||!source[kind])throw Error('No authorized media source');
  stop('replaced');
  const token=++serial;
  const a={item:item,kind:kind,state:'starting',handle:null};active=a;notify();
  const permitted=()=>active===a&&serial===token&&allowed(a.kind);
  try{
   const h=o.open(kind,source,permitted);
   if(!h||typeof h.stop!=='function'||!h.done||typeof h.done.then!=='function')throw Error('Invalid playback handle');
   a.handle=h;
   if(!permitted()){h.stop('authorization-lost');if(active===a)stop('authorization-lost');return false;}
   // Accepted by adapter is not proof of actual sound or decoded frames.
   a.state='requested';notify();
   h.done.then(r=>{if(active===a){active=null;notify();if(o.ended)o.ended(r);}},()=>{if(active===a){active=null;notify();if(o.ended)o.ended({reason:'error'});}});
   return true;
  }catch(e){if(active===a)stop('error');throw e;}
 }
 function hidden(){if(active&&active.kind==='video'){if(allowed('audio')&&active.handle&&typeof active.handle.hideVideo==='function'&&active.handle.hideVideo()===true){active.kind='audio';notify();return true;}stop('hidden');}return !!(active&&active.kind==='audio');}
 function check(){if(active&&!allowed(active.kind)){if(active.kind==='video'&&hidden())return;stop('authorization-lost');}}
 function ownsAudioFocus(){try{return !!(active&&active.handle&&active.handle.ownsAudioFocus&&active.handle.ownsAudioFocus()===true);}catch(e){return false;}}
 return {start:start,stop:stop,hidden:hidden,check:check,snapshot:snapshot,allowed:allowed,ownsAudioFocus:ownsAudioFocus};
}
module.exports={createPlayback:createPlayback};
