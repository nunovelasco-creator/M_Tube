import {test} from 'node:test';
import assert from 'node:assert/strict';
import policy from '../apps/tubehaus_mgu/audio-policy.js';
test('known named power state only',()=>{assert.equal(policy.awake('"FULL_ON_USER_ON"'),true);assert.equal(policy.awake('{"powerStateDetailed":"FULL_ON_USER_ON"}'),true);for(const v of [null,'null','99','"99"','"SLEEP"','{"state":"FULL_ON_USER_ON"}','{"powerStateDetailed":"FULL_ON_USER_ON","other":true}'])assert.equal(policy.awake(v),false);});
