'use strict';
// A single monotonic window per audible playback, independent of display
// priority, seek, menu navigation, thumbnail arrival and the other display.
const times=['5','10','15','20','30','60'];
function monotonic(){const t=process.hrtime();return t[0]*1000+t[1]/1000000;}
function create(expire,clock){
 const c=clock||{now:monotonic,set:setTimeout,clear:clearTimeout};
 let key=null,mode=null,deadline=Infinity,timer=null,generation=0;
 function cancel(){generation++;if(timer!==null)c.clear(timer);timer=null;}
 function clear(){cancel();key=null;mode=null;deadline=Infinity;}
 function arm(){
  cancel();
  if(!Number.isFinite(deadline))return;
  const g=generation;
  function check(){
   if(g!==generation)return;
   timer=null;
   const remain=deadline-c.now();
   if(remain>0){timer=c.set(check,Math.ceil(remain));if(timer&&typeof timer.unref==='function')timer.unref();return;}
   expire();
  }
  timer=c.set(check,Math.max(0,Math.ceil(deadline-c.now())));
  if(timer&&typeof timer.unref==='function')timer.unref();
 }
 function visible(prefs,session){
  if(!prefs||!['hud','both'].includes(prefs.clusterMediaDestination)||!session||session.state!=='playing'||!session.item||session.item.localProbe&&!session.item.clusterProbe||typeof session.item.id!=='string'){clear();return false;}
  // playbackId is stable across video -> background audio and identifies a
  // deliberate replay of the same track. External fixtures may use item id.
  const next=JSON.stringify([session.item.id,session.playbackId===undefined?null:session.playbackId]);
  const choice=times.includes(prefs.hudMediaVisibility)?prefs.hudMediaVisibility:'always';
  // Begin on the first valid clock observation, not on a pending network request.
  if(!Number.isFinite(session.position)||session.position<0){if(key!==next)clear();return false;}
  if(next!==key||choice!==mode){
   key=next;mode=choice;deadline=choice==='always'?Infinity:c.now()+Number(choice)*1000;arm();
  }
  return c.now()<deadline;
 }
 return {visible:visible,clear:clear,close:clear};
}
module.exports={create:create};
