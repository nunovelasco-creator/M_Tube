'use strict';
var assert=require('assert'),path=require('path'),fs=require('fs');
var engine=require(path.join(__dirname,'..','apps','m_tube','tubehaus-direct-engine.js'));
function player(step,id){
 var formats=step.cipher
  ?[{mime:'audio/mp4',codecs:'mp4a.40.2',bitrate:128000,signatureCipher:'s=abc'}]
  :[{mime:'audio/mp4',codecs:'mp4a.40.2',bitrate:128000,url:'https://x/a.m4a',contentLength:900000},
    {mime:'video/mp4',codecs:'avc1.42001E',height:360,width:640,fps:30,bitrate:400000,url:'https://x/v.mp4',contentLength:2000000}];
 return {playabilityStatus:{status:step.status,reason:step.reason||''},
  videoDetails:{videoId:id,title:'t',author:'a',lengthSeconds:'60',isLiveContent:false},
  streamingData:{adaptiveFormats:formats}};
}
function run(caseName){
 var spec=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','playback',caseName),'utf8'));
 var id='abcdefghijk',seen=[],rerolls=0,traces=[];
 function fetch(o){
  var body=o.body?JSON.parse(o.body):null,cli=body?body.context.client.clientName:'GET';
  seen.push(cli);
  if(body)assert.strictEqual(body.contentCheckOk,true,'contentCheckOk reposto');
  if(body)assert.strictEqual(body.racyCheckOk,true,'racyCheckOk reposto');
  if(body)if(body)assert.ok(o.headers['X-YouTube-Client-Name'],'cabecalho de cliente presente');
  var step=spec.steps[Math.min(seen.length-1,spec.steps.length-1)];
  return {cancel:function(){},promise:Promise.resolve(Buffer.from(JSON.stringify(player(step,id))))};
 }
 var o={allowed:function(){return true;},language:'pt-PT',region:'PT',fetch:fetch,
  visitor:function(){return Promise.resolve('VISITOR12345678');},
  reroll:function(){rerolls++;return Promise.resolve('VISITOR87654321');},
  log:function(k,c){traces.push(c);},quality:'720p',maxQuality:'720p'};
 var h=engine.execute('stream',[id],o);
 return h.promise.then(function(v){return {v:v,seen:seen,rerolls:rerolls,traces:traces,spec:spec};},
  function(e){return {e:e,seen:seen,rerolls:rerolls,traces:traces,spec:spec};});
}
var cases=fs.readdirSync(path.join(__dirname,'fixtures','playback'));
(function next(i){
 if(i>=cases.length){console.log('OK '+cases.length+' casos');return;}
 var name=cases[i];
 run(name).then(function(r){
  if(r.spec.expect==='ciphered'){
   assert.ok(r.traces.indexOf('PLAYER_CIPHERED_ONLY')>=0,name+': cifra nao classificada');
   if(r.v)assert.strictEqual(r.v.audio.length,0,name+': formato cifrado nao filtrado');
  }else if(r.spec.reroll){
   assert.ok(r.e,name+': devia falhar');
   assert.strictEqual(r.e.code,r.spec.expect,name+': codigo '+r.e.code);
   assert.ok(r.rerolls>0,name+': reroll nao pedido');
  }else if(r.spec.expect==='tubehaus-playback-denied-age'){
   assert.ok(r.e,name+': devia falhar');
   assert.strictEqual(r.e.code,'tubehaus-playback-denied-age',name+': codigo '+r.e.code);
  }else{
   
   assert.ok(r.seen.indexOf(r.spec.expect)>=0,name+': cliente nao tentado ['+r.seen.join(' -> ')+']');
   if(r.v)assert.ok(r.v.audio.length>0,name+': sem audio admitido');
  }
  console.log('PASS '+name+' ['+r.seen.join(' -> ')+']');
  next(i+1);
 }).catch(function(e){console.error('FAIL '+name+': '+e.message);process.exitCode=1;next(i+1);});
})(0);
