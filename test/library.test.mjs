import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mod from '../apps/tubehaus_mgu/library.js';
const v={id:'abcdefghijk',title:'Example',author:'Channel',authorId:'UCabcdefghijklmnopqrstuv',seconds:120};
function withLib(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-lib-'));try{fn(mod.createLibrary({dir}),dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}}
test('favorites persist and toggle',()=>withLib((l,dir)=>{assert.equal(l.toggleVideo('favorites',v),true);const n=mod.createLibrary({dir});assert.equal(n.snapshot().favorites[0].id,v.id);assert.equal(n.toggleVideo('favorites',v),false);assert.equal(mod.createLibrary({dir}).snapshot().favorites.length,0);}));
test('watch later and playlists are independent',()=>withLib(l=>{l.toggleVideo('later',v);l.createPlaylist('road','Road trip');l.togglePlaylist('road',v);assert.equal(l.snapshot().later.length,1);assert.equal(l.snapshot().playlists[1].items.length,1);assert.equal(l.snapshot().favorites.length,0);}));
test('subscriptions persist',()=>withLib((l,dir)=>{l.toggleSubscription({id:v.authorId,title:v.author});assert.equal(mod.createLibrary({dir}).snapshot().subscriptions[0].id,v.authorId);}));
test('history reflects actual supplied progress only',()=>withLib(l=>{assert.equal(l.snapshot().history.length,0);l.recordPlayback(v,25,100);l.recordPlayback(v,60,200);assert.equal(l.snapshot().history.length,1);assert.equal(l.snapshot().history[0].position,60);l.clearHistory();assert.equal(l.snapshot().history.length,0);}));
test('invalid input cannot mutate state',()=>withLib(l=>{assert.throws(()=>l.toggleVideo('favorites',{id:'bad'}));assert.equal(l.snapshot().favorites.length,0);}));
test('corrupt library preserved and writes blocked',()=>withLib((l,dir)=>{const file=path.join(dir,'library-v1.json');fs.writeFileSync(file,'bad');const n=mod.createLibrary({dir});assert.equal(n.loadError(),true);assert.throws(()=>n.toggleVideo('favorites',v));assert.equal(fs.readFileSync(file,'utf8'),'bad');}));
