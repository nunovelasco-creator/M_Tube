'use strict';
// Separate V2 metadata presentation preferences. No vehicle transport or provider.
var fs=require('fs'),path=require('path');
var fields=[
 {key:'showTitle',label:'Mostrar nome da música',type:'boolean',default:true},
 {key:'showArtist',label:'Mostrar autor',type:'boolean',default:true},
 {key:'showProgress',label:'Mostrar barra de tempo',type:'boolean',default:true},
 {key:'showTime',label:'Mostrar tempo decorrido / total',type:'boolean',default:true},
 {key:'titlePx',label:'Tamanho da letra — música',type:'number',min:12,max:64,step:1,default:36},
 {key:'artistPx',label:'Tamanho da letra — autor',type:'number',min:10,max:48,step:1,default:27},
 {key:'timePx',label:'Tamanho da letra — tempo',type:'number',min:10,max:40,step:1,default:22},
 {key:'barWidthPercent',label:'Largura da barra (%)',type:'number',min:20,max:100,step:1,default:76},
 {key:'barHeightPx',label:'Espessura da barra',type:'number',min:3,max:30,step:1,default:10},
 {key:'textMode',label:'Ajuste de texto longo',type:'select',options:['auto','ellipsis'],default:'auto'},
 {key:'minTextPercent',label:'Escala mínima do texto (%)',type:'number',min:50,max:100,step:5,default:70},
 {key:'maxTitleChars',label:'Máximo de caracteres — música',type:'number',min:10,max:160,step:1,default:70},
 {key:'maxArtistChars',label:'Máximo de caracteres — autor',type:'number',min:10,max:120,step:1,default:45}
];
function normalize(input){
 input=input&&typeof input==='object'?input:{};var out={};
 fields.forEach(function(f){var v=Object.prototype.hasOwnProperty.call(input,f.key)?input[f.key]:undefined;
  if(f.type==='boolean')out[f.key]=typeof v==='boolean'?v:f.default;
  else if(f.type==='select')out[f.key]=f.options.indexOf(v)>=0?v:f.default;
  else out[f.key]=typeof v==='number'&&Number.isFinite(v)?Math.max(f.min,Math.min(f.max,f.min+Math.round((v-f.min)/f.step)*f.step)):f.default;
 });return out;
}
function create(dir){
 if(typeof dir!=='string'||!path.isAbsolute(dir))throw Error('v2-private-directory-required');
 var file=path.join(dir,'dkombi-v2.json'),prefs=normalize();
 try{if(fs.statSync(file).size<=16384)prefs=normalize(JSON.parse(fs.readFileSync(file,'utf8')));}catch(e){}
 function save(next){
  var tmp=file+'.'+process.pid+'.'+require('crypto').randomBytes(6).toString('hex')+'.tmp';
  try{fs.writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600});fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch(ignore){}throw e;}
  prefs=next;return get();
 }
 function get(){return Object.assign({},prefs);}
 return {get:get,update:function(patch){return save(normalize(Object.assign({},prefs,patch)));},reset:function(){return save(normalize());}};
}
module.exports={fields:function(){return fields.map(function(f){return Object.assign({},f,f.options?{options:f.options.slice()}:{});});},normalize:normalize,create:create};
