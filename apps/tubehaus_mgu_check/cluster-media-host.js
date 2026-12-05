'use strict';
// A source-injected platform contract, not discovered from files, environment,
// or renderer events. Passing a socket/client alone is deliberately insufficient.
const {routeState}=require('./hud-route-state');
const output=require('./cluster-media-output'),controller=require('./cluster-media-controller');
function create(ports,Canvas,clock){
 const service=!!(ports&&ports.serviceProtocol===1&&typeof ports.request==='function');
 if(!ports||!service&&(ports.verified!==true||typeof ports.grant!=='function')||typeof Canvas!=='function')return null;
 const client=ports.client;
 if(!client||!['image','pixels','set','drop','on','removeListener'].every(k=>typeof client[k]==='function'))return null;
 // The verified host must provide current navigation ownership and an immediate
 // change notification. Renderer focus/idle events cannot vouch for route guidance.
 let stopNav=null,navReady=false,appRef=null;
 const ownedNav=!ports.hudNavigation&&ports.navigationSignals&&typeof ports.navigationSignals.watch==='function'?
    require('./hud-route-reader').create(ports.navigationSignals):null;
 const nav=ports.hudNavigation||ownedNav;
 const readNav=nav&&typeof nav.snapshot==='function'?()=>routeState(nav.snapshot()):
    nav&&typeof nav.state==='function'?()=>nav.state():null;
 function hudFree(){
  try{return navReady&&readNav()==='free';}catch(e){return false;}
 }
 const transport=output.create(client,(target,rect)=>(target!=='hud'||hudFree())&&(service?ports.request(target,rect,transport.scene(target))===true:ports.grant(target,rect)===true));
 const cards=controller.create({Canvas:Canvas,output:transport}),timers=clock||{set:setInterval,clear:clearInterval};
 if(readNav&&typeof nav.subscribe==='function'){
  try{
   const unsubscribe=nav.subscribe(()=>{if(!hudFree())cards.hideHud();else if(appRef)try{appRef.refreshCluster();}catch(e){}});
   if(typeof unsubscribe==='function'){stopNav=unsubscribe;navReady=true;}
  }catch(e){navReady=false;}
 }
 let handle=null,closed=false;
 function start(app){
  if(closed||handle!==null||!app||typeof app.refreshCluster!=='function')return false;
  appRef=app;handle=timers.set(()=>{if(!closed)app.refreshCluster();},1000);
  if(handle&&typeof handle.unref==='function')handle.unref();
  return true;
 }
 function close(){
  if(closed)return;
  closed=true;
  navReady=false;appRef=null;
  if(stopNav){try{stopNav();}catch(e){}stopNav=null;}
  if(handle!==null){timers.clear(handle);handle=null;}
  if(ownedNav)ownedNav.close();
  cards.close();transport.close();
 }
 return {controller:{update:cards.update,wantsArtwork:cards.wantsArtwork,clear:cards.clear,close:close},start:start,close:close};
}
module.exports={create:create};
