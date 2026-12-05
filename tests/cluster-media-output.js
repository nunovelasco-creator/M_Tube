'use strict';
const assert=require('assert').strict,E=require('events');
const C=require('../apps/tubehaus_mgu_check/cluster-media-output');
const client=new E();let grant=false;let seq=0,events=[],revokedDuringUpload=false,denyVisible=false;
Object.assign(client,{ready:true,backend:'id7',targets:'map:1088x480,panel:1920x720,hud:800x480',
 image(o){events.push(['image',o]);return ++seq;},pixels(i,r,p){assert(Buffer.isBuffer(p));events.push(['pixels',i]);if(revokedDuringUpload)grant=false;return true;},
 set(i,o){events.push(['set',i,o]);if(denyVisible)return false;},drop(i){events.push(['drop',i]);}});
const adapter=C.create(client,()=>grant),r={x:25,y:10,w:32,h:24},data=new Uint8Array(32*24*4);
assert.equal(adapter.create('hud',r),0);
grant=true;
assert.equal(adapter.create('map',r),0);
let id=adapter.create('hud',r);assert(adapter.draw(id,data));
assert.deepEqual(events.map(x=>x[0]),['image','pixels','set']);
assert.deepEqual([events[0][1].yield,events[0][1].exclusive,events[0][1].contend,events[0][1].visible],[1,0,0,0]);
client.emit('disconnected');assert(!adapter.exists(id));assert.equal(adapter.draw(id,data),false);
id=adapter.create('panel',r);grant=false;
events=[];assert.equal(adapter.draw(id,data),false);assert(!adapter.exists(id));
assert.deepEqual(events,[['drop',id]],'revoke previously visible layer before uploading');
grant=true;id=adapter.create('panel',r);assert(adapter.draw(id,data));events=[];
revokedDuringUpload=true;assert.equal(adapter.draw(id,data),false);assert(!adapter.exists(id));
assert.deepEqual(events,[['pixels',id],['drop',id]],'grant revoked during upload must never show the new frame');
grant=true;revokedDuringUpload=false;id=adapter.create('hud',r);events=[];
denyVisible=true;assert.equal(adapter.draw(id,data),false);assert(!adapter.exists(id));
assert.deepEqual(events,[['pixels',id],['set',id,{visible:1}],['drop',id]]);
grant=true;denyVisible=false;id=adapter.create('hud',r);assert(adapter.draw(id,data));events=[];
client.targets='panel:1920x720';
assert(!adapter.draw(id,data));assert.deepEqual(events,[['drop',id]],'a vanished display invalidates an existing layer');
adapter.close();assert(!adapter.exists(id));
console.log('Native transport contract: explicit grant, honour BMW yields, hidden until a complete frame and clean reconnect.');
