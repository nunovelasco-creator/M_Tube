import {test} from 'node:test';
import assert from 'node:assert/strict';
import view from '../apps/tubehaus_mgu/player-view.js';
test('fullscreen to mini and restore',()=>{const v=view.createPlayerView();v.set('fullscreen');assert.equal(v.minimize(),'mini');assert.equal(v.restore(),'fullscreen');});
test('close video switches to audio layout',()=>{const v=view.createPlayerView();v.minimize();assert.equal(v.closeVideo(),'audio');});
test('navigation hides mini preview',()=>{const v=view.createPlayerView();v.minimize();assert.equal(v.hide(),'library');});
test('unknown layouts rejected',()=>assert.throws(()=>view.createPlayerView().set('invalid')));
