'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),cp=require('child_process'),stream=require('stream'),EventEmitter=require('events');
const engine=require('../apps/m_tube/bube-installed-engine'),id7=require('../apps/m_tube/id7-video');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-cont-')),clip=path.join(root,'sample.mp4'),audio=path.join(root,'sample.m4a'),pcm=path.join(root,'out.pcm');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),id='DemoVideo01';
function pcmBytes(){try{return fs.statSync(pcm).size;}catch(e){if(e.code==='ENOENT')return 0;throw e;}}
async function main(){
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=90','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-b:v','600k','-an','-movflags','+faststart',clip]);
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','sine=frequency=440:duration=90','-ac','2','-ar','48000','-c:a','aac','-b:a','96k','-vn','-movflags','+faststart',audio]);
 const pictureData=fs.readFileSync(clip),soundData=fs.readFileSync(audio),fake=path.resolve('third_party/bube-review/native/ytplay/build/host/libfakeasound.so');
 assert(pictureData.length>1000000&&soundData.length>500000,'separate fixtures large enough to exercise progressive delivery');
 const rateAudio=32*1024,rateVideo=296*1024;
 let display=true,release=0,opens=0,h,requests=0,connections=[];const completed=new Set();
 const transport={get(opts,receive){assert(opts.rejectUnauthorized);assert.equal(opts.hostname,'fixture.googlevideo.com');requests++;
  const req=new EventEmitter();let timer,res,destroyed=false;req.setTimeout=()=>{};req.destroy=()=>{if(destroyed)return;destroyed=true;clearTimeout(timer);if(res)res.destroy();req.emit('close');};
  process.nextTick(()=>{if(destroyed)return;const s=res=new stream.PassThrough(),range=opts.headers.Range,start=range?Number(range.slice(6).split('-')[0]):0,key=opts.path.includes('a=1')?'audio':'video',data=key==='audio'?soundData:pictureData,b=data.slice(start),rate=key==='audio'?rateAudio:rateVideo,step=Math.floor(rate/10);s.statusCode=range?206:200;s.headers={'content-type':key==='audio'?'audio/mp4':'video/mp4','content-length':String(b.length)};if(range)s.headers['content-range']='bytes '+start+'-'+(data.length-1)+'/'+data.length;receive(s);
   let pos=0;function pump(){if(destroyed||s.destroyed)return;if(pos>=b.length){if(start===0)completed.add(key);s.end();return;}const end=Math.min(b.length,pos+step),ok=s.write(b.subarray(pos,end));pos=end;if(ok)timer=setTimeout(pump,100);else s.once('drain',()=>{if(!destroyed)timer=setTimeout(pump,100);});}pump();s.once('end',()=>req.emit('close'));});return req;
 }};
 const route=require('../apps/m_tube/carlife-pcm-lease').create({qualified:true,permitted:()=>true,sig:{
   proxy:async()=>({getValue:async()=>connections.slice(),shutdown:async()=>{}}),
   call:async(p,m,a)=>{if(m==='getListMainSources')return [{name:'CarLifeMedia',sourceID:287,availability:1}];
    if(m==='getListMainSinks')return [{name:'MediaSink_Front',sinkID:1024,availability:1}];
    if(m==='connect'){opens++;connections=[{mainConnectionID:41,sourceID:287,sinkID:1024,connectionState:2}];return {amError:0,mainConnectionID:41};}
    if(m==='disconnect'){assert.equal(a.mainConnectionID,41);connections=[];release++;return {amError:0};}
    throw Error('unexpected operation');
   }
 }});
 const e=engine.create({bench:true,continuous:true,binary:path.resolve('local-bube-continuous/m-tube-ytplay'),audioHelper:path.resolve('local-bube-continuous/m-tube-ytaudio'),root,tempRoot:root,shmRoot:root,
  audioRoute:route,
  benchEnvironment:{YTAUDIO_ALSA_LIB:fake,FAKE_ALSA_PCM:pcm,FAKE_ALSA_LOG:path.join(root,'alsa.log')},
  dependencies:{python:'/usr/bin/python3',ffmpeg:'/usr/bin/ffmpeg',qjs:'/usr/bin/true',ydl:clip,ca:clip},transport,
  resolve(media,kind,opts){assert.equal(media,id);assert.equal(kind,'av');assert(opts.bubeApi);return {promise:Promise.resolve({id,url:'https://fixture.googlevideo.com/videoplayback?v=1',audioUrl:'https://fixture.googlevideo.com/videoplayback?a=1',width:320,height:180,fps:25,duration:90}),cancel(){}};}
 });
 const record={videoById:new Map(),setVideo(i,f){this.videoById.set(i,f);}};
 const gpu={ready:true,native:true,front:true,onScreen:true,info:{frontGate:true,video:true},dropVideo(){}};
 const p=id7.create({displayPort:{verified:true,canPresentVideo:()=>display},renderer:()=>gpu,visible:()=>display,audioAllowed:()=>true,bubeEngine:e,record,redraw(){}});
 try{
  assert(e.available());const start=Date.now();h=p.open({id,title:'Fixture'},{allowed:()=>display,sessionAllowed:()=>true,quality:720});
  let drawn=false;for(let i=0;i<200&&(!drawn||!h.ownsAudioFocus()||pcmBytes()===0);i++){drawn=h.draw({video(){}},{x:0,y:0,w:640,h:360})||drawn;if(!drawn||!h.ownsAudioFocus()||pcmBytes()===0)await wait(50);}
  assert(drawn,'continuous engine must produce a picture');assert(h.ownsAudioFocus(),'continuous engine must own audio focus');assert(pcmBytes()>0,'continuous engine must produce nonempty PCM');assert(requests>=2);assert(!completed.has('audio'),'PCM must start before full audio input');assert(!completed.has('video'),'image must start before full video input');const startup=Date.now()-start;console.log('OBSERVED_RATE_PROGRESSIVE_START_MS '+startup+'; AAC at 32 KiB/s, video at 296 KiB/s, both inputs incomplete');assert(startup<=5000,'five-second target on local throttled fixture: '+startup+' ms');
  const bytes=pcmBytes();display=false;assert(h.retainAudio());for(let i=0;i<100&&pcmBytes()<=bytes;i++)await wait(50);assert(!h.draw({video(){}},{x:0,y:0,w:640,h:360}));assert(h.ownsAudioFocus());assert(pcmBytes()>bytes,'PCM must advance while the screen is hidden');display=true;assert(h.resumeVideo());assert(h.draw({video(){}},{x:0,y:0,w:640,h:360}));
  h.stop('shutdown');assert.equal((await h.done).reason,'shutdown');h=null;assert.equal(opens,1);assert.equal(release,1);
  console.log('Actual app-owned continuous derivative: paired relays, native Bube PCM and frames, background continuation, picture recovery and lease release passed (simulated audio endpoint).');
 }finally{if(h){h.stop('cleanup');await h.done;}}
}
main().catch(e=>{console.error(e);process.exitCode=1;}).then(()=>fs.rmSync(root,{recursive:true,force:true}));
