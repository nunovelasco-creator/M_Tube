'use strict';
const assert=require('assert'),path=require('path');
(async()=>{
for(const edition of ['m_tube','m_tube_g']){
 const base=path.resolve('dist',edition,'source/javascript'),req=n=>require(path.join(base,n));
 const model=req('settings-model'),modes=req('stream-engine-mode'),direct=req('tubehaus-direct-engine'),server=req('tubehaus-external'),id='DemoVideo01';
 assert.deepStrictEqual(modes.modes,['auto','bube','tubehaus-direct','tubehaus-server']);assert.equal(modes.route('auto'),'bube');
 assert.equal(model.values({tubehausServer:'https://tube.example:8443'}).tubehausServer,'https://tube.example:8443');assert(!server.validOrigin('http://tube.example'));assert(!server.validOrigin('https://user:pass@tube.example'));assert(!server.validOrigin('https://tube.example/a'));
 const audio={url:'https://r1.googlevideo.com/videoplayback?itag=140',mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000000',bitrate:128000};
 const video={url:'https://r1.googlevideo.com/videoplayback?itag=136',mimeType:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000};
 const player={videoDetails:{videoId:id,lengthSeconds:'120'},playabilityStatus:{status:'OK'},streamingData:{adaptiveFormats:[audio,video,{...video,url:'https://r1.googlevideo.com/videoplayback?itag=135',height:480,width:854,bitrate:500000},{...video,url:'https://r1.googlevideo.com/videoplayback?itag=134',height:360,width:640,bitrate:250000}]}};
 let calls=[];
 const fetch=o=>{calls.push(o);return {promise:Promise.resolve(Buffer.from(JSON.stringify(player))),cancel(){}};};
 const h=direct.start(id,'av',{allowed:()=>true,legacy:true,fetch,quality:720});const media=await h.promise;
 assert.equal(media.url,video.url);assert.equal(media.audioUrl,audio.url);assert.equal(media.bytes,1000000);assert.deepStrictEqual(media.variants.map(v=>v.height),[360,480,720]);assert(media.variants.every(v=>v.audioUrl===audio.url&&v.duration===media.duration));assert(calls.length>=1);const payload=JSON.parse(calls[0].body);assert.equal(payload.context.client.clientName,'WEB');assert.equal(payload.contentCheckOk,true);assert.equal(payload.racyCheckOk,true);
 calls=[];await assert.rejects(direct.start(id,'audio',{allowed:()=>true,legacy:true,fetch:o=>{calls.push(o);return {promise:Promise.resolve(Buffer.from(JSON.stringify({...player,playabilityStatus:{status:'LOGIN_REQUIRED'}}))),cancel(){}};}}).promise,/tubehaus-playback-denied/);assert(calls.length>=1);
 let externalRequests=[];const o={server:'https://tube.example:8443',allowed:()=>true,fetch:q=>{externalRequests.push(q);const data=q.url.endsWith('/api/p/health')?{ok:true}:q.url.includes('/search?')?[{type:'video',videoId:id,title:'Fixture',lengthSeconds:120}]:{videoId:id,lengthSeconds:120,adaptiveFormats:[{...audio,type:audio.mimeType},{...video,type:video.mimeType}]};return {promise:Promise.resolve(Buffer.from(JSON.stringify(data))),cancel(){}};}};
 assert(await server.health(o).promise);assert.equal((await server.search('fixture',o).promise)[0].id,id);assert.equal((await server.start(id,'av',{...o,quality:720}).promise).url,video.url);assert(externalRequests.every(q=>q.url.startsWith(o.server+'/')));
 const fs=require('fs'),os=require('os'),EventEmitter=require('events'),account=req('tubehaus-server-account'),registry=req('tubehaus-server-media');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-pair-test-'));account.configure(dir);
 const token='test_user.'+(Math.floor(Date.now()/1000)+3600)+'.1.'+'a'.repeat(64),code='ABCDEFGH',origin=o.server;
 let polls=0;const pair={allowed:()=>true,fetch:q=>({promise:Promise.resolve(Buffer.from(JSON.stringify(q.url.includes('/start')?{code,path:'/api/p/auth/app?c='+code}:++polls===1?{waiting:true}:{token,user:'test_user'}))),cancel(){}})};
 assert.equal((await account.start(origin,pair)).code,code);assert.equal((await account.poll(origin,pair)).state,'waiting');assert.equal((await account.poll(origin,pair)).state,'connected');assert.equal(account.headerFor(origin+'/api/v1/search?q=x'),'Bearer '+token);assert.equal(account.headerFor('https://other.example/api/v1/search'),null);
 const proxyA='/companion/videoplayback?itag=140&host=r1.googlevideo.com',proxyV='/companion/videoplayback?itag=136&host=r1.googlevideo.com';
 const source=await server.start(id,'av',{...o,quality:720,fetch:q=>({promise:Promise.resolve(Buffer.from(JSON.stringify({videoId:id,lengthSeconds:120,adaptiveFormats:[{...audio,url:proxyA,type:audio.mimeType},{...video,url:proxyV,type:video.mimeType}]}))),cancel(){}})}).promise;
 assert.equal(source.url,origin+proxyV);assert.equal(source.audioUrl,origin+proxyA);assert(registry.admitted(source.url));assert.throws(()=>registry.register('https://other.example'+proxyV,origin));
 assert.equal(account.headerFor(source.audioUrl),'Bearer '+token);
 const received=[];const fake={get(opts,cb){received.push(opts);const req=new EventEmitter();req.destroy=()=>{};req.setTimeout=()=>{};const res=new EventEmitter();res.statusCode=302;res.headers={location:'https://r1.googlevideo.com/videoplayback?itag=140'};res.destroy=()=>{};setImmediate(()=>cb(res));return req;}};
 const redirect=req('media-redirect').wrap(fake,()=>true);await new Promise((ok,no)=>{const h=redirect.get({hostname:'tube.example',port:8443,path:proxyA,headers:{}},r=>{assert.equal(r.statusCode,302);h.destroy();ok();});h.on('error',no);});
 assert.equal(received.length,1);assert.equal(Number(received[0].port),8443);assert.equal(received[0].headers.Authorization,'Bearer '+token);
 account.clear();assert.equal(account.headerFor(source.audioUrl),null);fs.rmSync(dir,{recursive:true,force:true});
 const nav=req('navigation').createNavigation(),data={prefs:model.values(),capabilities:{audioProbe:true,region:true}},actions=[];
 const ui=req('screen').createScreen({navigation:nav,search(){},shutdown(){},option:k=>actions.push(k),setPreference:(k,v)=>{data.prefs={...data.prefs,[k]:v};}});
 const cv={fillRect(){},roundRect(){},text(){},line(){},quad(){}};nav.open('settings');ui.draw(cv,data);assert(ui.activate('settings-player'));ui.draw(cv,data);assert(ui.activate('option-streamEngine'));let targets=ui.draw(cv,data);for(const v of modes.modes)assert(targets.some(t=>t.id==='engine-'+v));assert(ui.activate('engine-tubehaus-server'));targets=ui.draw(cv,data);assert(targets.some(t=>t.id==='engine-server-address'));assert(ui.activate('engine-server-test'));assert(ui.activate('engine-server-auth'));assert.deepEqual(actions,['tubehausServerTest','tubehausServerAuth']);ui.close();
 console.log(edition+' upstream WEB player bridge, denial handling, external API and four engine options passed');
}
})().catch(e=>{console.error(e);process.exitCode=1;});
