'use strict';
const assert=require('assert'),E=require('events'),path=require('path');
const appPath=path.resolve('dist/m_tube/source/javascript');
const ports=require(path.join(appPath,'cluster-service-ports')),installed=require(path.join(appPath,'cluster-installed-host')),Canvas=require('../kit/runtime/canvas').Canvas;
let client,id=0,painted=new Map(),layers=new Map(),drops=[];
class Client extends E{
 constructor(){super();client=this;}
 connect(){this.ready=true;this.backend='id7';this.targets='panel:1920x720,hud:800x480';}
 status(){this.emit('status','target panel: slot 0x203 scene 0x10004f8 1920x720: idle\ntarget hud: slot 0x323 scene 0x1000400 800x480: idle');}
 close(){this.ready=false;}
 image(o){assert.equal(o.yield,1);assert.equal(o.contend,0);assert.equal(o.exclusive,0);layers.set(++id,o);return id;}
 pixels(i,unused,b){painted.set(i,b);return true;}
 set(i,o){if(o.visible===1)assert(layers.has(i));}
 drop(i){layers.delete(i);painted.delete(i);drops.push(i);}
}
const ctx={signals:{watch:async(iface,instance,handlers)=>{for(const k of Object.keys(handlers))handlers[k](k==='guidanceState'?'INACTIVE':k==='guidingProvider'?'NONE':false);return {available:true,shutdown:async()=>{}};}}};
(async()=>{
 assert.equal(ports.ports({},{}),null);
 const p=ports.ports(ctx,{accessSync(){}});assert.equal(p.serviceProtocol,1);assert.equal(p.verified,undefined);
 assert(p.request('hud',{x:0,y:0,w:100,h:100},{w:800,h:480}));
 assert(p.request('hud',{x:380,y:320,w:180,h:50},{w:800,h:480}));
 assert(p.request('hud',{x:330,y:320,w:180,h:50},{w:800,h:480}));
 assert(p.request('hud',{x:380,y:350,w:180,h:50},{w:800,h:480}));assert(!p.request('hud',{x:790,y:470,w:20,h:20},{w:800,h:480}));
 assert(!p.request('panel',{x:1135,y:190,w:520,h:300},{w:1280,h:480}));
 const host=installed.create(p,Canvas,()=>({ClusterRender:Client}));assert(host);
 const prefs={clusterMediaDestination:'both',hudProgress:'on',kombiProgress:'on'};
 const snap={state:'playing',item:{id:'abcdefghijk',title:'Faixa'},position:1};
 const tick=()=>host.controller.update(prefs,snap);
 host.start({data:()=>({prefs}),refreshCluster:tick});
 for(let i=0;i<20;i++)await Promise.resolve();
 tick();assert.deepStrictEqual(Array.from(layers.values()).map(l=>l.target).sort(),['hud','panel']);assert.equal(painted.size,2);
 const hud=Array.from(layers).find(([id,o])=>o.target==='hud')[0];
 client.emit('target','hud','parked','stock','stock popup',false,false);assert(!layers.has(hud));assert.equal(layers.size,1);
 tick();assert.equal(layers.size,1);
 client.emit('target','hud','idle','none','',false,false);tick();assert.equal(layers.size,2);
 host.close();assert.equal(layers.size,0);
 console.log('Production cluster service request: both real protocol targets requested using documented dimensions, stock yield and cleanup verified against mock service.');
})().catch(e=>{console.error(e);process.exitCode=1;});
