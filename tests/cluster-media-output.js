'use strict';
const assert=require('assert').strict,E=require('events');
const C=require('../apps/tubehaus_mgu_check/cluster-media-output');
const client=new E();let grant=false;let seq=0,events=[];
Object.assign(client,{ready:true,backend:'id7',targets:'map:1088x480,panel:1920x720,hud:800x480',
 image(o){events.push(['image',o]);return ++seq;},pixels(i,r,p){assert(Buffer.isBuffer(p));events.push(['pixels',i]);return true;},
 set(i,o){events.push(['set',i,o]);},drop(i){events.push(['drop',i]);}});
const adapter=C.create(client,()=>grant),r={x:25,y:10,w:32,h:24},data=new Uint8Array(32*24*4);
assert.equal(adapter.create('hud',r),0);
grant=true;
assert.equal(adapter.create('map',r),0);
let id=adapter.create('hud',r);assert(adapter.draw(id,data));
assert.deepEqual(events.map(x=>x[0]),['image','pixels','set']);
assert.deepEqual([events[0][1].yield,events[0][1].exclusive,events[0][1].contend,events[0][1].visible],[1,0,0,0]);
client.emit('disconnected');assert(!adapter.exists(id));assert.equal(adapter.draw(id,data),false);
id=adapter.create('panel',r);grant=false;
assert.equal(adapter.draw(id,data),false);adapter.close();assert(!adapter.exists(id));
console.log('Native transport contract: explicit grant, honour BMW yields, hidden until a complete frame and clean reconnect.');
