'use strict';
const assert=require('node:assert/strict'),E=require('node:events');
const {Canvas}=require('../kit/runtime/canvas');
const {create}=require('../apps/tubehaus_mgu_check/cluster-installed-host');
let connects=0,closes=0,loads=0,allow=false,id=0,dropped=[];
class Client extends E{
 constructor(name){super();assert.equal(name,'tubehaus_mgu_check');}
 connect(){connects++;this.ready=true;this.backend='id7';this.targets='panel:1920x720,hud:800x480';}
 close(){closes++;}
 image(){return ++id;}
 pixels(){return true;}
 set(){}
 drop(i){dropped.push(i);}
}
function load(p){assert.equal(p,'/var/opt/cluster-render/current/cluster_render_client.js');loads++;return {ClusterRender:Client};}
assert.equal(create(null,Canvas,load),null);
assert.equal(create({verified:false,grant:()=>true},Canvas,load),null);
assert.equal(create({verified:true},Canvas,load),null);
assert.equal(loads,0);
const p={verified:true,grant:()=>allow,hudNavigation:{state:()=>'free',subscribe:()=>()=>{}}};
assert.equal(create(p,Canvas,()=>{throw Error('missing');}),null);
const host=create(p,Canvas,load);assert.equal(connects,1);
const prefs={clusterMediaDestination:'both',kombiProgress:'on',hudProgress:'on'};
const play={state:'playing',item:{id:'abcdefghijk',title:'Track'},position:0};
host.controller.update(prefs,play);assert.equal(id,0);
allow=true;host.controller.update(prefs,play);assert.equal(id,2);
host.controller.close();host.close();assert.equal(closes,1);assert.deepEqual(dropped,[1,2]);
console.log('Installed renderer lifecycle: refused without verified grant, both layers cleaned at shutdown.');
