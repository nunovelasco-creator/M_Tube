'use strict';
// Advertise codecs only after the installed FFmpeg reports a decoder.
// No changes to the shared Player 1.2.0 binary or its Bube route.
const cp=require('child_process'),resolver=require('./resolver');
let cached=null;
function probe(binary){
 const file=binary||resolver.dependencies().ffmpeg;
 if(cached&&cached.file===file)return cached.value;
 let value=['h264'];
 try{const r=cp.spawnSync(file,['-hide_banner','-decoders'],{encoding:'utf8',timeout:2500,maxBuffer:512*1024});if(r.status===0)value=fromText(r.stdout+'\n'+r.stderr);}catch(e){}
 cached={file,value};return value;
}
function fromText(s){
 const out=['h264'];
 if(/^\s*V[.A-Z]{5}\s+(?:vp9|libvpx-vp9)\s/m.test(s))out.push('vp9');
 if(/^\s*V[.A-Z]{5}\s+(?:av1|libdav1d|libaom-av1)\s/m.test(s))out.push('av1');
 return out;
}
function codec(v){return /^(av01|av1)(?:\.|$)/i.test(v)?'av1':/^(vp09|vp9)(?:\.|$)/i.test(v)?'vp9':/^(avc1|h264)(?:\.|$)/i.test(v)?'h264':null;}
function admitted(opts){
 const wanted=opts&&opts.codec||'auto',supported=opts&&Array.isArray(opts.videoCodecs)?opts.videoCodecs:probe();
 const allowed=['h264','vp9','av1'].filter(v=>supported.includes(v)&&(wanted==='auto'||wanted===v));
 if(!allowed.length)throw Error('tubehaus-codec-unavailable');
 return allowed;
}
function rank(v){return v==='h264'?0:v==='vp9'?1:2;}
module.exports={probe,fromText,codec,admitted,rank};
