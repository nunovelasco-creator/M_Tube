'use strict';
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
var engine=require('../apps/m_tube/tubehaus-direct-engine'),log=require('../apps/m_tube/technical-log');
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-p1-')),id='DemoVideo01';
var a={url:'https://r1.googlevideo.com/videoplayback?itag=140',mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000000',bitrate:128000};
var v={url:'https://r1.googlevideo.com/videoplayback?itag=136',mimeType:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000};
var base={videoDetails:{videoId:id,lengthSeconds:'120'},playabilityStatus:{status:'OK'},streamingData:{adaptiveFormats:[a,v]}};
async function run(label,payload,expected){
 var journal=log.create({dir:dir});journal.clear();var requests=0;
 var h=engine.start(id,'av',{allowed:function(){return true;},quality:720,log:function(s,c,l){journal.add(s,c,l);},fetch:function(q){
  requests++;var body=JSON.parse(q.body);assert(!body.context.client.visitorData);assert(!('contentCheckOk' in body));assert(!('racyCheckOk' in body));
  return {promise:Promise.resolve(Buffer.from(JSON.stringify(payload))),cancel:function(){}};
 }});
 var code='OK';try{await h.promise;}catch(e){code=e.code||'ERROR';}
 assert.equal(code,expected);assert.equal(requests,1);
 var rows=log.create({dir:dir}).entries().reverse().map(function(x){return x.code;});
 ['PLAYER_VISITOR_0','PLAYER_STS_none','PLAYER_ERRORSCREEN_'+(payload.playabilityStatus.errorScreen?'1':'0')].forEach(function(c){assert(rows.indexOf(c)>=0,c);});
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
  var cipher=await run('ciphered',Object.assign({},base,{streamingData:{adaptiveFormats:[{signatureCipher:'opaque'}]}}),'tubehaus-format-unavailable');
  assert(cipher.indexOf('FORMATS_CIPHERED_1')>=0);
  await run('private',Object.assign({},base,{playabilityStatus:{status:'UNPLAYABLE',reason:'This is a private video'}}),'tubehaus-playback-denied-private');
  await run('age',Object.assign({},base,{playabilityStatus:{status:'LOGIN_REQUIRED',reason:'Age verification required'}}),'tubehaus-playback-denied-age');
  await run('live',Object.assign({},base,{videoDetails:{videoId:id,isLive:true,lengthSeconds:'120'}}),'tubehaus-playback-denied-live');
  console.log('P1 OFFLINE instrumentation and unchanged authorization PASS');
 }finally{fs.readdirSync(dir).forEach(function(f){fs.unlinkSync(path.join(dir,f));});fs.rmdirSync(dir);}
})().catch(function(e){console.error(e);process.exitCode=1;});
