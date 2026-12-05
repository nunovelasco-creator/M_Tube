'use strict';
// A source-injected platform contract, not discovered from files, environment,
// or renderer events. Passing a socket/client alone is deliberately insufficient.
const output=require('./cluster-media-output'),controller=require('./cluster-media-controller');
function create(ports,Canvas,clock){
 if(!ports||ports.verified!==true||typeof ports.grant!=='function'||typeof Canvas!=='function')return null;
 const client=ports.client;
 if(!client||!['image','pixels','set','drop','on','removeListener'].every(k=>typeof client[k]==='function'))return null;
 const transport=output.create(client,(target,rect)=>ports.grant(target,rect)===true);
 const cards=controller.create({Canvas:Canvas,output:transport}),timers=clock||{set:setInterval,clear:clearInterval};
 let handle=null,closed=false;
 function start(app){
  if(closed||handle!==null||!app||typeof app.refreshCluster!=='function')return false;
  handle=timers.set(()=>{if(!closed)app.refreshCluster();},1000);
  if(handle&&typeof handle.unref==='function')handle.unref();
  return true;
 }
 function close(){
  if(closed)return;
  closed=true;
  if(handle!==null){timers.clear(handle);handle=null;}
  cards.close();transport.close();
 }
 return {controller:{update:cards.update,wantsArtwork:cards.wantsArtwork,clear:cards.clear,close:close},start:start,close:close};
}
module.exports={create:create};
