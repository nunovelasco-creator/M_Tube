'use strict';
// A documented cluster-render v1 layer request, NOT an OEM permission.
// The service arbitrates the physical slot. Only static media artwork/text
// are submitted, on the two known ID7 canvas geometries.
const fs=require('fs');
const MODULE='/var/opt/cluster-render/current/cluster_render_client.js';
function request(target,r,scene){
 if(!r||!scene||![r.x,r.y,r.w,r.h].every(Number.isInteger)||r.w<1||r.h<1)return false;
 if(target==='hud')return scene.w===800&&scene.h===480&&r.x>=120&&r.y>=100&&r.x+r.w<=605&&r.y+r.h<=310;
 if(target==='panel')return scene.w===1920&&scene.h===720&&r.x>=1135&&r.y>=190&&r.x+r.w<=1655&&r.y+r.h<=490;
 return false;
}
function ports(ctx,io){
 if(!ctx||!ctx.signals||typeof ctx.signals.watch!=='function')return null;
 try{(io||fs).accessSync(MODULE,fs.constants.R_OK);}catch(e){return null;}
 return {serviceProtocol:1,request:request,navigationSignals:ctx.signals};
}
module.exports={ports:ports,request:request};
