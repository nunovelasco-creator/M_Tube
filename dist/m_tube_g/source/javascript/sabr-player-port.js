'use strict';
const fs=require('fs'),path=require('path');
const ROOT='/var/opt/m-tube-sabr-player/current';
function load(dir){
 dir=dir||ROOT;
 const version=JSON.parse(fs.readFileSync(path.join(dir,'version.json'),'utf8'));
 if(version.id!=='m-tube-sabr-player'||version.version!=='1.0.0'||version.abi!==1)throw Error('sabr-player-install-required');
 const p=require(path.join(dir,'player.js')),q=require(path.join(dir,'segment-queue.js'));
 if(typeof p.start!=='function'||typeof q.pump!=='function')throw Error('sabr-player-install-required');
 return {start:o=>p.start(Object.assign({},o,{startNative:require('./bube-native-clock').start})),queue:q};
}
function ready(dir){try{load(dir);return true;}catch(e){return false;}}
module.exports={load,ready,ROOT};
