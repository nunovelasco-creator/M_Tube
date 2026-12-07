'use strict';
const assert=require('node:assert/strict'),E=require('events'),model=require('../apps/m_tube/cluster-media'),transport=require('../apps/m_tube/cluster-media-output');
const c=new E();let last=null;Object.assign(c,{ready:true,backend:'id7',targets:'hud:800x480',image:()=>1,pixels:(i,r,b)=>(last=Buffer.from(b),true),set:()=>true,drop(){}});
const o=transport.create(c,()=>true),r={x:90,y:300,w:100,h:90},data=new Uint8Array(r.w*r.h*4).fill(255);
try{const id=o.create('hud',r);assert(id);assert(o.draw(id,data));const z=model.speedZone;
 for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){const inZone=x+r.x>=z.x&&x+r.x<z.x+z.w&&y+r.y>=z.y&&y+r.y<z.y+z.h;assert.equal(last[(y*r.w+x)*4+3],inZone?0:255);}
 assert(data.every(v=>v===255),'source pixels remain unchanged');
 assert(!model.hudRectAllowed({x:790,y:470,w:20,h:20}));
 console.log('Free HUD layer placement with instrument-reference transparency at upload boundary.');
}finally{o.close();}
