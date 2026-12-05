'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {signals}=require('../apps/tubehaus_mgu_check/app.json');
const {apps}=require('../mgu-repo.json');
const allowed=[
 ['de.bmw.infotainment.navigation.guiding.Guidance','Main_Instance',['guidanceState','guidingProvider']],
 ['de.bmw.infotainment.a4a.carplay.CarPlayManager','CarPlayManagerInst1',['projectedGuidanceActive']],
 ['de.bmw.infotainment.sdi.aap.androidautoprojectedmanager.AndroidAutoProjectedManager','AndroidAutoProjectedManagerInst1',['projectedGuidanceActive']]
];
for(const [iface,instance,fields] of allowed){
 const def=signals[iface];
 assert(def&&def._instances===instance&&typeof def._optional==='string');
 assert.deepEqual(Object.keys(def).filter(k=>!k.startsWith('_')).sort(),fields.sort());
 assert(fields.every(f=>def[f]==='rs'),'routes only support read and subscribe');
}
assert(apps.exclude.includes('tubehaus_mgu_check'));
const main=fs.readFileSync(require.resolve('../apps/tubehaus_mgu_check/main.js'),'utf8');
assert(!main.includes('navigationSignals'),'production entry does not assume a platform grant');
console.log('Route permissions: optional read/subscribe only, no route details, test app excluded from Store.');
