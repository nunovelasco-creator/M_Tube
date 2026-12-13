'use strict';
// M_Tube-owned overlays only. Never controls OEM instruments or HUD power.
var fs=require('fs'),path=require('path'),crypto=require('crypto');
var fields=[
 {key:'enabled',label:'Informações M_Tube no DKOMBI e HUD',type:'boolean',default:false},
 {key:'dkombiEnabled',label:'Ativar informações DKOMBI',type:'boolean',default:true},
 {key:'hudEnabled',label:'Ativar informações HUD',type:'boolean',default:true}
];
function normalize(input){input=input||{};var p={};fields.forEach(function(f){p[f.key]=typeof input[f.key]==='boolean'?input[f.key]:f.default;});return p;}
function effective(input,target){var p=normalize(input);return p.enabled&&(target==='dkombi'?p.dkombiEnabled:target==='hud'?p.hudEnabled:false);}
function createStore(dir){
 if(typeof dir!=='string'||!path.isAbsolute(dir))throw Error('v2-private-directory-required');
 var file=path.join(dir,'display-visibility-v2.json'),prefs=normalize();
 try{if(fs.statSync(file).size<=4096)prefs=normalize(JSON.parse(fs.readFileSync(file,'utf8')));}catch(e){}
 function get(){return Object.assign({},prefs);}
 function save(next){var tmp=file+'.'+process.pid+'.'+crypto.randomBytes(6).toString('hex')+'.tmp';
  try{fs.writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600});fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch(ignore){}throw e;}prefs=next;return get();}
 return {get:get,update:function(patch){return save(normalize(Object.assign({},prefs,patch)));},reset:function(){return save(normalize());}};
}
// Synchronous injected port. releaseOwned must remove ALL M_Tube layers for the
// target (including artwork, shade, progress, calibration and preview). No OEM
// signals or other apps' layers may be modified. A failure is not a success.
function controller(port){
 if(!port||typeof port.present!=='function'||typeof port.releaseOwned!=='function')throw Error('invalid-display-port');
 var targets=['dkombi','hud'],closed=false,cleared={dkombi:false,hud:false};
 function drop(t){if(cleared[t])return true;try{if(port.releaseOwned(t)!==true)return false;cleared[t]=true;return true;}catch(e){return false;}}
 function update(prefs,frames,allowed){
  var result={};frames=frames||{};
  targets.forEach(function(t){
   // Fail closed on missing/denied OEM permission, including exceptions.
   var permit=false;try{permit=typeof allowed==='function'&&allowed(t)===true;}catch(e){}
   if(closed||!effective(prefs,t)||!permit||!frames[t]){result[t]=drop(t)?'off':'release-pending';return;}
   cleared[t]=false;
   try{if(port.present(t,frames[t])===true){result[t]='shown';return;}}catch(e){}
   result[t]=drop(t)?'off':'release-pending';
  });return result;
 }
 function close(){closed=true;return update({},null,null);}
 return {update:update,close:close};
}
module.exports={fields:function(){return fields.map(function(f){return Object.assign({},f);});},normalize:normalize,effective:effective,createStore:createStore,controller:controller};
