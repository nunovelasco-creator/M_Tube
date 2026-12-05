'use strict';
// An installed client provides transport; it never provides the platform grant.
const binding=require('./cluster-media-host');
const MODULE='/var/opt/cluster-render/current/cluster_render_client.js';
function create(ports,Canvas,load){
 const service=!!(ports&&ports.serviceProtocol===1&&typeof ports.request==='function');
 if(!ports||!service&&(ports.verified!==true||typeof ports.grant!=='function'))return null;
 let client,host,closed=false,topology,app,poll=null;
 function wantsBoth(){
  try {return app&&app.data().prefs.clusterMediaDestination==='both';}catch(e){return false;}
 }
 function refresh(){if(app&&!closed&&wantsBoth())try{app.refreshCluster();}catch(e){}}
 function start(next){
  if(!host.start(next))return false;
  app=next;
  if(topology){
   if(wantsBoth())topology.request();
   poll=setInterval(()=>{if(wantsBoth())topology.request();},4000);
   if(poll&&typeof poll.unref==='function')poll.unref();
  }
  return true;
 }
 function finish(){
  if(closed)return;
  closed=true;
  if(poll!==null){clearInterval(poll);poll=null;}
  if(topology)topology.close();
  app=null;
  try{if(host)host.close();}catch(e){}
  try{if(client&&typeof client.close==='function')client.close();}catch(e){}
 }
 try{
  const {ClusterRender}=(load||require)(MODULE);
  client=new ClusterRender('tubehaus_mgu_check');
  if(typeof client.connect!=='function'||typeof client.close!=='function'){finish();return null;}
  if(typeof client.status==='function'&&typeof client.on==='function'&&typeof client.removeListener==='function'){
   topology=require('./cluster-scene-guard').create(client,refresh);
  }
  if(service&&(!topology||typeof client.status!=='function')){finish();return null;}
  function permitted(target,rect,scene){
   // The panel gives way in both mode if the renderer falls back to the HUD scene.
   if(topology&&target==='panel'&&wantsBoth()&&!topology.bothPossible())return false;
   return service?ports.request(target,rect,scene)===true:ports.grant(target,rect)===true;
  }
  host=binding.create(Object.assign({},ports,{client:client},service?{request:permitted}:{grant:permitted}),Canvas);
  if(!host){finish();return null;}
  client.connect();
 }catch(e){finish();return null;}
 return {start:start,close:finish,controller:{...host.controller,close:finish}};
}
module.exports={create};
