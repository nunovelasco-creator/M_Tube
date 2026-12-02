import {Session} from './session.mjs';
console.log('Simulation only; no connection to vehicle or video provider.');
let now=0;
const s=new Session({clock:()=>now});
for(const state of ['unknown','parked','moving','parked','sleep']) {
  s.observe(state);
  try { s.start(); console.log(state, ': simulated session allowed'); }
  catch { console.log(state, ': blocked'); }
}
s.observe('parked'); const signal=s.start(); now+=1001; s.tick();
console.log('Stale state aborts:',signal.aborted);
