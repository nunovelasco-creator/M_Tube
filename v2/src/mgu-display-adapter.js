'use strict';
const settings=require('./dkombi-settings'),visibility=require('./display-visibility'),layout=require('./dkombi-layout');
const translations={showTitle:'Show track title',showArtist:'Show artist',showProgress:'Show progress bar',showTime:'Show elapsed / total time',titlePx:'Title font size',artistPx:'Artist font size',timePx:'Time font size',barWidthPercent:'Bar width (%)',barHeightPx:'Bar thickness',textMode:'Long text fitting',minTextPercent:'Minimum text scale (%)',maxTitleChars:'Maximum title characters',maxArtistChars:'Maximum artist characters'};
function key(k){return 'v2_'+k;}
function row(f,en){const opts=f.type==='boolean'?['on','off']:f.type==='select'?f.options.slice():Array.from({length:Math.floor((f.max-f.min)/f.step)+1},(_,i)=>String(f.min+i*f.step));return [key(f.key),f.label,en,opts,f.type==='boolean'?(f.default?'on':'off'):String(f.default),'clusterMedia'];}
function rows(){return visibility.fields().map((f,i)=>row(f,['M_Tube displays master switch','Enable DKOMBI information','Enable HUD information'][i])).concat(settings.fields().map(f=>row(f,translations[f.key])));}
function read(p,fields){const out={};fields.forEach(f=>{const v=p[key(f.key)];if(v!==undefined)out[f.key]=f.type==='boolean'?v==='on':f.type==='number'?Number(v):v;});return out;}
function allowed(p,target){return visibility.effective(read(p,visibility.fields()),target==='panel'?'dkombi':target);}
function effective(p){const a=allowed(p,'panel'),b=allowed(p,'hud');return Object.assign({},p,{clusterMediaDestination:a&&b?'both':a?'kombi':b?'hud':'off'});}
function metadata(p){return settings.normalize(read(p,settings.fields()));}
function track(p,t){if(!t)return t;const m=metadata(p);return Object.assign({},t,{v2Metadata:m,showTitle:m.showTitle,showArtist:m.showArtist,progress:m.showProgress,showTime:m.showTime});}
function draw(cv,w,h,t,coverSize,white,dim,progress){const measure=(s,n)=>typeof cv.textWidth==='function'?cv.textWidth(s,n,{literal:true}):s.length*n*.6;
 const model=layout.layout({w:w,h:h,topReserve:coverSize?Math.round(h*.09)+coverSize+3:0},t,t.v2Metadata,measure);
 model.lines.forEach(l=>cv.text(l.text,l.x,l.y+Math.floor(l.h*.78),l.fontPx,l.kind==='artist'?dim:white,{literal:true}));
 if(model.bar){const b=model.bar;progress.draw(cv,b.x,b.y,b.w,b.h,b.ratio,true,t.progressColor);}
 return model;
}
module.exports={rows,allowed,effective,metadata,track,draw};
