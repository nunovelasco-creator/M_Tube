'use strict';
// A video timeline follows the actual audio clock, not the wall clock.
// This module is independent of the display and never grants video presentation.
function createTimeline(o){
 if(!o||!Number.isFinite(o.fps)||o.fps<1||o.fps>30||!Number.isInteger(o.frameCount)||o.frameCount<1||typeof o.position!=='function'||typeof o.readFrame!=='function'||typeof o.present!=='function'||typeof o.blank!=='function'||typeof o.allowed!=='function')throw Error('Invalid video timeline');
 let index=-1,closed=false,shown=false;
 function blank(){if(shown){shown=false;o.blank();}index=-1;}
 function stop(){if(closed)return;closed=true;blank();}
 function tick(){
  if(closed)return false;
  try{
   if(o.allowed()!==true){stop();return false;}
   const sec=o.position();
   if(!Number.isFinite(sec)||sec<0){blank();return false;}
   const next=Math.floor(sec*o.fps+1e-7);
   if(next<0||next>=o.frameCount){blank();return false;}
   if(index===next&&shown)return true;
   const pixels=o.readFrame(next);
   if(o.allowed()!==true){stop();return false;}
   if(o.present(pixels,next)!==true){blank();return false;}
   shown=true;index=next;return true;
  }catch(e){stop();return false;}
 }
 return {tick:tick,stop:stop,current:()=>index};
}
module.exports={createTimeline:createTimeline};
