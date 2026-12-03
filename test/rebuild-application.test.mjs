import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import appModel from '../apps/tubehaus_mgu/application.js';
import settings from '../apps/tubehaus_mgu/settings-store.js';
import carbon from '../apps/tubehaus_mgu/carbon-texture.js';
const a={id:'abcdefghijk',title:'Current video',seconds:120},b={id:'lmnopqrstuv',title:'Next result',seconds:180};
const cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(){},image(){}};
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-rebuild-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('application composition: search while video plays, thumbnails, background preference and shutdown',async t=>{
 const dir=fixture(t),stops=[],frames=[],loaded=[],thumbs=[];let opens=0,resolveSearch;
 const app=appModel.createApplication({dir,openAudio:async()=>{throw Error('not used');},nativePresentation:{verified:true,allowed:()=>true,open:async()=>{opens++;let end;const done=new Promise(r=>end=r);return {done,draw:(cv,r)=>frames.push({...r}),position:()=>17,stop:r=>{stops.push(r);end({reason:r});}};}},search:()=>({promise:new Promise(r=>resolveSearch=r),cancel(){}}),spell:async()=> 'Jazz',drawThumbnail:(cv,id)=>{thumbs.push(id);return true;},loadThumbnails:ids=>loaded.push(ids)});
 await app.choose(a);app.draw(cv);assert.equal(opens,1);assert.deepEqual(frames.at(-1),{x:246,y:146,w:768,h:347});
 const searching=app.search();await new Promise(r=>setImmediate(r));app.draw(cv);assert.equal(app.data().searchState,'loading');assert.equal(opens,1);assert.deepEqual(stops,[]);
 resolveSearch([b]);assert.equal(await searching,true);app.draw(cv);assert.equal(app.data().media.item.id,a.id);assert.ok(loaded.at(-1).includes(b.id));assert.ok(thumbs.includes(b.id));assert.equal(opens,1);
 assert.equal(app.setPreference('backgroundStyle','hexa'),true);assert.equal(settings.createSettings({dir}).get('backgroundStyle'),'hexa');assert.equal(app.setPreference('backgroundStyle','bad'),false);
 await app.shutdown();assert.deepEqual(stops,['shutdown']);assert.equal(app.data().media.closed,true);
});
test('five carbon materials differ; preview cache releases native images',()=>{
 const keys=carbon.styles.map(s=>s[0]).filter(k=>k!=='m-dashboard');const data=keys.map(k=>carbon.generate(96,36,k));assert.equal(new Set(data.map(b=>b.toString('base64'))).size,5);assert.ok(data.every(b=>b.length===96*36*4&&b[3]===255));
 const record={imageById:new Map(),setImage(id,w,h,data){this.imageById.set(id,{w,h,data});}},dropped=[],tex=carbon.create(record,id=>dropped.push(id));
 keys.forEach(k=>tex.preview(cv,k,0,0,320,120));assert.equal(record.imageById.size,5);tex.preview(cv,keys[0],0,0,320,120);assert.equal(record.imageById.size,5);tex.close();assert.equal(record.imageById.size,0);assert.equal(dropped.length,5);
});
test('actual audio-only command does not claim unsupported video works',async t=>{
 const dir=fixture(t);let open=0;
 const app=appModel.createApplication({dir,openAudio:async()=>{open++;let finish;return {done:new Promise(r=>finish=r),stop:r=>finish({reason:r}),ownsAudioFocus:()=>true};}});
 assert.equal(await app.choose(a),false);assert.equal(open,0);assert.equal(await app.audio(a),true);assert.equal(open,1);await app.shutdown();
});

test('approved photographic BMW M Ambient Blue is the default, with procedural fallback until packaged',async t=>{const dir=fixture(t);assert.equal(settings.createSettings({dir}).get('backgroundStyle'),'m-dashboard');assert.equal(carbon.styles.length,6);assert.equal(carbon.generate(96,36,'m-dashboard').length,96*36*4);});

test('stock App Kit Recorder image() is sufficient to draw backgrounds',()=>{const r={imageById:new Map(),setImage(id,w,h,data){this.imageById.set(id,{w,h,data});}},calls=[],texture=carbon.create(r);assert.equal(texture.preview({image(...a){calls.push(a);}},'hexa',10,20,320,120),true);assert.equal(calls.length,1);assert.deepEqual(calls[0].slice(1),[10,20,320,120]);texture.close();});

test('closing without Promise.finally releases the UI once',async t=>{
 const dir=fixture(t);let closes=0;
 const app=appModel.createApplication({dir,openAudio:async()=>{throw Error('not used');},close:()=>closes++});
 const saved=Promise.prototype.finally;
 let completion;
 try{delete Promise.prototype.finally;completion=app.shutdown();assert.equal(app.shutdown(),completion);}
 finally{Promise.prototype.finally=saved;}
 await completion;assert.equal(closes,1);assert.equal(app.data().media.closed,true);
});

test('Power closes the page, releases multimedia and allows native controls on the same instance',async t=>{
 const dir=fixture(t),stops=[];let closes=0,searches=0;
 const host=appModel.createApplication({dir,closePage:()=>{closes++;},spell:async()=>{searches++;return 'jazz';},search:async()=>[b],openAudio:async()=>{let end;return {stop:r=>{stops.push(r);end({reason:r});},done:new Promise(r=>end=r)};}});
 assert.equal(await host.audio(a),true);
 await host.powerOff();
 assert.equal(closes,1);assert.deepEqual(stops,['power']);assert.equal(host.visible(),false);
 assert.equal(host.data().media.closed,false);
 host.show();host.draw(cv);assert.equal(host.activate('search'),true);
 await new Promise(r=>setImmediate(r));assert.equal(searches,1);assert.equal(host.data().items[0].id,b.id);
 assert.equal(await host.audio(b),true);await host.shutdown();
});

test('local sound probe can be launched from About without a query and is never added to history',async t=>{
 const dir=fixture(t),items=[];let finish;
 const app=appModel.createApplication({dir,capabilities:{audioProbe:true},openAudio:async item=>{
   items.push(item);return {done:new Promise(r=>finish=r),stop:r=>finish({reason:r}),position:()=>1};
 }});
 app.draw(cv);assert.equal(app.activate('rail-settings'),true);
 app.draw(cv);assert.equal(app.activate('settings-about'),true);
 app.draw(cv);assert.equal(app.activate('option-audioProbe'),true);
 await new Promise(r=>setImmediate(r));assert.equal(items[0].localProbe,true);
 finish({reason:'ended'});await new Promise(r=>setImmediate(r));assert.deepEqual(app.data().history,[]);
 await app.shutdown();
});
