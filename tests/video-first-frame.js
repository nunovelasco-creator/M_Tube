'use strict';
// Desktop test only. Real H.264/AAC and the shipped decoder; no MGU renderer or vehicle connection.
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),cp=require('child_process');
const stream=require('stream'),EventEmitter=require('events');
const av=require(path.resolve('dist/m_tube/source/javascript/av-session.js'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-av-desktop-')), file=path.join(root,'sample.mp4');
async function run(){
 const retain=process.argv.includes('--retain-audio');
 const mode480=process.argv.includes('--480p');
 const fixtureH=mode480?480:360,fixtureTag=mode480?19:18;
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i',(mode480?'testsrc2=size=854x480:rate=25':'testsrc2=size=320x180:rate=25'),'-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','2','-c:v','libx264','-c:a','aac','-movflags','+faststart',file]);
 const fixture=fs.readFileSync(file);
 const combined=process.argv.includes('--youtube-combined');
 const direct=combined||process.argv.includes('--youtube-direct');
 const autoQuick=process.argv.includes('--auto-quickjs');
 const sabrQuick=autoQuick||process.argv.includes('--sabr-quickjs');
 const sabrNet=sabrQuick||process.argv.includes('--sabr-network');
 const sabrMode=sabrNet||process.argv.includes('--sabr');
 let networkReply;
 function ump(n){if(n<128)return Buffer.from([n]);if(n<16384)return Buffer.from([128+(n&63),n>>6]);return Buffer.from([192+(n&31),(n>>5)&255,n>>13]);}
 function wrap(t,b){b=Buffer.from(b);return Buffer.concat([ump(t),ump(b.length),b]);}
 function track(map,codec){
  return cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',file,'-map',map,'-c',codec,'-movflags','frag_keyframe+empty_moov','-frag_duration','1000000','-f','mp4','-']);
 }
 const initial={sabrVideoId:'DemoVideo01',sabrDuration:2,height:fixtureH,fps:25,container:'mp4',codec:'h264'};
 if(sabrMode){
  const v=track('0:v:0','copy'),a=track('0:a:0','copy');
  function varint(n){const b=[];while(n>=128){b.push((n%128)+128);n=Math.floor(n/128);}return [...b,n];}
  function split(b){for(let i=0;i<b.length;i+=b.readUInt32BE(i)){
   if(b.toString('ascii',i+4,i+8)==='moof')return [b.slice(0,i),b.slice(i)];
  }throw Error('Missing fragmented MP4');}
  function segment(header,tag,offset,data,init,declared=data.length,videoId=initial.sabrVideoId,timing=[]){
   return Buffer.concat([wrap(20,[8,header,24,...varint(tag),48,...varint(offset),64,init?1:0,112,...varint(declared),18,11,...Buffer.from(videoId),...timing]),
    wrap(21,Buffer.concat([Buffer.from([header]),data])),wrap(22,[header])]);
  }
  const [vi,vm]=split(v),[ai,am]=split(a);
  const input=Buffer.concat([segment(1,fixtureTag,vi.length,vm,false),segment(2,140,ai.length,am,false),
   segment(3,fixtureTag,0,vi,true),segment(4,140,0,ai,true)]);
  const stage=require(path.resolve('dist/m_tube/source/javascript/sabr-input.js')).stage;
  for(const delta of [-1,1]){
   const wrong=Buffer.concat([segment(1,fixtureTag,vi.length+delta,vm,false),segment(2,140,ai.length,am,false),
    segment(3,fixtureTag,0,vi,true),segment(4,140,0,ai,true)]);
   assert.throws(()=>stage({...initial,sabrTracks:{video:fixtureTag,audio:140},sabrResponse:[wrong]},root,()=>true),/discontinuity/);
  }
  const wrongTrack=Buffer.concat([segment(1,fixtureTag,0,a,false),segment(2,140,0,v,false)]);
  const mediaBeforeInit=Buffer.concat([segment(1,fixtureTag,0,Buffer.concat([vm,vi]),false),segment(2,140,0,a,false)]);
  for(const [wrong,error] of [[wrongTrack,/wrong track type/],[mediaBeforeInit,/fragment before initialization/]]){
   assert.throws(()=>stage({...initial,sabrTracks:{video:fixtureTag,audio:140},sabrResponse:[wrong]},root,()=>true),error);
  }
  for(const [segmentBytes,error] of [
   [segment(1,fixtureTag,0,v,false,v.length+1),/segment-length/],
   [segment(1,fixtureTag,0,v,false,v.length-1),/segment-length/],
   [segment(1,fixtureTag,0,v,false,v.length,'dQw4w9WgXcQ'),/video-id-mismatch/]
  ]){
   assert.throws(()=>stage({...initial,sabrTracks:{video:fixtureTag,audio:140},sabrResponse:[Buffer.concat([segmentBytes,segment(2,140,0,a,false)])]},root,()=>true),error);
  }
  assert.deepStrictEqual(fs.readdirSync(root),['sample.mp4']);
  const first=Buffer.concat([segment(1,fixtureTag,0,vi,true),segment(2,140,0,ai,true)]);
  const second=Buffer.concat([segment(1,fixtureTag,vi.length,vm,false),segment(2,140,ai.length,am,false)]);
  const selected={...initial,sabrTracks:{video:fixtureTag,audio:140}};
  const staged=stage({...selected,sabrWindows:[[first],[second],[first]]},root,()=>true);
  assert(fs.readFileSync(staged.video).equals(v));
  assert(fs.readFileSync(staged.audio).equals(a));
  staged.stop();
  const wrongReplay=Buffer.from(vi);wrongReplay[wrongReplay.length-1]^=1;
  assert.throws(()=>stage({...selected,sabrWindows:[[first],[second],[segment(1,fixtureTag,0,wrongReplay,true)]]},root,()=>true),/conflicting replay/);
  assert.throws(()=>stage({...selected,sabrWindows:[[first],[segment(1,fixtureTag,vi.length+1,vm,false),segment(2,140,ai.length,am,false)]]},root,()=>true),/discontinuity/);
  assert.throws(()=>stage({...selected,sabrWindows:[[first],[second]]},root,()=>false),/session closed/);
  assert.deepStrictEqual(fs.readdirSync(root),['sample.mp4']);
  function halfway(b){
   const parts=[];
   for(let at=0;at<b.length;at+=b.readUInt32BE(at))if(b.toString('ascii',at+4,at+8)==='moof')parts.push(at);
   assert(parts.length>=2,'native fixture must include two actual MP4 fragments');
   return [b.slice(0,parts[1]),b.slice(parts[1])];
  }
  function timed(h,tag,start,data,i){
   return segment(h,tag,start,data,false,data.length,initial.sabrVideoId,
    [72,i,88,...varint(i*1000),96,...varint(1000)]);
  }
  const [v1,v2]=halfway(vm),[a1,a2]=halfway(am);
  initial.windowsFixture=[
   [Buffer.concat([first,timed(3,fixtureTag,vi.length,v1,0),timed(4,140,ai.length,a1,0)])],
   [Buffer.concat([timed(3,fixtureTag,vi.length+v1.length,v2,1),timed(4,140,ai.length+a1.length,a2,1)])]
  ];
  networkReply=input;
  initial.sabrTracks={video:fixtureTag,audio:140};initial.sabrResponse=[];
  for(let i=0;i<input.length;i+=701)initial.sabrResponse.push(input.slice(i,i+701));
 }
 const directTracks=combined?{combined:fixture}:direct?{picture:track('0:v:0','copy'),sound:track('0:a:0','copy')}:null;
 let draws=0,opens=0,ready=0,gate=true,served=0,signalResolve;
 const firstAdvance=new Promise(r=>{signalResolve=r;});
 const registered=new Map();
 let pos=0,playerDone,playerAllowed,playerStops=0,audioPermit=true,autoRetired=0;
 const transport={get:(opts,receive)=>{
  assert(!sabrMode,'SABR paths must not use the HTTPS transport');
  const req=new EventEmitter();req.setTimeout=()=>{};req.destroy=()=>{};
  process.nextTick(()=>{
   const value=opts.headers.Range,start=value?Number(value.slice(6).split('-')[0]):0;
   const bytes=directTracks?directTracks[opts.path.split('track=')[1]]:fixture;
   assert(bytes,'media track not selected');
   const body=bytes.slice(start),res=new stream.PassThrough();
   res.statusCode=value?206:200;res.headers={'content-type':'video/mp4','content-length':String(body.length)};
   if(value)res.headers['content-range']='bytes '+start+'-'+(bytes.length-1)+'/'+bytes.length;
   served+=body.length;receive(res);res.end(body);res.once('end',()=>req.emit('close'));
  });
  return req;
 }};
 const resolver=require(path.resolve('dist/m_tube/source/javascript/sabr-network.js'));
 const id='DemoVideo01',mockPage=Buffer.from('var ytInitialPlayerResponse='+JSON.stringify({
  videoDetails:{videoId:id,lengthSeconds:"2"},playabilityStatus:{status:'OK'},
  playerConfig:{mediaCommonConfig:{mediaUstreamerRequestConfig:{videoPlaybackUstreamerConfig:'Y29uZmln'}}},
  streamingData:{serverAbrStreamingUrl:'https://test.googlevideo.com/videoplayback',adaptiveFormats:[
   {itag:fixtureTag,height:fixtureH,fps:25,mimeType:'video/mp4; codecs="avc1.42001e"'},
   ...(mode480?[{itag:18,height:360,fps:25,mimeType:'video/mp4; codecs="avc1.42001e"'},{itag:26,height:720,fps:25,mimeType:'video/mp4; codecs="avc1.42001e"'}]:[]),
   {itag:140,mimeType:'audio/mp4; codecs="mp4a.40.2"'}
  ]}
 }));
 let nCalls=0,status=200,page=mockPage;
 const testNetwork={
  get(opts,receive){
   assert.strictEqual(opts.hostname,'www.youtube.com');assert.strictEqual(opts.method,'GET');nCalls++;
   const req=new EventEmitter();req.destroy=()=>{};
   process.nextTick(()=>reply(receive,200,page,'text/html'));return req;
  },
  request(opts,receive){
   assert.strictEqual(opts.hostname,'test.googlevideo.com');
   assert.strictEqual(opts.method,'POST');assert.strictEqual(opts.headers['Content-Type'],'application/x-protobuf');
   assert.strictEqual(opts.rejectUnauthorized,true);assert(!opts.headers.Authorization&&!opts.headers.Cookie);
   nCalls++;
   const req=new EventEmitter();req.destroy=()=>{};
   req.end=b=>{assert(Buffer.isBuffer(b));assert(b.length>0&&b.length<100);process.nextTick(()=>reply(receive,status,networkReply,'application/vnd.yt-ump'));};return req;
  }
 };
 function reply(receive,code,payload,mime){
  const res=new stream.PassThrough();res.statusCode=code;res.headers={'content-type':mime,'content-length':String(payload.length)};receive(res);res.end(payload);
 }
 const directPlayer=require(path.resolve('dist/m_tube/source/javascript/youtube-av.js'));
 let resolverLaunches=0;
 const tooling={python:process.execPath,ydl:file,ca:file,qjs:path.resolve('native/m-tube-player/m-tube-qjs'),
  ffmpeg:path.resolve('native/m-tube-player/m-tube-ffmpeg'),
  proxy:{start:()=>({ready:Promise.resolve('http://127.0.0.1:1'),stop(){}})},
  execFile(_bin,args,_opts,done){
   resolverLaunches++;
   assert(args.includes('--no-cookies')&&args.includes('--no-cookies-from-browser'));
   assert(args.includes('https://www.youtube.com/watch?v='+id));
   process.nextTick(()=>done(null,JSON.stringify({id,availability:'public',formats:combined?[{url:'https://test.googlevideo.com/videoplayback?track=combined',protocol:'https',ext:'mp4',vcodec:'avc1.42001e',acodec:'mp4a.40.2',height:fixtureH,fps:25}]:[
    {url:'https://test.googlevideo.com/videoplayback?track=picture',protocol:'https',ext:'mp4',vcodec:'avc1.42001e',acodec:'none',height:fixtureH,fps:25},
    {url:'https://test.googlevideo.com/videoplayback?track=sound',protocol:'https',ext:'m4a',vcodec:'none',acodec:'mp4a.40.2'}
   ]})));
   return {kill(){}};
  }
 };
 assert.throws(()=>directPlayer.start(id,{allowed:()=>true}),/video-native-unavailable/);
 const requestSegment=allowed=>resolver.startup(id,{allowed,transport:testNetwork,quickjs:sabrQuick,quality:fixtureH,
  dependencies:{qjs:path.resolve('native/m-tube-player/m-tube-qjs')}});
 const opts={presentationVerified:true,resolverOptions:tooling,root,shmRoot:root,ffmpeg:path.resolve('native/m-tube-player/m-tube-ffmpeg'),
  allowed:()=>gate,audioAllowed:()=>audioPermit,continueAudioOnHide:retain,onPictureRetired:()=>{autoRetired++;},blockedReason:()=>gate?'':'display-no-longer-available',transport,
  resolve:allowed=>sabrNet?requestSegment(allowed):({promise:Promise.resolve(Object.assign({url:'https://test.googlevideo.com/videoplayback?track=picture',audioUrl:'https://test.googlevideo.com/videoplayback?track=sound'},initial)),cancel:()=>{}}),
  record:{videoById:registered,setVideo(id,p,w,h){registered.set(id,p);ready++;assert.strictEqual(w,mode480?854:640);assert.strictEqual(h,fixtureH);}},
  redraw:()=>{
   session.draw({video(){}},{x:0,y:0,w:640,h:360});
   if(!registered.size)return;
   const p=Array.from(registered.values())[0];
   let header;try{const fd=fs.openSync(p,'r');try{header=Buffer.alloc(64);fs.readSync(fd,header,0,64,0);}finally{fs.closeSync(fd);}}catch(e){return;}
   if(header.readUInt32LE(16)>1)signalResolve();
  },
  openAudio(opts){opens++;assert.strictEqual(ready,1,'first rendered frame precedes audio focus');assert(opts.audioOnly(opts.file));assert(fs.statSync(opts.file).size>500);
   playerAllowed=opts.allowed;return {done:new Promise(r=>{playerDone=r;}),stop:r=>{playerStops++;playerDone({reason:r});},position:()=>pos,ownsAudioFocus:()=>true};}
 };
 const gpu={ready:true,native:true,onScreen:true,front:true,info:{frontGate:true,video:true},dropVideo(){}};
 const id7=require(path.resolve('dist/m_tube/source/javascript/id7-video.js')).create;
 const id7Opts=Object.assign({},opts,{oemSurface:{verified:true,canPresentVideo:()=>gate},
  renderer:()=>gpu,visible:()=>true,audioAllowed:()=>true,root:()=>root,quality:()=>240,source:autoQuick?'auto-quickjs':sabrQuick?'sabr-quickjs':null,transport:sabrQuick?testNetwork:transport});
 const session=(direct||sabrQuick)?id7(id7Opts).open({id},{allowed:()=>gate,quality:String(fixtureH)}):av.start(opts);
 const start=Date.now();
 try {
  while(!opens&&Date.now()-start<5000)await new Promise(r=>setTimeout(r,25));
  assert.strictEqual(opens,1,'audio pipeline did not open');
  assert(session.draw({video:()=>{draws++;}},{x:0,y:0,w:640,h:360}));
  pos=.2;
  let timeout;try{await Promise.race([firstAdvance,new Promise((_,no)=>{timeout=setTimeout(()=>no(Error('video did not advance')),3000);})]);}finally{clearTimeout(timeout);}
  assert.strictEqual(draws,1);assert(sabrMode?served===0:direct?served>=(combined?fixture.length*2:directTracks.picture.length+directTracks.sound.length):served>=fixture.length*2);
  assert.strictEqual(resolverLaunches,direct?1:0);
  const settle=()=>new Promise(r=>setTimeout(r,105));
  const rect={x:0,y:0,w:640,h:360},cv={video(){}};
  pos=.16;
  await settle();
  assert(session.draw(cv,rect),'minor BMW audio clock correction should retain the last frame');
  pos=null;
  await settle();
  assert(!session.draw(cv,rect),'missing audio clock must hide the frame');
  assert.strictEqual(registered.size,0,'no old frame registration must survive a lost clock');
  pos=.2;
  await settle();
  assert(session.draw(cv,rect),'recovered clock at same position must restore the prior frame');
  gate=false;
  if(retain){
   await settle();assert.equal(autoRetired,1,'decoder detects focus loss before RHMI callback');assert.equal(playerStops,0);assert(playerAllowed());
   assert(session.retainAudio(),'established audio route must survive loss of picture permission');
   assert(!registered.size);assert(!session.draw(cv,rect));assert(playerAllowed());
   pos=.75;await settle();assert.equal(session.position(),.75);assert.equal(opens,1);assert.equal(playerStops,0);
   assert.equal(session.resumeVideo(),false,'no new surface without actual presentation grant');
   gate=true;assert(session.resumeVideo(),'resume picture using existing native audio session');
   const resumeDeadline=Date.now()+3000;
   while(!session.draw(cv,rect)&&Date.now()<resumeDeadline)await settle();
   assert(session.draw(cv,rect));assert.equal(opens,1);assert.equal(playerStops,0);assert(session.duration()>1.8);
   gate=false;assert(session.retainAudio());assert.equal(registered.size,0);
   audioPermit=false;assert.deepStrictEqual(await session.done,{reason:'audio-authorization-lost'});assert.equal(playerStops,1);
  }else assert.deepStrictEqual(await session.done,{reason:(direct||sabrQuick)?'video-display-revoked':'display-no-longer-available'});
  assert.strictEqual(registered.size,0);
  assert(!session.draw({video:()=>{throw Error('draw after gate withdrawn');}},{x:0,y:0,w:640,h:360}));
  assert.deepStrictEqual(fs.readdirSync(root),['sample.mp4']);
  if(sabrNet){
   assert.strictEqual(nCalls,2);
   status=403;
   await assert.rejects(requestSegment(()=>true).promise,e=>e.code==='HTTP_403');
   assert.strictEqual(nCalls,4,'a denial must not retry or use another endpoint');
   if(sabrQuick){
    page=Buffer.from('<html>no player</html>');
    await assert.rejects(requestSegment(()=>true).promise,e=>e.code==='SEGMENTED_ROUTE_MISSING');
    assert.strictEqual(nCalls,5,'without segmented metadata no media POST is made');
   }
   const html=mockPage.toString();
   const hdData=JSON.parse(html.slice(html.indexOf('=')+1));
   hdData.streamingData.adaptiveFormats.push({...hdData.streamingData.adaptiveFormats[0],itag:22,height:720});
   const hd='var ytInitialPlayerResponse='+JSON.stringify(hdData);
   assert.strictEqual(resolver.select(hd,id).source.height,720);
   assert.strictEqual(resolver.select(hd,id,360).source.height,360);
   assert.strictEqual(resolver.select(hd,id,480).source.height,fixtureH);
   const foreign=mockPage.toString().replace('test.googlevideo.com','unrelated.example');
   assert.throws(()=>resolver.select(foreign,id),/Invalid SABR endpoint/);
  }
  if(sabrMode){
   let claimedAudio=false,post=0,get=0,denyNext=false;
   const benchTransport={
    get(opts,receive){
     get++;assert.strictEqual(opts.hostname,'www.youtube.com');
     const req=new EventEmitter();req.destroy=()=>{};
     process.nextTick(()=>reply(receive,200,mockPage,'text/html'));return req;
    },
    request(opts,receive){
     assert.strictEqual(opts.hostname,'test.googlevideo.com');
     assert.strictEqual(opts.rejectUnauthorized,true);
     assert(!opts.headers.Authorization&&!opts.headers.Cookie);
     const req=new EventEmitter();req.destroy=()=>{};
     req.end=body=>{
      assert(Buffer.isBuffer(body));const i=post++;
      const status=denyNext&&i===1?403:200;
      assert(i<2,'no extra continuation or retry');
      process.nextTick(()=>reply(receive,status,initial.windowsFixture[i][0],'application/vnd.yt-ump'));
     };
     return req;
    }
   };
   const benchOpts={allowed:()=>true,transport:benchTransport,quality:fixtureH,quickjs:sabrQuick,
    dependencies:{qjs:path.resolve('native/m-tube-player/m-tube-qjs')}};
   assert.throws(()=>resolver.startupPrebufferBench(id,{allowed:()=>true}),/injected transport/);
   const assembled=await resolver.startupPrebufferBench(id,benchOpts).promise;
   assert.deepStrictEqual([get,post],[1,2]);
   post=0;get=0;denyNext=true;
   await assert.rejects(resolver.startupPrebufferBench(id,benchOpts).promise,e=>e.code==='HTTP_403');
   assert.deepStrictEqual([get,post],[1,2]);
   const chained=av.start({...opts,allowed:()=>true,blockedReason:()=>'',redraw:()=>{},
    resolve:()=>({promise:Promise.resolve(assembled),cancel(){}}),
    openAudio:x=>{
     const seconds=require(path.resolve('dist/m_tube/source/javascript/aac-file.js')).infoFile(x.file).seconds;
     assert(seconds>1.8&&seconds<2.2,'native handoff includes both media windows');
     claimedAudio=true;
     return {done:Promise.resolve({reason:'ended'}),stop(){}};
    }});
   assert.deepStrictEqual(await chained.done,{reason:'ended'});
   assert.strictEqual(claimedAudio,true);
   claimedAudio=false;
   for(const [duration,reason] of [[undefined,'sabr-duration-unverified'],[120,'sabr-incomplete-media'],[3,'sabr-incomplete-media']]){
    const incomplete=av.start({...opts,allowed:()=>true,blockedReason:()=>'',redraw:()=>{},
     resolve:()=>({promise:Promise.resolve({...initial,sabrDuration:duration}),cancel(){}}),
     openAudio:()=>{claimedAudio=true;throw Error('incomplete media must not start');}});
    assert.deepStrictEqual(await incomplete.done,{reason});
    assert.strictEqual(claimedAudio,false);
   }
   assert.deepStrictEqual(fs.readdirSync(root),['sample.mp4']);
  }
  console.log((direct?'Public YouTube selector with independent H.264/AAC fixtures':sabrQuick?'QuickJS and SABR startup over simulated HTTPS':sabrNet?'SABR startup over simulated HTTPS':sabrMode?'Simulated SABR envelope with real H.264/AAC':'Real H.264/AAC via range relay')+' ('+fixtureH+'p): first picture, advancing frames, AAC handoff and cleanup passed.');
 }finally{session.stop('test-end');await session.done;}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).then(()=>{
 try{fs.unlinkSync(file);}catch(e){}try{fs.rmdirSync(root);}catch(e){}
});
