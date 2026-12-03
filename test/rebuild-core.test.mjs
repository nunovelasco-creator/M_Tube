import {test} from 'node:test';
import assert from 'node:assert/strict';
import nav from '../apps/tubehaus_mgu/navigation.js';
import media from '../apps/tubehaus_mgu/session.js';
const items=[{id:'abcdefghijk',title:'A'},{id:'lmnopqrstuv',title:'B'}];
test('back restores selection; Shorts not on Home; playlists in library',()=>{
 const n=nav.createNavigation();n.open('search',{query:'Jazz'});n.select(3);n.open('details',{id:items[0].id});assert.equal(n.back().selection,3);
 assert.equal(n.current().query,'Jazz');assert.equal(nav.rail.includes('search'),false);assert.ok(nav.library.includes('playlists'));
 assert.deepEqual(nav.homeRows({history:[items[0]],favorites:[items[0],{...items[1],short:true}],recommendations:[items[1]]}).map(s=>s.items.length),[1,1]);
});
function adapter(){const opened=[],stopped=[];return {opened,stopped,open:async(item,opts)=>{let finish;const done=new Promise(r=>finish=r);opened.push(item.id);return {done,position:()=>12,ownsAudioFocus:()=>true,stop:r=>{stopped.push(r);finish({reason:r});},end:()=>finish({reason:'ended'})};}};}
test('audio survives screen hide, skips and releases before next track; power closes',async()=>{
 const a=adapter(),s=media.createSession({openAudio:a.open});assert.equal(await s.play(items,items[0].id,'audio'),true);await s.hide();assert.equal(s.snapshot().state,'playing');assert.deepEqual(a.stopped,[]);
 await s.step(1);assert.deepEqual(a.opened,items.map(x=>x.id));assert.deepEqual(a.stopped,['replace']);await s.shutdown();assert.equal(s.snapshot().closed,true);assert.equal(s.snapshot().item,null);
 assert.deepEqual(a.stopped,['replace','shutdown']);
});
test('unverified native video port cannot open a surface',async()=>{
 const a=adapter();let count=0;const s=media.createSession({openAudio:a.open,nativePresentation:{verified:false,allowed:()=>true,open:()=>count++}});assert.equal(await s.play(items,items[0].id,'video'),false);assert.equal(count,0);
});
test('hide switches verified video to audio at same position',async()=>{
 const a=adapter(),v=adapter();let resume=-1;const s=media.createSession({openAudio:(i,o)=>{resume=o.position;return a.open(i,o);},nativePresentation:{verified:true,allowed:()=>true,open:v.open}});await s.play(items,items[0].id,'video');await s.hide();assert.equal(s.snapshot().kind,'audio');assert.equal(resume,12);assert.deepEqual(v.stopped,['replace']);await s.shutdown();
});
test('shutdown cancels pending open and releases any late handle',async()=>{
 let resolve,stops=0;const s=media.createSession({openAudio:()=>new Promise(r=>resolve=r)});const p=s.play(items,items[0].id,'audio');await new Promise(r=>setImmediate(r));const q=s.shutdown();resolve({done:Promise.resolve({reason:'cancelled'}),stop:()=>stops++});await p;await q;assert.equal(stops,1);assert.equal(s.snapshot().closed,true);
});

test('video rejection reports the host condition and does not open a surface',async()=>{
 const app=media.createSession({openAudio:async()=>{throw Error('unused');},nativePresentation:{
  verified:true,allowed:()=>false,reason:()=> 'video-park-signal',open:async()=>{assert.fail('forbidden surface');}
 }});
 assert.equal(await app.play([{id:'abcdefghijk',title:'Clip'}],'abcdefghijk','video',0),false);
 assert.equal(app.snapshot().error,'video-park-signal');
});
