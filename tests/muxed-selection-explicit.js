'use strict';
const assert=require('assert'),engine=require('../dist/m_tube/source/javascript/bube-installed-engine');
const good={duration:120,muxed:true,muxedTrial:true};
assert.equal(engine.muxedTrialReason(good),null);
assert.equal(engine.muxedTrialReason({...good,duration:181}),'MUXED_DURATION_LIMIT');
assert.equal(engine.muxedTrialReason({...good,muxed:false}),'MUXED_FORMAT_UNAVAILABLE');
assert.equal(engine.muxedTrialReason({...good,muxedTrial:false}),'MUXED_FORMAT_UNAVAILABLE');
console.log('Strict combined mode distinguishes duration and format errors without separate audio fallback.');
