'use strict';
// Actual candidate parser + MSE relay + browser session, using owned generated media.
// No live provider authentication, no physical vehicle audio/rendering.
const assert=require('assert'),cp=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const app='../../apps/tubehaus_mgu_check/';
const select=require(app+'sabr-network').select,create=require(app+'sabr-browser-stream').create,start=require(app+'browser-session').start;
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-sabr-integration-'));
const video=path.join(root,'v.mp4'),audio=path.join(root,'a.mp4'),duration=8,id='DemoVideo01';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function run(args){cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error',...args]);}
function split(buf){let at=0,start=0;const out=[];while(at<buf.length){const size=buf.readUInt32BE(at),kind=buf.toString('ascii',at+4,at+8);assert(size>=8&&at+size<=buf.length);if(kind==='moof'){if(at>start)out.push(buf.slice(start,at));start=at;}at+=size;}if(at>start)out.push(buf.slice(start));return out;}
function varint(v){const a=[];while(v>=128){a.push((v%128)+128);v=Math.floor(v/128);}return [...a,v];}
function ump(v){if(v<128)return [v];assert(v<16384);return [128+(v%64),Math.floor(v/64)];}
function wrap(kind,body){return Buffer.concat([Buffer.from([...ump(kind),...ump(body.length)]),body]);}
function segment(track,offset,seq,at,ms,data){
 const timing=seq===null?[]:[72,...varint(seq),88,...varint(at),96,...varint(ms)];
 const header=Buffer.from([8,1,24,...varint(track),48,...varint(offset),64,seq===null?1:0,112,...varint(data.length),...timing]);
 const out=[wrap(20,header)];for(let i=0;i<data.length;i+=10000)out.push(wrap(21,Buffer.concat([Buffer.from([1]),data.slice(i,i+10000)])));out.push(wrap(22,Buffer.from([1])));return Buffer.concat(out);
}
function packets(parts,track){let offset=0;return parts.map((data,i)=>{const count=parts.length-1,begin=i===0?0:Math.floor((i-1)*duration*1000/count),end=i===0?0:Math.floor(i*duration*1000/count);const b=segment(track,offset,i===0?null:i-1,begin,end-begin,data);offset+=data.length;return b;});}
let session,permit=true,owned=false,pcm=0,nonzero=false,opens=0,stops=0,received=1,requestStop=0,release=false;
const record={videoById:new Map(),setVideo(id,p,w,h){this.videoById.set(id,p);}};
const audioPort={verified:true,open(){opens++;owned=true;let done;return {done:new Promise(r=>done=r),ownsAudioFocus:()=>owned,write(b){assert(owned&&b.length%4===0);pcm+=b.length;nonzero=nonzero||b.some(v=>v!==0);return true;},stop(r){if(owned){owned=false;stops++;done({reason:r});}}};}};
(async()=>{
 try{
  run(['-f','lavfi','-i','testsrc2=size=480x270:rate=25','-t','8','-an','-c:v','libx264','-profile:v','baseline','-level','3.0','-preset','ultrafast','-g','25','-sc_threshold','0','-pix_fmt','yuv420p','-movflags','+frag_keyframe+empty_moov+default_base_moof+skip_trailer','-f','mp4',video]);
  run(['-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','8','-vn','-c:a','aac','-b:a','96k','-frag_duration','1000000','-movflags','+empty_moov+default_base_moof+skip_trailer','-f','mp4',audio]);
  const v=split(fs.readFileSync(video)),a=split(fs.readFileSync(audio)),codecAt=v[0].indexOf(Buffer.from('avcC'));assert(v.length>=7&&a.length>=7&&codecAt>0);
  const vc='avc1.'+v[0].slice(codecAt+5,codecAt+8).toString('hex');
  const data={videoDetails:{videoId:id,lengthSeconds:'8'},playabilityStatus:{status:'OK'},playerConfig:{mediaCommonConfig:{mediaUstreamerRequestConfig:{videoPlaybackUstreamerConfig:'Y29uZmln'}}},streamingData:{serverAbrStreamingUrl:'https://fixture.googlevideo.com/videoplayback',adaptiveFormats:[{itag:18,height:270,fps:25,mimeType:'video/mp4; codecs="'+vc+'"'},{itag:140,mimeType:'audio/mp4; codecs="mp4a.40.2"'}]}};
  const sel=select('var ytInitialPlayerResponse='+JSON.stringify(data),id,360),vp=packets(v,18),ap=packets(a,140);
  const windows=[[Buffer.concat([vp[0],ap[0],vp[1],ap[1]])]];
  for(let i=2;i<Math.max(vp.length,ap.length);i++)windows.push([Buffer.concat([vp[i],ap[i]].filter(Boolean))]);
  const audioAllowed=()=>permit;
  session=start({presentationVerified:true,allowed:()=>permit,audioAllowed:audioAllowed,audioPort,binary:process.env.TUBEHAUS_CHROMIUM,installedRuntime:true,root,shmRoot:'/dev/shm',width:480,height:270,record,redraw(){},dropVideo(id){record.videoById.delete(id);},metadata:{title:'Fixture'},source:allowed=>{
   const src=create({selection:sel,first:windows[0],allowed,request:async()=>{while(!release&&allowed())await delay(30);if(!allowed())throw Error('cancelled');assert(received<windows.length);return windows[received++];},stop:()=>requestStop++});
   return {promise:Promise.resolve(src),cancel:()=>src.stop()};
  }});
  let end;session.done.then(x=>end=x);
  // Match the native renderer's draw lifecycle: setVideo is called on draw,
  // not frame write. Verify the actual frame file and actual PCM.
  let draws=0;
  const cv={video(){draws++;}},rect={x:0,y:0,w:640,h:360};
  function firstPicture(){return session.draw(cv,rect)&&session.position()>.15&&nonzero&&record.videoById.size>0;}
  const deadline=Date.now()+25000;while(Date.now()<deadline&&!end&&!firstPicture())await delay(30);
  assert(!end,'session ended before picture: '+JSON.stringify(end));
  assert(firstPicture(),'first picture and PCM: '+JSON.stringify({position:session.position(),pcm,nonzero,registered:record.videoById.size,draws,received}));
  assert.equal(received,1);
  const f=Array.from(record.videoById.values())[0],b=fs.readFileSync(f),slot=b.readUInt32LE(20),frameBytes=480*270*3/2;
  assert(b.readUInt32LE(16)>0&&b.slice(64+slot*frameBytes,64+slot*frameBytes+480*270).some(x=>x!==16),'registered picture must not be black');
  assert(session.draw(cv,{x:0,y:0,w:1280,h:720}));assert.equal(opens,1);
  console.log('Candidate SABR-MSE path: first picture and PCM at '+session.position().toFixed(2)+'s, before other '+(windows.length-1)+' windows.');
  release=true;
  const before=pcm,pos=session.position();assert(session.retainAudio());assert.equal(record.videoById.size,0);assert(!fs.existsSync(f));assert(!session.draw(cv,rect));
  const audioDeadline=Date.now()+15000;while(Date.now()<audioDeadline&&!end&&!(pcm>before+16000&&session.position()>pos))await delay(30);
  assert(!end&&pcm>before+16000&&session.position()>pos,'audio-only continuity');
  assert(session.resumeVideo());const resumeDeadline=Date.now()+15000;while(Date.now()<resumeDeadline&&!end&&!session.draw(cv,rect))await delay(30);
  assert(!end&&session.draw(cv,rect));assert.equal(opens,1);console.log('PASS same-session SABR background audio, fullscreen and resumed nonempty renderer.');
  const finish=Date.now()+25000;while(Date.now()<finish&&!end)await delay(100);
  assert.deepStrictEqual(end,{reason:'ended'});assert.equal(received,windows.length);assert.equal(opens,1);assert.equal(stops,1);assert.equal(requestStop,1);assert(pcm>192000);assert.equal(record.videoById.size,0);
  console.log('PASS candidate full generated SABR media through MSE, '+windows.length+' windows, '+pcm+' PCM bytes, single session and cleanup.');
 }finally{if(session){session.stop('cleanup');await session.done;}permit=false;for(const f of [video,audio])try{fs.unlinkSync(f);}catch(e){}try{fs.rmdirSync(root);}catch(e){}}
})().catch(e=>{console.error(e);process.exitCode=1;});
