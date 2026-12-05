'use strict';
// Optional media input only. Never used to authorize playback or to control another source.
function createWheel(o){
 let pressed=null,armed=false;
 function reset(){pressed=null;armed=false;}
 function event(v){
  const n=v&&typeof v==='object'?v.operationPushButtonAudioAutomaticTuningSteeringWheel:v;
  if(n===3||n==='SIGNAL_UNBEFUELLT')return;
  const dir=n===1||n==='SUCHLAUF_ABWAERTS_MENUE_SKIP_LINKS'?-1:n===2||n==='SUCHLAUF_AUFWAERTS_MENUE_SKIP_RECHTS'?1:0;
  // A fresh release is needed before accepting a press, including after connecting.
  if(n===0||n==='NICHT_BETAETIGT'||n==='NICHT_GEDRUECKT'||n==='KEINE_BETAETIGUNG'){
   const d=pressed;pressed=null;armed=true;
   if(d&&o.owns()===true)o.step(d);
   return;
  }
  if(!dir){reset();return;}
  if(!armed||o.owns()!==true){pressed=null;return;}
  if(!pressed)pressed=dir;
 }
 return {event:event,reset:reset};
}
module.exports={createWheel:createWheel};
