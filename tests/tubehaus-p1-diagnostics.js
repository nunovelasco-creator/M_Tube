'use strict';
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
var engine=require('../apps/m_tube/tubehaus-direct-engine'),log=require('../apps/m_tube/technical-log');
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-p1-')),id='DemoVideo01';
var reads=0,originalRead=fs.readFileSync;
fs.readFileSync=function(file){if(typeof file==='string'&&path.basename(file)==='tubehaus-core.js')reads++;return originalRead.apply(this,arguments);};
var a={url:'https://r1.googlevideo.com/videoplayback?itag=140',mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000000',bitrate:128000};
var v={url:'https://r1.googlevideo.com/videoplayback?itag=136',mimeType:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000};
var base={videoDetails:{videoId:id,lengthSeconds:'120'},playabilityStatus:{status:'OK'},streamingData:{adaptiveFormats:[a,v]}};
async function run(label,payload,expected){
 var journal=log.create({dir:dir});journal.clear();var requests=0;
 var h=engine.start(id,'av',{allowed:function(){return true;},quality:720,log:function(s,c,l){journal.add(s,c,l);},fetch:function(q){
  requests++;var body=q.body?JSON.parse(q.body):null;if(body){assert.equal(body.contentCheckOk,true);assert.equal(body.racyCheckOk,true);}
  return {promise:Promise.resolve(Buffer.from(JSON.stringify(payload))),cancel:function(){}};
 }});
 var code='OK';try{await h.promise;}catch(e){code=e.code||'ERROR';}
 assert.equal(code,expected);assert(requests>=1,'requests '+requests);
 var rows=log.create({dir:dir}).entries().reverse().map(function(x){return x.code;});
 ['PLAYER_STS_none','PLAYER_ERRORSCREEN_'+(payload.playabilityStatus.errorScreen?'1':'0')].forEach(function(c){assert(rows.indexOf(c)>=0,c);});assert(rows.some(function(c){return c.indexOf('PLAYER_VISITOR_')===0;}),'visitor trace');
 assert(rows.some(function(c){return c.indexOf('PLAYER_REASON_TEXT_')===0;}));
 assert(rows.some(function(c){return c.indexOf('FORMATS_SUPPLIED_')===0;}));
 assert(rows.indexOf('UNCLASSIFIED')===-1);assert(!/example_test|abc123secret|googlevideo/i.test(rows.join(' ')));
 console.log('OFFLINE '+label+': '+rows.join(' | ')+' | FINAL='+code);
 return rows;
}
(async function(){
 try{
  var normal=await run('normal',base,'OK');assert(normal.indexOf('FORMATS_SUPPLIED_2_CLEAR_2')>=0);
  var denial=await run('denial',{playabilityStatus:{status:'UNPLAYABLE',reason:'Playback unavailable. More at https://example.test/secret?token=abc123secret',errorScreen:{}}},'tubehaus-playback-denied-unplayable');
  assert(denial.indexOf('PLAYER_REASON_TEXT_Playback_unavailable_More_at_REDACTED')>=0);
  var cipher=await run('ciphered',Object.assign({},base,{streamingData:{adaptiveFormats:[{signatureCipher:'opaque'}]}}),'tubehaus-format-ciphered-only');
  assert(cipher.indexOf('FORMATS_CIPHERED_1')>=0);
  await run('private',Object.assign({},base,{playabilityStatus:{status:'UNPLAYABLE',reason:'This is a private video'}}),'tubehaus-playback-denied-private');
  await run('age',Object.assign({},base,{playabilityStatus:{status:'LOGIN_REQUIRED',reason:'Age verification required'}}),'tubehaus-playback-denied-age');
  var livePayload=Object.assign({},base,{videoDetails:{videoId:id,isLiveContent:true,lengthSeconds:'120'}});
  var live=await run('live',livePayload,'tubehaus-live-playback-unsupported');
  assert(live.indexOf('PLAYER_LIVE_1')>=0);assert(live.indexOf('PLAYER_AUTHORIZED')>=0);
  var opts={allowed:function(){return true;},quality:720,fetch:function(){return {promise:Promise.resolve(Buffer.from(JSON.stringify(livePayload))),cancel:function(){}};}};
  var parsed=await engine.execute('stream',[id],opts).promise;assert.strictEqual(parsed.live,true);
  try{await engine.execute('sabr',[id],opts).promise;assert.fail('SABR live unexpectedly accepted');}catch(e){assert.equal(e.code,'tubehaus-playback-denied-live');}
  assert.equal(reads,1);
  console.log('P2 OFFLINE cached core read once, fresh contexts, cipher-only distinct, direct live metadata classified; SABR refusal unchanged PASS');
 }finally{fs.readFileSync=originalRead;fs.readdirSync(dir).forEach(function(f){fs.unlinkSync(path.join(dir,f));});fs.rmdirSync(dir);}
})().catch(function(e){console.error(e);process.exitCode=1;});
