'use strict';
// Pure decisions only. Video follows the audio clock; never changes audio rate.
function sync(audioMs,videoMs){if(!Number.isFinite(audioMs)||!Number.isFinite(videoMs))return {action:'wait',deltaMs:null};var d=videoMs-audioMs;return {action:d>80?'hold':d< -150?'drop-late':'render',deltaMs:d};}
function adaptive(o){o=o||{};var last=-Infinity,goodSince=null,badSince=null,cooldown=o.cooldownMs||30000;
 return function(input){var now=input.now,levels=input.variants.filter(function(x){return Number.isFinite(x)&&x>0;}).sort(function(a,b){return a-b;});var i=levels.indexOf(input.current);
  if(!Number.isFinite(now)||!Number.isFinite(input.bufferSeconds)||i<0)return null;
  if(input.bufferSeconds<3){goodSince=null;if(badSince===null)badSince=now;if(i>0&&now-badSince>=2000&&now-last>=cooldown){last=now;badSince=null;return levels[i-1];}}
  else if(input.bufferSeconds>=20){badSince=null;if(goodSince===null)goodSince=now;if(i<levels.length-1&&now-goodSince>=45000&&now-last>=cooldown){last=now;goodSince=null;return levels[i+1];}}
  else{goodSince=null;badSince=null;}return null;};
}
function recovery(code,attempt,allowed){if(allowed!==true||!Number.isInteger(attempt)||attempt<0||attempt>=3)return null;
 if(['NETWORK_TIMEOUT','NETWORK_DISCONNECTED','NETWORK_RESET'].indexOf(code)<0)return null;
 return Math.min(8000,1000*Math.pow(2,attempt));}
module.exports={sync:sync,adaptive:adaptive,recovery:recovery};
