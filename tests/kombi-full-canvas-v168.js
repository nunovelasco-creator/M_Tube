'use strict';
const assert=require('node:assert/strict'),app='../apps/m_tube/',m=require(app+'settings-model'),e=require(app+'kombi-shade-editor'),s=require(app+'kombi-shade'),ports=require(app+'cluster-service-ports'),controller=require(app+'cluster-media-controller'),Canvas=require('../kit/runtime/canvas').Canvas;
let p=m.values({clusterMediaDestination:'kombi',kombiShade:'on',kombiShadeWidth:'25%',kombiShadeHeight:'100%'});
const legacy=s.migrate({kombiShadeWidth:'100%',kombiShadeHeight:'100%',kombiShadeTransparency:'52%'});assert.equal(legacy.kombiShadeSpace,'full');assert.equal(s.fullGeometry(m.values(legacy)).x,1135);assert.equal(s.fullGeometry(m.values(legacy)).y,190);assert(ports.request('panel',s.fullGeometry(m.values(legacy)),{w:1920,h:720}));
assert.equal(s.fullGeometry(m.values({kombiShadeWidth:'1%',kombiShadeHeight:'1%'})).w,19);
const v=e.viewport({x:0,y:0,w:1920,h:720});
for(const [x,y] of [[0,0],[1440,0],[800,0]]){p={...p,...e.coordinates(p,x,y)};assert.equal(e.rect(p).x,x);assert.equal(e.rect(p).h,720);assert.equal(e.rect(p).y,0);}
p={...p,...e.coordinates(p,1440,0)};const r=e.rect(p),a=e.begin(p,v,r.x+10,10);assert(a);assert.equal(e.rect({...p,...e.drag(p,v,a,510,10)}).x,500);
const moved={...p,...e.coordinates(p,0,0)},events=[],allowed=new Set(['shade']);let id=0;
const c=controller.create({Canvas,output:{scene:t=>t==='panel'?{w:1920,h:720}:null,canShow:(t,r)=>r.h===720?allowed.has('shade'):true,create:(t,r,role)=>{events.push(['create',r,role]);return ++id;},draw:()=>true,drop:n=>events.push(['drop',n])}});
const media={state:'playing',item:{id:'trackid',title:'Track',seconds:120},position:3},art={id:'trackid',version:1,image:{w:1,h:1,data:new Uint8Array([200,100,50,255])}};
c.update(moved,media,art);assert.equal(events[0][2],'shade');assert.deepEqual(events[0][1],{x:0,y:0,w:480,h:720});assert.deepEqual(events[1][1],{x:1135,y:190,w:520,h:300});
allowed.clear();c.update(moved,media,art);assert(events.some(x=>x[0]==='drop'&&x[1]===1));assert(!ports.request('panel',{x:0,y:0,w:480,h:720},{w:1920,h:720}));c.close();
console.log('Full DKOMBI geometry, separate artwork layer and revocation without card movement passed.');
