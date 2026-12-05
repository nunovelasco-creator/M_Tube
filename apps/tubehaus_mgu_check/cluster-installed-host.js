'use strict';
// An installed client provides transport; it never provides the platform grant.
const binding=require('./cluster-media-host');
const MODULE='/var/opt/cluster-render/current/cluster_render_client.js';
function create(ports,Canvas,load){
 if(!ports||ports.verified!==true||typeof ports.grant!=='function')return null;
 let client,host,closed=false;
 function finish(){
  if(closed)return;
  closed=true;
  try{if(host)host.close();}catch(e){}
  try{if(client&&typeof client.close==='function')client.close();}catch(e){}
 }
 try{
  const {ClusterRender}=(load||require)(MODULE);
  client=new ClusterRender('tubehaus_mgu_check');
  if(typeof client.connect!=='function'||typeof client.close!=='function'){finish();return null;}
  host=binding.create({...ports,client:client},Canvas);
  if(!host){finish();return null;}
  client.connect();
 }catch(e){finish();return null;}
 return {start:host.start,close:finish,controller:{...host.controller,close:finish}};
}
module.exports={create};
