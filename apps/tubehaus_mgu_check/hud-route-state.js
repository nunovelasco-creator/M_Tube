'use strict';
// Conservative normalization of a coherent, fresh, verified platform snapshot.
// Not a platform connection, and never authorizes or reserves a render target.
function routeState(snapshot){
 if(!snapshot||snapshot.fresh!==true)return 'unknown';
 const {guidance,provider,carPlay,androidAuto}=snapshot;
 if(guidance==='ACTIVE'||guidance===2||carPlay===true||androidAuto===true||
    ['CAR_PLAY','ANDROID_AUTO','CAR_LIFE','OTHER'].includes(provider))return 'guiding';
 if(guidance==='INACTIVE'&&(provider==='NONE'||provider===0)&&carPlay===false&&androidAuto===false)return 'free';
 return 'unknown';
}
module.exports={routeState};
