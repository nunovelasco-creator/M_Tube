'use strict';
// Four explicit modes; no automatic identity switching after a provider denial.
const modes=['auto','bube','tubehaus-direct','tubehaus-server'];
var provider=require('./tubehaus-provider');
function external(){return provider.create(require('./tubehaus-external'));}
function direct(sabr){var backend=require('./tubehaus-direct-engine');return provider.create({search:backend.search,start:sabr?require('./sabr-direct-live').start:backend.start});}
function normalize(v){return v==='current'?'bube':v==='local-direct'?'bube':modes.indexOf(v)>=0?v:'auto';}
// Automatic uses the qualified existing engine until the new modes are qualified.
function route(v){v=normalize(v);return v==='auto'?'bube':v;}
function resolve(id,kind,o,p){const mode=route(p.streamEngine),opts=Object.assign({},o,{language:p.language,region:p.region,server:p.tubehausServer,sabrTransport:p.sabrTransport==='on',diskMB:Number(p.sabrDiskMB)||512,startupSeconds:Number(p.sabrStartupSeconds)||4,maxQuality:p.tubehausMaxQuality,audioQuality:p.tubehausAudioQuality,codec:p.tubehausCodec});return mode==='tubehaus-direct'?direct(opts.sabrTransport).resolve(id,kind,opts):mode==='tubehaus-server'?external().resolve(id,kind,opts):require('./player-source').start(id,kind,opts);}
function search(q,allowed,p){const mode=route(p.streamEngine),o={allowed,language:p.language,region:p.region,server:p.tubehausServer};return mode==='tubehaus-direct'?direct(false).search(q,o):mode==='tubehaus-server'?external().search(q,o):require('./public-media').search(q,allowed,undefined,p.language,p.region);}
module.exports={modes,normalize,route,resolve,search};
