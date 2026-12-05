'use strict';
// Exercise the real App Kit protocol client against a simulated receiver.
// These capability flags indicate rendering and focus, not OEM video policy.
const assert=require('assert'), fs=require('fs'), os=require('os'), path=require('path');
const runtime=path.resolve('kit/runtime');
const record=require(path.join(runtime,'record.js'));
const Client=require(path.join(runtime,'renderd.js')).RenderClient;
const output=require('../apps/tubehaus_mgu_check/video-output');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-render-contract-'));
const client=new Client('tubehaus_test'), messages=[];
client.ready=true;
client.placement={};
client._write=b=>{messages.push(Buffer.from(b));return true;};
function advertise(caps){
 const b=Buffer.alloc(20);
 b.writeUInt32LE(0x4d520101,0);b.writeUInt32LE(12,4);b.writeUInt32LE(1,8);b.writeUInt32LE(caps,16);
 client._data(b);
}
let permit=true;
const v=output.createVideoOutput({width:16,height:16,root,record,allowed:()=>permit,redraw(){},drop:id=>client.dropVideo(id)});
try{
 assert(v.frame(Buffer.alloc(384,90)));
 assert(!record.videoById.has(v.id),'decode without a player view does not register');
 let rec=new record.Recorder(16,16);
 for(const caps of [0,4,16,20]){
  advertise(caps);messages.length=0;rec.reset();
  assert(v.draw(rec,0,0,16,16));
  assert(client.frame(rec));
  assert.deepStrictEqual(messages.map(x=>x.readUInt32LE(0)),caps===20?[13,7]:[7]);
 }
 assert.strictEqual(messages[0].readUInt32LE(8),v.id);
 assert.strictEqual(messages[1].readUInt32LE(8),record.OP.VIDEO);
 function report(on,front){
  const b=Buffer.alloc(20);b.writeUInt32LE(0x4d520102,0);b.writeUInt32LE(12,4);
  b.writeUInt32LE(on,12);b.writeUInt32LE(front,16);client._data(b);
 }
 report(1,1);assert.strictEqual(client.front,true);
 report(1,0);assert.strictEqual(client.onScreen,true);assert.strictEqual(client.front,false);
 messages.length=0;v.unpresent();
 assert(!record.videoById.has(v.id));assert(fs.existsSync(v.file));
 assert.deepStrictEqual(messages.map(x=>x.readUInt32LE(0)),[14]);
 messages.length=0;rec.reset();assert(v.draw(rec,0,0,16,16));assert(client.frame(rec));
 assert.deepStrictEqual(messages.map(x=>x.readUInt32LE(0)),[13,7]);
 permit=false;messages.length=0;rec.reset();
 assert(!v.draw(rec,0,0,16,16));
 assert.deepStrictEqual(messages.map(x=>x.readUInt32LE(0)),[14]);
 assert(!record.videoById.has(v.id));
 assert(!fs.existsSync(v.file));
 assert.strictEqual(rec.words().length,0);
 permit=true;
 const revoked=output.createVideoOutput({width:16,height:16,root,record:{
  videoById:record.videoById,
  setVideo(...args){record.setVideo(...args);permit=false;}
 },allowed:()=>permit,redraw(){},drop:id=>client.dropVideo(id)});
 assert(revoked.frame(Buffer.alloc(384,90)));
 rec.reset();
 assert(!revoked.draw(rec,0,0,16,16),'loss during registration must not write a video command');
 assert(!record.videoById.has(revoked.id));assert(!fs.existsSync(revoked.file));
 assert.strictEqual(rec.words().length,0);
 permit=true;
 const rejected=output.createVideoOutput({width:16,height:16,root,record,allowed:()=>permit,redraw(){},drop:id=>client.dropVideo(id)});
 assert(rejected.frame(Buffer.alloc(384,90)));
 assert(!rejected.draw({video(){throw Error('simulated renderer loss');}},0,0,16,16));
 assert(!record.videoById.has(rejected.id));assert(!fs.existsSync(rejected.file));
 console.log('App Kit client: VIDEO requires video + foreground capabilities; permission loss drops and removes frame file.');
}finally{v.stop();fs.rmdirSync(root);}
