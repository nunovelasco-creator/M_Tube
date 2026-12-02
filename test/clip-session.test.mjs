import {test} from 'node:test';
import assert from 'node:assert/strict';
import clip from '../apps/tubehaus_mgu/clip-session.js';
test('video frame is selected by confirmed audio clock',()=>{const t=[0,100,200,300];for(const [ms,i] of [[0,0],[99,0],[100,1],[259,2],[301,3],[551,-1],[-1,-1],[NaN,-1]])assert.equal(clip.frameIndex(t,ms),i);});
test('clip cannot start without both independent authorizations',()=>{assert.throws(()=>clip.startClip({videoAllowed:()=>false,audioAllowed:()=>true}),/not authorized/);assert.throws(()=>clip.startClip({videoAllowed:()=>true,audioAllowed:()=>false}),/not authorized/);});
