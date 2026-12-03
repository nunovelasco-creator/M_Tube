import {test} from 'node:test';
import assert from 'node:assert/strict';
import navigation from '../apps/tubehaus_mgu/navigation.js';
import screen from '../apps/tubehaus_mgu/screen.js';
test('V3.4.1 screen uses shared hit regions for search, library and power',()=>{
 const n=navigation.createNavigation(),events=[],labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 const ui=screen.createScreen({navigation:n,search:()=>events.push('search'),shutdown:()=>events.push('shutdown'),setting:k=>events.push(k),video:v=>events.push(v.id)});
 ui.draw(cv,{});assert.ok(labels.includes('MGU V3.4.1'));assert.ok(ui.tap(600,64));assert.deepEqual(events,['search']);
 ui.tap(80,353);assert.equal(n.current().route,'library');
 const buttons=ui.draw(cv,{});assert.ok(buttons.some(b=>b.id==='library-playlists'));ui.tap(600,430);assert.equal(n.current().route,'playlists');
 ui.draw(cv,{});ui.tap(1400,64);assert.equal(n.current().route,'library');ui.tap(1530,64);assert.deepEqual(events,['search','shutdown']);
});

test('playing video stays in Home; touch and iDrive center toggle only presentation geometry',()=>{
 const n=navigation.createNavigation(),frames=[],labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 let starts=0;const ui=screen.createScreen({navigation:n,search(){},shutdown(){},setting(){},video(){starts++;},drawVideo:(cv,r)=>frames.push({...r})});
 const item={id:'abcdefghijk',title:'Music video'},data={media:{kind:'video',state:'playing',item},favorites:[item]};
 n.open('search');ui.draw(cv,data);assert.equal(n.current().route,'home');assert.equal(ui.focus(),'video-window');assert.deepEqual(frames.at(-1),{x:246,y:146,w:768,h:347});
 ui.tap(650,300);labels.length=0;const targets=ui.draw(cv,data);assert.equal(ui.fullScreen(),true);assert.equal(targets.length,1);assert.deepEqual(frames.at(-1),{x:12,y:38,w:1576,h:482});assert.deepEqual(labels,[]);
 ui.confirm();ui.draw(cv,data);assert.equal(ui.fullScreen(),false);assert.equal(n.current().route,'home');assert.deepEqual(frames.at(-1),{x:246,y:146,w:768,h:347});
 ui.confirm();ui.draw(cv,data);assert.equal(ui.fullScreen(),true);ui.tap(1500,490);ui.draw(cv,data);assert.equal(ui.fullScreen(),false);
 assert.equal(starts,0);
 ui.confirm();ui.draw(cv,data);ui.draw(cv,{media:{state:'idle'}});assert.equal(ui.fullScreen(),false);
});

test('search and updated results preserve playing video, theme and touch targets',()=>{
 const n=navigation.createNavigation(),frames=[],selected=[],events=[],labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 const item={id:'abcdefghijk',title:'Current video'},next={id:'lmnopqrstuv',title:'Search result'};
 const media={kind:'video',state:'playing',item};
 const ui=screen.createScreen({navigation:n,search:()=>{events.push('search');n.open('search',{query:'Jazz'});},shutdown(){},setting(){},video:v=>selected.push(v.id),drawVideo:(cv,r)=>frames.push({...r})});
 ui.draw(cv,{media});ui.tap(600,64);
 const targets=ui.draw(cv,{media,query:'Jazz',items:[next]});
 assert.equal(n.current().route,'search');assert.ok(targets.some(b=>b.id==='video-window'));assert.ok(targets.some(b=>b.id==='item-'+next.id));assert.ok(targets.some(b=>b.id==='rail-library'));assert.ok(labels.includes('Resultados da pesquisa'));
 assert.deepEqual(frames.at(-1),{x:246,y:146,w:768,h:347});assert.deepEqual(selected,[]);
 ui.draw(cv,{media,query:'Jazz',items:[]});assert.deepEqual(frames.at(-1),{x:246,y:146,w:768,h:347});
 ui.draw(cv,{media,query:'Jazz',items:[next]});ui.tap(1100,175);assert.deepEqual(selected,[next.id]);assert.deepEqual(events,['search']);
});

test('Portuguese settings retain accents and never show unimplemented options',()=>{
 const n=navigation.createNavigation(),labels=[],cv={fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(s){labels.push(s);}};
 n.open('settings');const ui=screen.createScreen({navigation:n,search(){},shutdown(){},option(){},video(){}});
 const categories=ui.draw(cv,{});
 assert.ok(categories.some(b=>b.label==='Idioma e região'));
 assert.ok(!categories.some(b=>b.id==='settings-integrations'));
 ui.activate('settings-player');labels.length=0;
 const options=ui.draw(cv,{});assert.ok(labels.some(x=>x.startsWith('Reprodução automática')));
 assert.ok(!options.some(b=>b.id==='option-captions'||b.id==='settings-next'));
 assert.ok(!labels.some(x=>/Pending|Por integrar/.test(x)));
});
test('fullscreen draws in the granted compositor area, with the right exit target',()=>{
 const n=navigation.createNavigation(),frames=[],xforms=[];
 const cv={own:true,chrome:{},place:{x:80,y:0,w:1680,h:720,scale:1.04,ox:22,oy:76,full:true},xf(...a){xforms.push(a);},fillRect(){},roundRect(){},line(){},circle(){},arc(){},text(){}};
 const ui=screen.createScreen({navigation:n,search(){},shutdown(){},video(){},drawVideo:(c,r)=>frames.push(r)});
 const data={media:{kind:'video',state:'playing',item:{id:'abcdefghijk'}}};
 ui.draw(cv,data);ui.activate('video-window');ui.draw(cv,data);
 assert.equal(cv.chrome,null);assert.deepEqual(xforms,[[1,0,0],[]]);
 assert.deepEqual(frames.at(-1),{x:0,y:0,w:1680,h:720});
 assert.equal(ui.hit(20,-12),'video-fullscreen');
});
