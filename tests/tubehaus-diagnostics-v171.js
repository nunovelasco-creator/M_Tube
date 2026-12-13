'use strict';
let bad=0;
const assert=require('assert'),path=require('path');
(async()=>{
for(const edition of ['m_tube','m_tube_g']){
 const direct=require(path.resolve('dist',edition,'source/javascript/tubehaus-direct-engine')),id='DemoVideo01';
 const a={url:'https://r1.googlevideo.com/videoplayback?itag=140',mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000000',bitrate:128000};
 const v={url:'https://r1.googlevideo.com/videoplayback?itag=136',mimeType:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000};
 const base={videoDetails:{videoId:id,lengthSeconds:'120'},playabilityStatus:{status:'OK'},streamingData:{adaptiveFormats:[a,v]}};
 async function run(body,expected,op='stream',error){
  let requests=0;const logs=[];
  const opts={allowed:()=>true,legacy:true,quality:720,log:(stage,code)=>logs.push(stage+':'+code),fetch:q=>{
   requests++;const p=q.body?JSON.parse(q.body):null;if(p){assert(['WEB','VISIONOS','ANDROID_VR'].includes(p.context.client.clientName));assert.equal(p.contentCheckOk,true);assert.equal(p.racyCheckOk,true);}
   return {promise:error?Promise.reject(error):Promise.resolve(Buffer.from(typeof body==='string'?body:JSON.stringify(body))),cancel(){}};
  }};
  const h=op==='sabr'?direct.execute('sabr',[id],opts):direct.start(id,'av',opts);
  if(expected){try{await h.promise;bad++;console.log('SEM ERRO, esperado '+expected);}catch(e){if(e.code!==expected||e.mediaResponse!==true){bad++;console.log('MISMATCH esperado='+expected+' obtido='+e.code+' mr='+e.mediaResponse);}}}else assert.equal((await h.promise).url,v.url);
  assert(requests>=1);assert(!logs.some(x=>/SECRET|googlevideo\.com/.test(x)));if(expected)assert(logs.some(x=>x.endsWith(expected)),logs.join(','));
  return logs;
 }
 assert((await run(base)).some(x=>x.endsWith('PLAYER_AUTHORIZED')));
 for(const [status,reason,suffix] of [['LOGIN_REQUIRED','SECRET','login'],['LOGIN_REQUIRED','Age verification SECRET','age'],['UNPLAYABLE','SECRET','unplayable'],['ERROR','SECRET','provider-error'],['LIVE_STREAM_OFFLINE','SECRET','live-offline'],['AGE_CHECK_REQUIRED','SECRET','age']]){
  for(const op of ['stream','sabr'])assert((await run({...base,playabilityStatus:{status,reason}},'tubehaus-playback-denied-'+suffix,op)).some(x=>x.endsWith('PLAYER_STATUS_'+status)));
 }
 await run({...base,playabilityStatus:{}},'tubehaus-player-status-missing');
 await run({...base,videoDetails:{lengthSeconds:'120'}},'tubehaus-video-id-missing');
 await run({...base,videoDetails:{...base.videoDetails,videoId:'Different01'}},'tubehaus-video-id-mismatch');
 await run({...base,videoDetails:{...base.videoDetails,isPrivate:true}},'tubehaus-playback-denied-private');
 await run({...base,videoDetails:{...base.videoDetails,isLive:true}},'tubehaus-live-playback-unsupported');
 await run({...base,videoDetails:{...base.videoDetails,isLive:true}},'tubehaus-playback-denied-live','sabr');
 await run({...base,streamingData:{...base.streamingData,drmFamilies:['protected']}},'tubehaus-playback-denied-protected');
 await run({...base,streamingData:undefined},'tubehaus-streaming-data-missing');
 await run({...base,streamingData:{adaptiveFormats:[{...a,signatureCipher:'SECRET'}]}},'tubehaus-format-ciphered-only');
 await run(base,'tubehaus-sabr-endpoint-missing','sabr');
 await run('not JSON SECRET','tubehaus-response-json-invalid');
 await run(base,'tubehaus-http-403','stream',Object.assign(Error('SECRET'),{code:'HTTP_403'}));
 await run(base,'tubehaus-network-error','stream',Error('SECRET'));
 assert.equal(bad,0,'mismatches');console.log(edition+' V1.7.1 authorized direct playback, precise refusals, SABR metadata, safe logs and one-request policy passed');
}
})().catch(e=>{console.error(e);process.exitCode=1;});
