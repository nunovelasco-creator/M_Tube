'use strict';
// Capture the exact published V1.6.1 UI; no vehicle or live source involved.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]),base=path.join(root,'apps/m_tube');
const {Canvas}=require(path.join(root,'kit/runtime/canvas'));
const model=require(path.join(base,'settings-model')),navigation=require(path.join(base,'navigation'));
fs.mkdirSync(out,{recursive:true});
for(const lang of ['en','pt-PT']){
 const nav=navigation.createNavigation(),images=new Map(),record={imageById:images,setImage(id,w,h,d){assert(w<=1024&&h<=1024);images.set(id,{w,h,d});}};
 const prefs=model.values({theme:'carbon',backgroundStyle:'m-dashboard',language:lang});
 const data={prefs,capabilities:{audioProbe:true,region:true,videoQuality:true,clusterMedia:true,googleAccount:false,mguDiagnostics:true,audioRoutes:true},media:{state:'idle'},logs:[],items:[]};
 const ui=require(path.join(base,'screen')).createScreen({navigation:nav,language:()=>lang,record,dropImage:id=>images.delete(id),search(){},shutdown(){},option(){},inspectAudio(){},clearLogs(){},resetSidebar(){}});
 function frame(name){
   const cv=new Canvas(1600,600);
   cv.own=true;cv.extra=80;cv.place={immersive:true};
   cv.image=(id,x,y,w,h)=>{const a=images.get(id);if(a)cv.drawImage(a.d,a.w,a.h,x,y,w,h);};
   const targets=ui.draw(cv,data);assert(targets.length);
   fs.writeFileSync(path.join(out,name+'-'+lang+'.png'),cv.png());
   return targets;
 }
 nav.open('settings');const t=frame('settings-v161');
 const cats=t.filter(x=>x.id.startsWith('settings-'));
 assert.equal(cats.length,11);assert(!cats.some(x=>x.id==='settings-google'));
 assert(!t.some(x=>x.id.startsWith('option-')||x.id.startsWith('categories-')));
 assert(ui.activate('settings-quality'));assert(frame('quality-v161').some(x=>x.id==='option-videoCacheFrames'));
 assert(ui.activate('back'));frame('settings-v161');
 assert(ui.activate('settings-display'));assert(frame('display-v161').some(x=>x.id==='option-mediaPalette'));
 assert(ui.activate('option-mediaPalette'));frame('palette-v161');
 ui.close();
}
console.log('Exact V1.6.1 settings screens rendered in English and Portuguese.');
