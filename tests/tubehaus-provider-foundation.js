'use strict';
var assert=require('assert'),events=require('events'),stream=require('stream'),zlib=require('zlib');
var host=require('../apps/m_tube/tubehaus-host'),provider=require('../apps/m_tube/tubehaus-provider'),modes=require('../apps/m_tube/stream-engine-mode');
var origin='https://tube.example:8443',id='DemoVideo01',calls=[],destroyed=0;
function reply(status,body,encoding){
 return {get:function(opts,cb){
  calls.push(opts);var request=new events.EventEmitter();request.destroy=function(){destroyed++;};
  setImmediate(function(){var r=new stream.PassThrough(),aborted=false,oldDestroy=r.destroy;r.destroy=function(){aborted=true;return oldDestroy.apply(r,arguments);};r.statusCode=status;r.headers={'content-type':'application/json','content-encoding':encoding||'identity','content-length':String(body.length)};if(status===302)r.headers.location='https://outside.example/redirect';cb(r);if(!aborted)r.end(body);});return request;
 }};
}
function request(transport,limit){return host.request({server:origin,url:origin+'/api/p/health',allowed:function(){return true;},transport:transport,limit:limit});}
async function reject(p,code){try{await p;assert.fail('expected '+code);}catch(e){assert.equal(e.code,code);}}
(async function(){
 try{
  var body=Buffer.from('{"ok":true}'),compressed=zlib.gzipSync(body);
  assert.deepStrictEqual(await request(reply(200,compressed,'gzip')).promise,body);
  assert.deepStrictEqual(await request(reply(200,body)).promise,body);
  assert.strictEqual(calls[0].agent,calls[1].agent);
  assert.strictEqual(calls[0].rejectUnauthorized,true);
  assert.equal(calls[0].headers['Accept-Encoding'],'gzip, identity');
  var before=calls.length;await reject(request(reply(302,body)).promise,'HTTP_302');assert.equal(calls.length,before+1);console.log('FIXTURE redirect Location=https://outside.example/redirect -> HTTP_302; requests=1');
  await reject(request(reply(200,zlib.gzipSync(Buffer.alloc(4096,65)),'gzip'),1024).promise,'RESPONSE_FORMAT');
  assert.throws(function(){host.request({server:origin,url:'https://other.example/api/p/health',allowed:function(){return true;}});},/SERVER_PATH_INVALID/);
  var pending=request({get:function(){var r=new events.EventEmitter();r.destroy=function(){destroyed++;};return r;}});
  before=destroyed;pending.cancel();await reject(pending.promise,'CANCELLED');assert.equal(destroyed,before+1);
  var source={id:id,audioUrl:'fixture',availableAt:0},cancelled=0,attempts=0;
  var backend={search:function(){return {promise:Promise.resolve([]),cancel:function(){}};},start:function(){attempts++;return {promise:Promise.resolve(source),cancel:function(){cancelled++;}};}};
  var selected=provider.create(backend),h=selected.resolve(id,'audio',{allowed:function(){return true;}});
  assert.strictEqual(await h.promise,source);h.cancel();assert.equal(cancelled,1);assert.equal(attempts,1);
  assert.throws(function(){selected.details(id,{});},/tubehaus-operation-unavailable/);
  assert.deepStrictEqual(await selected.search('fixture',{}).promise,[]);
  var refusal=Object.assign(Error('provider denied'),{code:'DENIED',mediaResponse:true});
  var denied=provider.create({search:backend.search,start:function(){attempts++;return {promise:Promise.reject(refusal),cancel:function(){}};}});
  before=attempts;await reject(denied.stream(id,'av',{allowed:function(){return true;}}).promise,'DENIED');assert.equal(attempts,before+1);
  var count=0,payload={videoId:id,lengthSeconds:120,adaptiveFormats:[
   {url:'https://r1.googlevideo.com/videoplayback?itag=140',type:'audio/mp4; codecs="mp4a.40.2"',contentLength:1000000,bitrate:128000},
   {url:'https://r1.googlevideo.com/videoplayback?itag=136',type:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000}
  ]};
  var opts={allowed:function(){return true;},quality:720,fetch:function(q){count++;assert.equal(q.server,origin);return {promise:Promise.resolve(Buffer.from(JSON.stringify(payload))),cancel:function(){}};}};
  var p={streamEngine:'tubehaus-server',tubehausServer:origin,sabrTransport:'off'};
  var resolved=await modes.resolve(id,'av',opts,p).promise;assert.equal(resolved.audioUrl,payload.adaptiveFormats[0].url);assert.equal(resolved.url,payload.adaptiveFormats[1].url);assert.equal(count,1);
  payload.playabilityStatus={status:'UNPLAYABLE'};
  await reject(modes.resolve(id,'av',opts,p).promise,'tubehaus-server-playback-denied');assert.equal(count,2);
  assert.equal(modes.route('auto'),'bube');
  var direct=require('../apps/m_tube/tubehaus-direct-engine'),sabr=require('../apps/m_tube/sabr-direct-live'),original=provider.create,seen=[];
  provider.create=function(b){seen.push(b.start===direct.start?'direct':b.start===sabr.start?'sabr':'external');return original(b);};
  try{
   var d={streamEngine:'tubehaus-direct',tubehausServer:'',sabrTransport:'off'};
   var fs=require('fs'),os=require('os'),path=require('path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-audit-'));
   try{
    var journal=require('../apps/m_tube/technical-log').create({dir:dir});
    var testOpts={allowed:function(){return true;},quality:720,log:function(stage,code,level){journal.add(stage,code,level);},fetch:function(){return {promise:Promise.resolve(Buffer.from(JSON.stringify({playabilityStatus:{status:'UNPLAYABLE',reason:'Unknown fixture'}}))),cancel:function(){}};}};
    await reject(modes.resolve(id,'av',testOpts,d).promise,'tubehaus-playback-denied-unplayable');
    d.sabrTransport='on';await reject(modes.resolve(id,'av',testOpts,d).promise,'tubehaus-playback-denied-unplayable');
    assert.deepStrictEqual(seen,['direct','sabr']);console.log('FIXTURE empty server: provider selected direct and sabr, both propagate denial');
    var external=require('../apps/m_tube/tubehaus-external'),originalExternal=external.start,player=require('../apps/m_tube/player-source'),originalPlayer=player.start,autoCalls=0,externalCalls=0;
    var stub={id:id,availableAt:0};
    try{
     external.start=function(){externalCalls++;return {promise:Promise.resolve(stub),cancel:function(){}};};
     player.start=function(){autoCalls++;return {promise:Promise.resolve(stub),cancel:function(){}};};
     assert.strictEqual(await modes.resolve(id,'av',testOpts,{streamEngine:'tubehaus-server',tubehausServer:origin}).promise,stub);
     assert.deepStrictEqual(seen,['direct','sabr','external']);assert.equal(externalCalls,1);
     assert.strictEqual(await modes.resolve(id,'av',testOpts,{streamEngine:'auto',tubehausServer:''}).promise,stub);
     assert.equal(autoCalls,1);assert.equal(seen.length,3);assert.equal(externalCalls,1);
     console.log('OFFLINE B1 external: explicit external provider selected; external calls=1');
     console.log('OFFLINE B1 automatic: player-source selected; TubeHaus provider calls=0');
    }finally{external.start=originalExternal;player.start=originalPlayer;}

    var rows=journal.entries();assert(rows.some(function(x){return x.code==='PLAYER_CLIENT_VISIONOS';}));assert(rows.some(function(x){return x.code==='PLAYER_REASON_UNSPECIFIED';}));
    console.log('FIXTURE technical journal: '+JSON.stringify(rows.slice(0,5)));
   }finally{fs.readdirSync(dir).forEach(function(f){fs.unlinkSync(path.join(dir,f));});fs.rmdirSync(dir);assert(!fs.existsSync(dir));}
  }finally{provider.create=original;}
  var activeRequest=request({get:function(){var r=new events.EventEmitter();r.destroy=function(){destroyed++;};return r;}});
  before=destroyed;host.close();await reject(activeRequest.promise,'CANCELLED');assert.equal(destroyed,before+1);console.log('FIXTURE host.close: active request cancelled; journal temp directory removed');
  console.log('Node '+process.version+': authorized HTTPS pool, bounded gzip, redirect rejection, cancellation, provider contract and explicit external selection passed');
 }finally{host.close();}
})().catch(function(e){console.error(e);process.exitCode=1;});
