'use strict';
const assert=require('assert').strict,E=require('events');
const C=require('../apps/tubehaus_mgu_check/cluster-media-host');
const Canvas=require('../kit/runtime/canvas').Canvas;
let nav,listener,tick,seq=0,refs=new Map(),interruption=false;
const c=new E();
Object.assign(c,{ready:true,backend:'id7',targets:'panel:1920x720,hud:800x480',
 image(o){refs.set(++seq,{target:o.target,visible:false});return seq;},
 pixels(id){if(interruption&&refs.get(id).target==='hud'){nav='guiding';listener();}return true;},
 set(id,o){assert(refs.has(id));refs.get(id).visible=!!o.visible;},
 drop(id){refs.delete(id);}
});
const clock={set(fn){tick=fn;return 1;},clear(){}};
const prefs={clusterMediaDestination:'both',kombiProgress:'on',hudProgress:'on'};
const play={state:'playing',item:{id:'abcdefghijk',title:'Current track'},position:1};
const base={verified:true,client:c,grant:()=>true};
function bind(ports){
 const b=C.create(ports,Canvas,clock);
 b.start({refreshCluster(){b.controller.update(prefs,play);}});
 return b;
}
const visible=()=>[...refs.values()].filter(r=>r.visible).map(r=>r.target);
let b=bind(base);tick();assert.deepEqual(visible(),['panel'],'HUD stays off without a navigation provider');b.close();
b=bind({...base,hudNavigation:{state:()=>'free',subscribe(){throw Error('offline');}}});
tick();assert.deepEqual(visible(),['panel'],'an unmonitored space stays off');b.close();
b=bind({...base,hudNavigation:{
 state(){if(nav==='offline')throw Error('offline');return nav;},
 subscribe(cb){listener=cb;return ()=>{listener=null;};}
}});
tick();assert.deepEqual(visible(),['panel'],'unknown status does not mean free');
nav='free';listener();tick();assert.deepEqual(visible(),['panel','hud']);
nav='guiding';listener();assert.deepEqual(visible(),['panel'],'yield before the next timer tick');
c.emit('target','hud','idle','','',false,false);tick();
assert.deepEqual(visible(),['panel'],'renderer idle cannot override routing');
nav='free';listener();tick();assert.deepEqual(visible(),['panel','hud'],'resume after a fresh free status');
nav='offline';listener();assert.deepEqual(visible(),['panel'],'loss of nav status also yields');
nav='free';listener();interruption=true;tick();
assert.deepEqual(visible(),['panel'],'a turn during pixel upload cannot expose the overlay');
b.close();assert.equal(listener,null);assert.deepEqual(visible(),[]);
const snapshot={fresh:true,guidance:'INACTIVE',provider:'NONE',carPlay:false,androidAuto:false};
b=bind({...base,hudNavigation:{
 snapshot:()=>snapshot,subscribe(cb){listener=cb;return ()=>{listener=null;};}
}});
tick();assert.deepEqual(visible(),['panel','hud']);
snapshot.androidAuto=true;listener();assert.deepEqual(visible(),['panel'],'projected route wins with BMW state inactive');
b.close();
console.log('Navigation priority: immediate removal and independent DKOMBI, safe defaults and cleanup.');
