'use strict';
// M_Tube mapping for the published Bube ytplay 0.1.16 status protocol.
// This module neither launches nor controls a service. The actual engine
// must be independently qualified for audio ownership and renderer safety.
function status(s,id){
 if(!s||s.ok===false||s.id!==id)return null;
 if(!['idle','resolving','buffering','playing','paused','stalled','ended','error'].includes(s.state))return null;
 const position=Number.isFinite(s.pos)&&s.pos>=0?s.pos:null;
 const duration=Number.isFinite(s.dur)&&s.dur>0?s.dur:null;
 const audio=s.audio==='playing',terminal=s.state==='ended'||s.state==='error';
 return {state:s.state,position:position===null?null:duration===null?position:Math.min(position,duration),
  duration:duration,hasAudio:audio,terminal:terminal,
  cache:Number.isFinite(s.buffered)&&s.buffered>=0&&Number.isFinite(s.fps)&&s.fps>0?{kind:'video',loaded:Math.min(Number.isFinite(s.cacheFrames)&&s.cacheFrames>=12&&s.cacheFrames<=48?s.cacheFrames:12,Math.max(0,Math.round(s.buffered*s.fps))),capacity:Number.isFinite(s.cacheFrames)&&s.cacheFrames>=12&&s.cacheFrames<=48?s.cacheFrames:12}:null,
  pictureReady:s.state==='playing'&&Number.isInteger(s.frames)&&s.frames>0};
}
function create(id){
 if(typeof id!=='string'||!/^[-_A-Za-z0-9]{11}$/.test(id))throw Error('invalid media id');
 let current=null;
 return {update:s=>{current=status(s,id);return current;},position:()=>current&&current.position,duration:()=>current&&current.duration,
  // Transport status alone is not proof of actual BMW audio ownership.
  hasAudio:()=>!!(current&&current.hasAudio),clear:()=>{current=null;}};
}
module.exports={status:status,create:create};
