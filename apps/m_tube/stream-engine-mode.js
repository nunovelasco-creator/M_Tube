'use strict';
// Four explicit modes; no automatic identity switching after a provider denial.
const modes=['auto','bube','tubehaus-direct','tubehaus-server'];
function normalize(v){return v==='current'?'bube':v==='local-direct'?'tubehaus-direct':modes.indexOf(v)>=0?v:'auto';}
// Automatic uses the qualified existing engine until the new modes are qualified.
function route(v){v=normalize(v);return v==='auto'?'bube':v;}
module.exports={modes,normalize,route};
