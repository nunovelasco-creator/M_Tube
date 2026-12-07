'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
const ring=require('../dist/m_tube/source/javascript/bube-ring-port');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-crop-')),file=path.join(root,'ring');
const h=Buffer.alloc(64),w=640,hh=360;
[0x4656474d,1,w,hh,1,0,3,1,0].forEach((n,i)=>h.writeUInt32LE(n,i*4));fs.writeFileSync(file,Buffer.concat([h,Buffer.alloc(w*hh*3/2*3)]));
let registered=0;const record={videoById:new Map(),setVideo(id,p,w,h){registered++;this.videoById.set(id,{p,w,h});}};
const port=ring.create({file,record,allowed:()=>true});
const ops=[],cv={video(id,x,y,w,h){ops.push(['video',x,y,w,h]);},clip(...a){ops.push(['clip',...a]);},noclip(){ops.push(['noclip']);}};
try{
 assert(port.draw(cv,{x:0,y:0,w:1920,h:720}));assert.deepEqual(ops,[['video',320,0,1280,720]]);
 ops.length=0;assert(port.draw(cv,{x:0,y:0,w:1920,h:720,zoom:true}));
 assert.deepEqual(ops,[['clip',0,0,1920,720],['video',0,-180,1920,1080],['noclip']]);assert.equal(registered,1);
 ops.length=0;assert(port.draw(cv,{x:0,y:0,w:1920,h:720}));assert.deepEqual(ops,[['video',320,0,1280,720]]);
 console.log('Fullscreen zoom: fit, bounded crop, restored fit and unchanged decoder ring.');
}finally{port.close();fs.rmSync(root,{recursive:true,force:true});}
