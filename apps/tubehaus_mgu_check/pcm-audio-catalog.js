'use strict';
// Match the names used by real ID7 AudioManager catalogs, not fixed IDs.
function source(x){return !!(x&&typeof x.name==='string'&&/^carlife.?media$/i.test(x.name));}
function sink(x){return !!(x&&typeof x.name==='string'&&/^mediasink.?front$/i.test(x.name));}
function rows(v){if(Array.isArray(v))return v;if(v&&typeof v==='object')for(const k of Object.keys(v))if(Array.isArray(v[k]))return v[k];throw Error('AudioManager reply invalid');}
async function connections(am,call){
 if(am&&typeof am.getValue==='function')try{return rows(await am.getValue('listOfMainConnections',1000));}catch(e){}
 return rows(await call('getListMainConnections'));
}
module.exports={source:source,sink:sink,rows:rows,connections:connections};
