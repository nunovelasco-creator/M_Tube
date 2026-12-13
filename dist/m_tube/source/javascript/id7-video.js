'use strict';
// Bridge between native foreground display ownership and the M_Tube player.
// Display ownership is a graphics contract, not evidence of parked state.
const yt=require('./youtube-av');
function create(o){
 const policy=o.displayPort||o.oemSurface;
 const verified=!!(policy&&policy.verified===true&&typeof policy.canPresentVideo==='function');
 function reason(expected){
  if(!verified)return 'video-native-unavailable';
  try{
   if(o.visible()!==true||policy.canPresentVideo()!==true)return 'video-display-revoked';
   const g=o.renderer();
   if((expected&&g!==expected)||!g||g.ready!==true||g.native!==true||g.onScreen!==true||g.front!==true||!g.info||
      g.info.frontGate!==true||g.info.video!==true||typeof g.dropVideo!=='function')return 'video-renderer-unavailable';
   if(o.audioAllowed()!==true)return 'audio-route-unavailable';
   if(o.bubeEngine&&typeof o.bubeEngine.available==='function'&&!o.bubeEngine.available())return 'bube-runtime-unavailable';
   return '';
  }catch(e){return 'video-display-revoked';}
 }
 function allowed(){return reason()==='';}
 function open(item,opts){
  const g=o.renderer();
  function sessionReason(){
   try{
    if(opts.allowed()!==true)return 'video-display-revoked';
    return reason(g);
   }catch(e){return 'video-display-revoked';}
  }
  const blocked=g?sessionReason():reason()||'video-renderer-unavailable';
  if(blocked)throw Error(blocked);
  if(o.bubeEngine&&o.bubeEngine.audioMode==='oap-file'){
   const dedicated=typeof o.tubehausEngine==='function'?o.tubehausEngine():null;
   const spec={
   id:item.id,engine:o.bubeEngine,presentationVerified:verified,allowed:()=>sessionReason()==='',
   audioAllowed:()=>typeof opts.sessionAllowed==='function'&&opts.sessionAllowed()===true&&o.audioAllowed()===true,
   position:opts.position,quality:opts.quality,videoCacheFrames:opts.videoCacheFrames,preferMuxed:opts.preferMuxed===true,preparedSource:opts.preparedSource,record:o.record,redraw:o.redraw,drop:id=>g.dropVideo(id),
   openAudio:q=>o.openTrackAudio(item,q),onPictureRetired:opts.onPictureRetired,log:o.log};
   if(dedicated){if(!dedicated.available())throw Error('tubehaus-player-unavailable');const p=typeof dedicated.player==='function'?dedicated.player():require('./tubehaus-adaptive-player');return p.start({spec,engine:dedicated});}
   return require('./progressive-playback').start({spec,progressive:o.progressiveEngine,fallback:o.bubeEngine});
  }
  if(o.bubeEngine)return require('./bube-session').start({
   id:item.id,engine:o.bubeEngine,presentationVerified:verified,allowed:()=>sessionReason()==='',
   audioAllowed:()=>typeof opts.sessionAllowed==='function'&&opts.sessionAllowed()===true&&o.audioAllowed()===true,
   position:opts.position,quality:opts.quality,metadata:typeof o.nativeMetadata==='function'?o.nativeMetadata(item):{title:item.title,artist:item.author},
   record:o.record,redraw:o.redraw,drop:id=>g.dropVideo(id),onPictureRetired:opts.onPictureRetired,log:o.log});
  const browser=o.browser;
  if(browser&&browser.verified===true&&typeof browser.source==='function')return require('./browser-session').start({
   presentationVerified:verified,allowed:()=>sessionReason()==='',continueAudioOnHide:typeof opts.sessionAllowed==='function',onPictureRetired:opts.onPictureRetired,audioAllowed:()=>typeof opts.sessionAllowed==='function'&&opts.sessionAllowed()===true&&o.audioAllowed()===true,
   binary:browser.binary,installedRuntime:browser.installedRuntime===true,ffmpeg:browser.ffmpeg||require('./resolver').dependencies(o.resolverOptions).ffmpeg,audioPort:browser.audioPort,source:permit=>browser.source(item,permit,opts.quality),width:browser.width,height:browser.height,
   root:o.root(),shmRoot:o.shmRoot,record:o.record,redraw:o.redraw,dropVideo:id=>g.dropVideo(id),metadata:typeof o.nativeMetadata==='function'?o.nativeMetadata(item):{title:item.title,artist:item.author},diagnostic:browser.diagnostic,transport:browser.transport,log:o.log});
  return yt.start(item.id,{presentationVerified:verified,allowed:()=>sessionReason()==='',blockedReason:sessionReason,continueAudioOnHide:typeof opts.sessionAllowed==='function',onPictureRetired:opts.onPictureRetired,
   audioAllowed:()=>typeof opts.sessionAllowed==='function'&&opts.sessionAllowed()===true&&o.audioAllowed()===true,
   root:o.root(),source:o.source,shmRoot:o.shmRoot,resolverOptions:o.resolverOptions,transport:o.transport,
   record:o.record,redraw:o.redraw,dropVideo:id=>g.dropVideo(id),log:o.log,quality:opts.quality!==undefined?opts.quality:o.quality&&o.quality(),
   nativeMetadata:typeof o.nativeMetadata==='function'?o.nativeMetadata(item):{title:item.title,artist:item.author},openAudio:q=>o.openAudio(q)});
 }
 return {verified:verified,allowed:allowed,reason:reason,open:open};
}
module.exports={create:create};
