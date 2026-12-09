'use strict';
const fs=require('fs'),path=require('path'),model=require('./settings-model');
function createSettings(o){
 const io=o.fs||fs,file=path.join(o.dir,'preferences-v3.json');let data=model.values(null);
 try{if(io.statSync(file).size<=32768)data=model.values(require('./kombi-shade').migrate(JSON.parse(io.readFileSync(file,'utf8'))));}catch(e){if(e.code!=='ENOENT'&&o.error)o.error(e);}
 function setMany(values){const keys=Object.keys(values);if(!keys.length||keys.some(key=>!model.valid(key,values[key])||!model.available(key,o.capabilities)))return false;
  const next=Object.assign({},data,values);
  const tmp=file+'.new';try{io.writeFileSync(tmp,JSON.stringify(next)+'\n',{mode:0o600});io.renameSync(tmp,file);}catch(e){try{io.unlinkSync(tmp);}catch(x){}if(o.error)o.error(e);return false;}
  data=next;if(o.change)o.change(snapshot());return true;
 }
 function set(key,value){if(/^hudMedia(?:X|Y|Diagonal)$/.test(key)&&['step+','step-'].includes(value)){const editor=require('./hud-position-editor'),r=editor.rect(data),d=value==='step+'?5:-5;return setMany(editor.coordinates(data,r.x+(key==='hudMediaY'?0:d),r.y+(key==='hudMediaX'?0:d)));}if(/^kombiShade(?:X|Y|Diagonal)$/.test(key)&&['step+','step-'].includes(value)){const editor=require('./kombi-shade-editor'),r=editor.rect(data),d=value==='step+'?5:-5;return setMany(editor.coordinates(data,r.x+(key==='kombiShadeY'?0:d),r.y+(key==='kombiShadeX'?0:d)));}if(['kombiShadeWidth','kombiShadeHeight'].includes(key)&&model.valid(key,value))return setMany(require('./kombi-shade-editor').resizeAxis(data,key,value));if(['kombiShadeX','kombiShadeY','kombiShadeDiagonal'].includes(key))return setMany({[key]:value,kombiShadePositionX:'auto',kombiShadePositionY:'auto'});const clear=key==='hudMediaX'?'hudPositionX':key==='hudMediaY'?'hudPositionY':null;return setMany(clear?{[key]:value,[clear]:'auto'}:{[key]:value});}
 function snapshot(){return Object.assign({},data);}
 function cycle(key){const r=model.find(key);if(!r||!r[3])return false;return set(key,r[3][(r[3].indexOf(data[key])+(['hudMediaX','hudMediaY','kombiShadeX','kombiShadeY','kombiShadeDiagonal'].includes(key)?5:1))%r[3].length]);}
 return {get:key=>data[key],snapshot:snapshot,set:set,setMany:setMany,cycle:cycle};
}
module.exports={createSettings:createSettings};
