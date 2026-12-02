import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Session} from '../src/session.mjs';
const setup=()=>{let now=0;return {s:new Session({clock:()=>now}),advance:ms=>now+=ms}};
test('unknown state blocks playback',()=>{const {s}=setup();assert.throws(()=>s.start());});
test('verified parked permits simulated session',()=>{const {s}=setup();s.observe('parked');assert.equal(s.start().aborted,false);assert.equal(s.active,true);});
for(const state of ['moving','sleep','unknown','invalid']) test(`${state} aborts session`,()=>{const {s}=setup();s.observe('parked');const signal=s.start();s.observe(state);assert.equal(signal.aborted,true);assert.equal(s.active,false);assert.throws(()=>s.start());});
test('stale state aborts on tick',()=>{const {s,advance}=setup();s.observe('parked');const signal=s.start();advance(1001);s.tick();assert.equal(signal.aborted,true);assert.throws(()=>s.start());});
test('manual stop and restart cancel old sessions',()=>{const {s}=setup();s.observe('parked');const a=s.start();const b=s.start();assert.equal(a.aborted,true);s.stop();assert.equal(b.aborted,true);});
