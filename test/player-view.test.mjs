import {test} from 'node:test';
import assert from 'node:assert/strict';
import view from '../apps/tubehaus_mgu/player-view.js';
test('fullscreen to audio-only and restore',()=>{const v=view.createPlayerView();v.set('fullscreen');assert.equal(v.closeVideo(),'audio');assert.equal(v.restore(),'fullscreen');});
test('view cycle excludes floating windows',()=>{const v=view.createPlayerView();assert.deepEqual([v.cycle(),v.cycle(),v.cycle()],['details','fullscreen','library']);});
test('navigation returns to library',()=>{const v=view.createPlayerView();v.closeVideo();assert.equal(v.hide(),'library');});
test('removed mini layout and unknown layouts rejected',()=>{const v=view.createPlayerView();assert.throws(()=>v.set('mini'));assert.throws(()=>v.set('invalid'));assert.equal(v.minimize,undefined);});
