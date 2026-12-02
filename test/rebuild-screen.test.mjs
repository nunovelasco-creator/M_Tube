import {test} from 'node:test';
import assert from 'node:assert/strict';
import navigation from '../apps/tubehaus_mgu/navigation.js';
import screen from '../apps/tubehaus_mgu/screen.js';
test('V3.1 screen uses shared hit regions for search, library and power',()=>{
 const n=navigation.createNavigation(),events=[],labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 const ui=screen.createScreen({navigation:n,search:()=>events.push('search'),shutdown:()=>events.push('shutdown'),setting:k=>events.push(k),video:v=>events.push(v.id)});
 ui.draw(cv,{});assert.ok(labels.includes('MGU V3.1'));assert.ok(ui.tap(600,38));assert.deepEqual(events,['search']);
 ui.tap(80,392);assert.equal(n.current().route,'library');
 const buttons=ui.draw(cv,{});assert.ok(buttons.some(b=>b.id==='library-playlists'));ui.tap(600,487);assert.equal(n.current().route,'playlists');
 ui.draw(cv,{});ui.tap(1400,37);assert.equal(n.current().route,'library');ui.tap(1530,37);assert.deepEqual(events,['search','shutdown']);
});

test('playing video stays in Home; touch and iDrive center toggle only presentation geometry',()=>{
 const n=navigation.createNavigation(),frames=[],labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 let starts=0;const ui=screen.createScreen({navigation:n,search(){},shutdown(){},setting(){},video(){starts++;},drawVideo:(cv,r)=>frames.push({...r})});
 const item={id:'abcdefghijk',title:'Music video'},data={media:{kind:'video',state:'playing',item},favorites:[item]};
 n.open('search');ui.draw(cv,data);assert.equal(n.current().route,'home');assert.equal(ui.focus(),'video-window');assert.deepEqual(frames.at(-1),{x:246,y:135,w:768,h:432});
 ui.tap(650,300);labels.length=0;const targets=ui.draw(cv,data);assert.equal(ui.fullScreen(),true);assert.equal(targets.length,1);assert.deepEqual(frames.at(-1),{x:0,y:0,w:1600,h:600});assert.deepEqual(labels,[]);
 ui.confirm();ui.draw(cv,data);assert.equal(ui.fullScreen(),false);assert.equal(n.current().route,'home');assert.deepEqual(frames.at(-1),{x:246,y:135,w:768,h:432});
 ui.confirm();ui.draw(cv,data);assert.equal(ui.fullScreen(),true);ui.tap(1500,590);ui.draw(cv,data);assert.equal(ui.fullScreen(),false);
 assert.equal(starts,0);
 ui.confirm();ui.draw(cv,data);ui.draw(cv,{media:{state:'idle'}});assert.equal(ui.fullScreen(),false);
});

test('search and updated results preserve playing video, theme and touch targets',()=>{
 const n=navigation.createNavigation(),frames=[],selected=[],events=[],labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 const item={id:'abcdefghijk',title:'Current video'},next={id:'lmnopqrstuv',title:'Search result'};
 const media={kind:'video',state:'playing',item};
 const ui=screen.createScreen({navigation:n,search:()=>{events.push('search');n.open('search',{query:'Jazz'});},shutdown(){},setting(){},video:v=>selected.push(v.id),drawVideo:(cv,r)=>frames.push({...r})});
 ui.draw(cv,{media});ui.tap(600,37);
 const targets=ui.draw(cv,{media,query:'Jazz',items:[next]});
 assert.equal(n.current().route,'search');assert.ok(targets.some(b=>b.id==='video-window'));assert.ok(targets.some(b=>b.id==='item-'+next.id));assert.ok(targets.some(b=>b.id==='rail-library'));assert.ok(labels.includes('Resultados da pesquisa'));
 assert.deepEqual(frames.at(-1),{x:246,y:135,w:768,h:432});assert.deepEqual(selected,[]);
 ui.draw(cv,{media,query:'Jazz',items:[]});assert.deepEqual(frames.at(-1),{x:246,y:135,w:768,h:432});
 ui.draw(cv,{media,query:'Jazz',items:[next]});ui.tap(1100,155);assert.deepEqual(selected,[next.id]);assert.deepEqual(events,['search']);
});
