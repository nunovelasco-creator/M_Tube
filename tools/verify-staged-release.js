'use strict';
// Pass dist/tubehaus_mgu/source/javascript from an SDK-free package build.
// BMW services and network responses are stand-ins; the installed entry, app,
// picture transport, decoder/validation helpers and controller dispatch are real.
const assert=require('assert'),path=require('path'),os=require('os'),fs=require('fs');
const {EventEmitter}=require('events'),{execFileSync}=require('child_process'),{Readable}=require('stream');
const root=path.resolve(process.argv[2]),dir=fs.mkdtempSync(path.join(os.tmpdir(),'tube-release-'));
const get=p=>require(path.join(root,p));
const rec=get('kit/record'),{RenderClient}=get('kit/renderd'),{Display}=get('kit/display');
const aac=get('aac-file'),tone=get('audio-test-tone')(),metadata=get('public-media'),speller=get('native-speller');
const sound=get('resolver');sound.ready=()=>false;
const id='abcdefghijk';
metadata.search=()=>({cancel(){},promise:Promise.resolve(metadata.parseSearchData({contents:{videoRenderer:{videoId:id,title:{simpleText:'Fixture'},thumbnail:{thumbnails:[{width:320,url:'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg'}]}}}}))});
metadata.resolveAudio=()=>({promise:Promise.resolve({audioUrl:'https://rr1.googlevideo.com/videoplayback?id=fixture',bytes:tone.length})});
let keyboard=0;speller.spell=()=>{keyboard++;return Promise.resolve('fixture');};
const jpeg=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=red:s=160x90','-frames:v','1','-c:v','mjpeg','-f','mjpeg','pipe:1']);
const https=require('https'),oldGet=https.get;
https.get=(o,cb)=>{
 const req=new EventEmitter();const picture=o.hostname==='i.ytimg.com';
 assert(o.rejectUnauthorized===true);assert(picture||o.hostname==='rr1.googlevideo.com');
 const bytes=picture?jpeg:tone,r=new Readable({read(){this.push(bytes);this.push(null);}});
 r.statusCode=200;r.headers={'content-type':picture?'image/jpeg':'audio/mp4','content-length':String(bytes.length)};
 req.destroy=()=>{};setImmediate(()=>cb(r));return req;
};
let visible=true,visibility,app,tick,output,played=0,clock=0,connected=false,photoPackets=0,closeCount=0;
const used=[];
const gpu=new RenderClient('tubehaus_test',{},{});gpu.native=true;gpu.ready=true;gpu.placement={};
gpu.area={x:108,y:82,w:1790,h:638};
gpu._write=b=>{if(b.readUInt32LE(0)===10&&b.readUInt32LE(12)===160&&b.readUInt32LE(16)===90)photoPackets++;return true;};
const display=Object.assign(Object.create(Display.prototype),{gpu:gpu,own:()=>true,active:()=>true,_ccu(){assert.fail('wrong controller dispatch');}});
const sig={
 proxy:async name=>{assert(/(?:CommandControl|MediaPlayer)$/.test(name));used.push(name);return {name,shutdown:async()=>{},getValue:async field=>{
  if(field==='listOfMainConnections')return connected?[{sourceID:1046,sinkID:1024,mainConnectionID:8,connectionState:2}]:[];
  if(field==='playerState')return 'PLAYER_STATE_PLAY';if(field==='currentItemTime'){clock+=250;return {elapsed:clock};}
  throw Error('unexpected read '+field);
 }};},
 watch(){assert.fail('no telemetry subscription');},
 call:async(p,m,a)=>{
  if(m==='getListMainSources')return [{sourceID:1046,name:'OapGenericMedia'}];
  if(m==='getListMainSinks')return [{sinkID:1024,name:'MediaSink_Front'}];
  if(m==='connect'){connected=true;return {mainConnectionID:8,amError:'E_OK'};}
  if(m==='playFile'){assert(connected);assert.equal(aac.infoFile(a.path).rate,44100);played++;return {EntError:'OK'};}
  if(m==='disconnect'){assert.equal(a.mainConnectionID,8);connected=false;}
  return {};
 }
};
const ctx={dataDir:dir,display:display,signals:sig,ui:{isVisible:()=>visible,hasFocus:()=>true,
 onVisible:f=>{visibility=f;},image:(_,r)=>{output=r;gpu.frame(r);},
 close:()=>{closeCount++;visible=false;visibility('MAIN',false);}
},controller:{grab(){},onInput:f=>{display.onCcu=f;}},loop:(_,__,fn)=>{tick=fn;},
 canvas:(w,h)=>{const r=new rec.Recorder(w,h);r.own=true;r.chrome={};r.place={x:0,y:0,w:1920,h:720,scale:1.16,ox:76,oy:72,full:true};return r;}};
const host=get('native-host'),start=host.start;host.start=(c,r)=>{app=start(c,r);return app;};
const entry=require.resolve(path.join(root,'kit/mgu'));
let launch;require.cache[entry]={exports:{run(o){launch=o.start(ctx);}}};
get('app');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<80;i++){tick();if(fn())return;await sleep(25);}assert.fail('staged flow timed out');}
const press=()=>{display._dispatchAppController({frontRotaryEncoderOperation:0,frontRotaryEncoderPushButton:0,frontRotaryEncoderDeflection:0});
 display._dispatchAppController({frontRotaryEncoderOperation:0,frontRotaryEncoderPushButton:1,frontRotaryEncoderDeflection:0});};
function target(k){const t=output.targets.find(x=>x.key===k);assert(t,k);return t;}
(async()=>{
 await launch;tick();assert(!output.chrome);assert.equal(used.length,0);
 press();await until(()=>photoPackets>0);assert.equal(keyboard,1);assert.equal(app.data().items[0].id,id);
 target('audio-'+id).run();await until(()=>played===1&&clock>0);assert(connected);
 target('power').run();await app.powerOff();assert.equal(connected,false);assert.equal(closeCount,1);
 visible=true;visibility('MAIN',true);tick();target('rail-settings').run();tick();target('settings-about').run();tick();target('option-audioProbe').run();
 await until(()=>played===2&&clock>250);
 await app.shutdown();assert.equal(connected,false);
 console.log('Installed entry: iDrive search, real JPEG upload, online AAC fixture to BMW adapter, close/reopen and local tone passed');
})().catch(e=>{console.error(e);process.exitCode=1;}).then(async()=>{if(app)await app.shutdown().catch(()=>{});https.get=oldGet;for(const f of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,f));fs.rmdirSync(dir);});
