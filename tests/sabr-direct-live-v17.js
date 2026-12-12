'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),http=require('http');
const id='DemoVideo01',a=140,v=136;
function box(t){const b=Buffer.alloc(8);b.writeUInt32BE(8);b.write(t,4);return b;}
const init=Buffer.concat([box('ftyp'),box('moov')]),part=Buffer.concat([box('moof'),box('mdat')]);
function n(v){const b=[];while(v>=128){b.push((v%128)+128);v=Math.floor(v/128);}return [...b,v];}
function wrap(t,b){assert(b.length<128);return Buffer.from([t,b.length,...b]);}
function seg(p,itag,off,seq){const b=seq===null?init:part;const time=seq===null?[]:[72,...n(seq),88,...n(seq*1000),96,...n(1000)];return Buffer.concat([wrap(20,[8,p,24,...n(itag),48,...n(off),64,seq===null?1:0,112,b.length,...time]),wrap(21,[p,...b]),wrap(22,[p])]);}
function window(seq){return Buffer.concat([...(seq===0?[seg(1,a,0,null),seg(2,v,0,null)]:[]),seg(3,a,16+seq*16,seq),seg(4,v,16+seq*16,seq)]);}
function get(url,range){return new Promise((ok,no)=>{const q=http.get(url,{headers:{Range:range}},r=>{const chunks=[];r.on('data',b=>chunks.push(b));r.on('end',()=>ok({status:r.statusCode,body:Buffer.concat(chunks)}));r.on('error',no);});q.on('error',no);});}
(async()=>{for(const edition of ['m_tube','m_tube_g']){
 const req=n=>require(path.resolve('dist',edition,'source/javascript',n)),root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-live-test-'));
 const payload={videoDetails:{videoId:id,lengthSeconds:'6'},playabilityStatus:{status:'OK'},playerConfig:{mediaCommonConfig:{mediaUstreamerRequestConfig:{videoPlaybackUstreamerConfig:'Y29uZmln'}}},streamingData:{serverAbrStreamingUrl:'https://test.googlevideo.com/videoplayback',adaptiveFormats:[{itag:v,width:640,height:360,fps:25,contentLength:'112',mimeType:'video/mp4; codecs="avc1.42001e"'},{itag:a,contentLength:'112',mimeType:'audio/mp4; codecs="mp4a.40.2"'}]}};
 let metaCalls=0,windows=0,release,port;
 const fetch=o=>{metaCalls++;assert.equal(JSON.parse(o.body).context.client.clientName,'WEB');return {promise:Promise.resolve(Buffer.from(JSON.stringify(payload))),cancel(){}};};
 const fetchWindow=o=>{assert.equal(o.url,payload.streamingData.serverAbrStreamingUrl);assert(o.sabr);const seq=windows++;return {promise:seq===1?new Promise(r=>{release=()=>r(window(seq));}):Promise.resolve(window(seq)),cancel(){}};};
 try{
  const h=req('stream-engine-mode').resolve(id,'av',{root,allowed:()=>true,quality:360,fetch,fetchWindow},{streamEngine:'tubehaus-direct',sabrTransport:'on'});
  const src=await h.promise;port=req('sabr-direct-live').port(src);assert(port);assert.equal(metaCalls,1);assert.equal(src.bytes,112);
  for(let i=0;i<20&&!release;i++)await new Promise(r=>setImmediate(r));assert(release);
  const first=await get(port.url,'bytes=0-31');assert.equal(first.status,206);assert(first.body.equals(Buffer.concat([init,part])));assert.equal(windows,2);
  release();await port.session.done;assert.equal(windows,6);assert.equal(port.session.progress().seconds,6);
  const audioFile=path.join(root,'audio-test.mp4'),t=port.session.transfer({file:audioFile,allowed:()=>true});await t.promise;assert.equal(fs.statSync(audioFile).size,112);fs.unlinkSync(audioFile);
  port.session.stop();port=null;assert.deepStrictEqual(fs.readdirSync(root),[]);
  let forbidden=0;await assert.rejects(req('stream-engine-mode').resolve(id,'av',{root,allowed:()=>true,fetch:()=>({promise:Promise.resolve(Buffer.from(JSON.stringify({...payload,playabilityStatus:{status:'LOGIN_REQUIRED'}}))),cancel(){}}),fetchWindow:()=>{forbidden++;throw Error('unexpected');}},{streamEngine:'tubehaus-direct',sabrTransport:'on'}).promise,/playback-denied/);assert.equal(forbidden,0);
  console.log(edition+' direct SABR six-window fixture, progressive range, audio staging and refusal passed');
 }finally{if(port)port.session.stop();fs.rmSync(root,{recursive:true,force:true});}
}})().catch(e=>{console.error(e);process.exitCode=1;});
