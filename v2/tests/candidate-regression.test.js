'use strict';
const assert=require('assert'),path=require('path');
const app=path.resolve(process.argv[2]),ref=path.resolve(process.argv[3]),req=n=>require(path.join(app,n));
const settings=req('settings-model'),model=req('cluster-media'),ctrl=req('cluster-media-controller'),Canvas=require(path.join(ref,'kit/runtime/canvas')).Canvas;
const media={state:'playing',item:{id:'local',title:'Long track title for validation',author:'Artist',seconds:120},position:3};
let id=0,live=new Map(),calls=0;
const c=ctrl.create({Canvas,output:{scene:t=>t==='hud'?{w:800,h:480}:{w:1920,h:720},canShow:()=>true,create:t=>{live.set(++id,t);return id;},draw:(n,p)=>{assert(live.has(n));assert(p instanceof Uint8Array);calls++;return true;},drop:n=>live.delete(n)}});
let p=settings.values({v2_enabled:'on',v2_dkombiEnabled:'on',v2_hudEnabled:'on'});
c.update(p,media);assert.equal(live.size,2);assert(calls>=2);
const prev=calls;p.v2_titlePx='48';c.update(p,media);assert(calls>prev);
p.v2_hudEnabled='off';c.update(p,media,null,true,false);assert.equal(live.size,1);assert.equal(Array.from(live.values())[0],'panel');
p.v2_enabled='off';c.update(p,media,null,true,true);assert.equal(live.size,0);
p.v2_enabled='on';c.update(p,media);assert.equal(live.size,1);c.close();assert.equal(live.size,0);
async function recovery(){
 const opens=[];let identity='same';
 const m=req('session').createSession({retryIdentity:()=>identity,openAudio:(item,o)=>{let finish;const h={opts:o,done:new Promise(r=>finish=r),stop:reason=>finish({reason}),finish:reason=>finish({reason}),position:()=>12,ownsAudioFocus:()=>true};opens.push(h);return h;}});
 const rows=[{id:'abcdefghijk',title:'Audio'}],wait=ms=>new Promise(r=>setTimeout(r,ms));
 await m.play(rows,rows[0].id,'audio');opens[0].finish('audio-network-timeout');await wait(1150);assert.equal(opens.length,2);assert.equal(opens[1].opts.position,12);
 opens[1].finish('audio-http-403');await wait(20);assert.equal(m.snapshot().state,'error');assert.equal(opens.length,2);
 await m.play(rows,rows[0].id,'audio');opens[2].finish('audio-network-timeout');await wait(30);identity='changed';await wait(1100);assert.equal(opens.length,3);assert.equal(m.snapshot().state,'error');
 await m.shutdown();
}
(async()=>{await require(path.join(ref,'tests/session-regression'))(req('session').createSession,assert.strictEqual);await recovery();console.log('PASS candidate display controller, metadata redraw, global disable, session regression, same-provider retry and denial');})().catch(e=>{console.error(e);process.exitCode=1;});
