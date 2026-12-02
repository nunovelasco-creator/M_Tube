'use strict';
// UI layout only; never authorizes or presents video.
function createPlayerView(){
 let mode='library';
 function set(v){if(['library','details','fullscreen','player','audio'].indexOf(v)<0)throw Error('Unknown view');mode=v;return mode;}
 function cycle(){return set(mode==='library'?'details':mode==='details'?'fullscreen':'library');}
 return {get:()=>mode,set:set,cycle:cycle,restore:()=>set('fullscreen'),window:()=>set('player'),closeVideo:()=>set('audio'),hide:()=>set('library')};
}
module.exports={createPlayerView:createPlayerView};
