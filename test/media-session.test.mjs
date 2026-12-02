import {test} from 'node:test';
import assert from 'node:assert/strict';
import session from '../apps/tubehaus_mgu/media-session.js';
function setup(){const s=session.createMediaSession();s.visibility(true);s.power(true);s.audioFocus(true);return s;}
function play(s,kind){let reasons=[],permit;assert.equal(s.start(kind,p=>{permit=p;return {stop:r=>reasons.push(r)}}),true);return {reasons,permit};}
test('audio continues after leaving UI',()=>{let s=setup(),p=play(s,'audio');s.visibility(false);assert.equal(p.permit(),true);assert.deepEqual(p.reasons,[]);s.visibility(true);assert.equal(s.state().kind,'audio');});
test('video stops immediately when hidden',()=>{let s=setup(),p=play(s,'video');s.visibility(false);assert.equal(p.permit(),false);assert.deepEqual(p.reasons,['hidden']);});
test('shutdown stops background audio once',()=>{let s=setup(),p=play(s,'audio');s.visibility(false);s.close();s.close();assert.deepEqual(p.reasons,['shutdown']);assert.equal(p.permit(),false);});
test('sleep and unknown power revoke audio',()=>{let s=setup(),p=play(s,'audio');s.power(null);assert.deepEqual(p.reasons,['power']);assert.equal(p.permit(),false);});
test('loss of BMW audio focus stops audio',()=>{let s=setup(),p=play(s,'audio');s.audioFocus(false);assert.deepEqual(p.reasons,['focus-lost']);});
test('global stop prevents restarting until released',()=>{let s=setup(),p=play(s,'audio');s.globalStop(true);assert.deepEqual(p.reasons,['global-stop']);assert.throws(()=>s.start('audio',()=>{}));s.globalStop(false);assert.equal(s.state().kind,null);});
test('hidden app cannot start a new session',()=>{let s=setup();s.visibility(false);assert.throws(()=>s.start('audio',()=>{}));});
test('unknown initial state fails closed',()=>{const s=session.createMediaSession();s.visibility(true);assert.throws(()=>s.start('audio',()=>{}));});
test('reopening never restarts audio automatically',()=>{let s=setup(),p=play(s,'audio');s.close();s.reopen();assert.equal(s.state().kind,null);assert.equal(p.permit(),false);});
