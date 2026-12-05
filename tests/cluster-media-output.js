'use strict';
const assert=require('assert').strict,E=require('events');
const C=require('../apps/tubehaus_mgu_check/cluster-media-output');
const client=new E();let grant=false;let seq=0,events=[],revokedDuringUpload=false,denyVisible=false,signalDuring=null;
Object.assign(client,{ready:true,backend:'id7',targets:'map:1088x480,panel:1920x720,hud:800x480',
 image(o){events.push(['image',o]);if(signalDuring==='image')this.emit('target',o.target,'waiting','stock','stock priority');if(signalDuring==='reconnect')this.emit('disconnected');return ++seq;},pixels(i,r,p){assert(Buffer.isBuffer(p));events.push(['pixels',i]);if(revokedDuringUpload)grant=false;if(signalDuring==='pixels')this.emit('layer',i,'suspended','stock priority');return true;},
 set(i,o){events.push(['set',i,o]);if(signalDuring==='set')this.emit('refused','set',i,'stock priority');if(denyVisible)return false;},drop(i){events.push(['drop',i]);}});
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
grant=true;denyVisible=false;
for(const step of ['image','reconnect']){
 events=[];signalDuring=step;
 assert.equal(adapter.create('hud',r),0,'never retain a layer allocated during '+step);
 assert.deepEqual(events.map(x=>x[0]),['image','drop']);
 client.emit('target','hud','idle','','',false,false);
}
signalDuring=null;
for(const step of ['pixels','set']){
 id=adapter.create('hud',r);events=[];signalDuring=step;
 assert.equal(adapter.draw(id,data),false,'synchronous '+step+' revocation must fail');
 assert(!adapter.exists(id));
 assert.deepEqual(events.map(x=>x[0]),step==='pixels'?['pixels','drop']:['pixels','set','drop']);
}
signalDuring=null;
grant=true;denyVisible=false;id=adapter.create('hud',r);assert(adapter.draw(id,data));events=[];
client.targets='panel:1920x720';
assert(!adapter.draw(id,data));assert.deepEqual(events,[['drop',id]],'a vanished display invalidates an existing layer');
client.targets='panel:1920x720,hud:800x480';
const resize=adapter.create('panel',r);assert(adapter.draw(resize,data));events=[];
client.targets='panel:1280x480,hud:800x480';
assert(!adapter.exists(resize),'target changes invalidate the old layer even when this rectangle still fits');
assert.deepEqual(events,[['drop',resize]]);
client.targets='panel:1920x720,hud:800x480';
const hud=adapter.create('hud',r),panel=adapter.create('panel',r);assert(adapter.draw(hud,data));assert(adapter.draw(panel,data));events=[];
client.emit('target','hud','parked','stock','parked behind stock',false,false);
assert.deepEqual(events,[['drop',hud]],'a compositor priority event must yield immediately without a draw or application tick');
assert(!adapter.exists(hud));assert(adapter.exists(panel));assert.equal(adapter.create('hud',r),0);
client.emit('target','hud','waiting','','not available yet',false,false);
assert.equal(adapter.create('hud',r),0);
client.emit('target','hud','idle','','',false,false);
grant=false;assert.equal(adapter.create('hud',r),0,'renderer clearance never creates a host grant');
grant=true;const hud2=adapter.create('hud',r);assert(adapter.draw(hud2,data));events=[];
client.emit('target','hud','waiting','','not available yet',false,false);
assert.deepEqual(events,[['drop',hud2]],'unavailable compositor position must yield even without an announced holder');
assert.equal(adapter.create('hud',r),0);
client.emit('target','hud','idle','','',false,false);
const hud3=adapter.create('hud',r);assert(adapter.draw(hud3,data));events=[];
client.emit('layer',hud3,'suspended','exclusive layer');
assert.deepEqual(events,[['drop',hud3]]);assert(!adapter.exists(hud3));
client.emit('refused','set',panel,'mock server rejected visibility');
assert(!adapter.exists(panel));
adapter.close();assert(!adapter.exists(id));
for(const ev of ['disconnected','target','layer','refused'])assert.equal(client.listenerCount(ev),0);
console.log('Native transport contract: explicit grant, honour BMW yields, hidden until a complete frame and clean reconnect.');
