'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
if(!process.argv[2]){console.log('SKIP cluster wire: pass path of the upstream cluster-render JS client');process.exit(0);}
const {setTimeout:pause}=require('node:timers/promises');
const app=path.resolve('apps/tubehaus_mgu_check');
const {Canvas}=require(path.resolve('kit/runtime/canvas'));
const {ClusterRender}=require(path.resolve(process.argv[2])),frame=require(path.join(app,'cluster-media-card'));
const make=require(path.join(app,'cluster-media-output')).create;
const messages=[];
const simulatedSocket={write(v){
 let b=v;
 while(b.length>=5){
  const n=b.readUInt32LE(),type=b[4],body=b.subarray(5,n+4);b=b.subarray(n+4);
  messages.push(type===74?JSON.parse(body):{op:'frame',type,ref:body.readUInt32LE(0),bytes:body.length});
 }
 return true;
},destroy(){}};
function send(client,ev){
 const raw=Buffer.from(JSON.stringify(ev));const head=Buffer.alloc(5);head.writeUInt32LE(raw.length+1);head[4]=74;
 client._data(Buffer.concat([head,raw]));
}
async function waitFor(f){for(let i=0;i<60;i++){let x=f();if(x)return x;await pause(10);}throw Error(JSON.stringify(messages));}
(async()=>{
 const client=new ClusterRender('tubehaus_test');
 client.sock=simulatedSocket;client.connected=true;
 let free=false;
 const output=make(client,()=>free);
 try{
  send(client,{ev:'hello',backend:'id7',targets:'panel:1920x720,hud:800x480'});
  const r={x:380,y:155,w:216,h:72};
  assert.equal(output.create('hud',r),0);
  free=true;const hud=output.create('hud',r);
  assert(hud);assert(output.draw(hud,frame.alignment(Canvas,r.w,r.h).d));
  await waitFor(()=>messages.find(x=>x.op==='frame'));
  await waitFor(()=>messages.find(x=>x.op==='set'&&x.ref===hud));
  const pixel=messages.findIndex(x=>x.op==='frame'&&x.ref===hud);
  assert(pixel>0&&pixel<messages.findIndex(x=>x.op==='set'&&x.ref===hud));
  assert.equal(messages[pixel].bytes,r.w*r.h*4+14);
  const panel=output.create('panel',r);
  assert(output.draw(panel,frame.render(Canvas,r.w,r.h,{progress:true,title:'Track',position:1,duration:20,ratio:.05},null).d));
  const l=messages.find(x=>x.op==='layer'&&x.ref===hud);
  assert.equal(l.class,'overlay');assert.equal(l.target,'hud');assert.equal(l.visible,0);
  assert.equal(l.contend,0);assert.equal(l.yield,1);
  send(client,{ev:'target',target:'hud',state:'parked',holder:'stock',reason:'simulated BMW priority'});
  await waitFor(()=>messages.find(x=>x.op==='drop'&&x.ref===hud));
  assert.equal(output.create('hud',r),0);
  assert(output.exists(panel));assert(!messages.some(x=>x.op==='drop'&&x.ref===panel));
  // The documented ID7 lock arrives as waiting/none, independently per target.
  // This is not the same event as an overlay parked behind visible stock content.
  await waitFor(()=>messages.find(x=>x.op==='set'&&x.ref===panel&&x.visible===1));
  send(client,{ev:'target',target:'panel',state:'waiting',holder:'none',reason:'slot locked'});
  await waitFor(()=>messages.find(x=>x.op==='drop'&&x.ref===panel));
  assert.equal(output.create('panel',r),0);
  assert(!output.exists(panel));
  free=false;
  send(client,{ev:'target',target:'panel',state:'idle',holder:'none',reason:''});
  assert.equal(output.create('panel',r),0,'renderer unlock must not create platform permission');
  free=true;
  const panelAfter=output.create('panel',r);
  assert(panelAfter&&panelAfter!==panel);
  assert(output.draw(panelAfter,frame.alignment(Canvas,r.w,r.h).d));
  await waitFor(()=>messages.find(x=>x.op==='set'&&x.ref===panelAfter&&x.visible===1));
  assert.equal(output.create('hud',r),0,'an unlock on the panel cannot unlock the HUD');
  console.log('Upstream client with simulated ID7 service: native priority, per-target lock and guarded re-entry passed.');
 }finally{output.close();client.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
