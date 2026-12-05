'use strict';
// Exercise the packaged App Kit with simulated Unix socket presence.
const assert=require('assert'),path=require('path'),fs=require('fs'),net=require('net'),E=require('events');
const originalStat=fs.statSync,originalConnect=net.createConnection;
const originalOverride=process.env.MGU_RENDERD_SOCKET;
delete process.env.MGU_RENDERD_SOCKET;
const native='/run/mgu-render/render.sock',legacy='/run/mgu-renderd/renderd.sock';
const manifest=require('../mgu-repo.json');
let present=new Set([native,legacy]),picked;
try{
 const {RenderClient}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/kit/renderd.js'));
 fs.statSync=function(p,...args){
  if(p===native||p===legacy)return {isSocket:()=>present.has(p)};
  return originalStat.call(this,p,...args);
 };
 net.createConnection=function(p){picked=p;return new E();};
 function choose(opts){new RenderClient('tubehaus_test',{info(){},warn(){}},opts).connect();return picked;}
 assert.strictEqual(choose({native:true}),native,'native VIDEO client must not get stuck on legacy renderer');
 assert.strictEqual(choose({native:false}),legacy,'keep existing behaviour for legacy clients');
 assert.strictEqual(choose({native:true,socket:legacy}),legacy,'respect explicitly selected socket');
 present.delete(native);
 assert.strictEqual(choose({native:true}),legacy,'legacy fallback remains available');
 present.clear();
 assert.strictEqual(choose({native:true}),native,'retry the direct native socket if neither is up yet');
 assert(manifest.apps.exclude.includes('tubehaus_mgu_check'),'candidate stays out of the Store');
 console.log('Packaged native renderer selection prefers the Store renderer; explicit and legacy routes preserved.');
}finally{
 fs.statSync=originalStat;net.createConnection=originalConnect;
 if(originalOverride===undefined)delete process.env.MGU_RENDERD_SOCKET;
 else process.env.MGU_RENDERD_SOCKET=originalOverride;
}
