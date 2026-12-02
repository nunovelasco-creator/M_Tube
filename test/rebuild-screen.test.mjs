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
