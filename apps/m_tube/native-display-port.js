'use strict';
// A display transport contract, not a vehicle-state or parked authorization.
// Use only the existing RHMI/renderer foreground ownership. Never change BMW
// state, request exclusive ownership or force visibility.
function create(ctx){
 const ui=ctx&&ctx.ui,display=ctx&&ctx.display;
 if(!ui||!display||typeof ui.isVisible!=='function'||typeof ui.hasFocus!=='function'||typeof display.active!=='function')return null;
 function canPresentVideo(){
  try{
   const g=display.gpu;
   return ui.isVisible('MAIN')===true&&ui.hasFocus('MAIN')===true&&
    display.active('MAIN')===true&&!!g&&g.ready===true&&g.native===true&&
    g.front===true&&g.onScreen===true&&!!g.info&&g.info.frontGate===true&&
    g.info.video===true&&typeof g.dropVideo==='function';
  }catch(e){return false;}
 }
 return {verified:true,kind:'native-foreground',canPresentVideo:canPresentVideo};
}
module.exports={create:create};
