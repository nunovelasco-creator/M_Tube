'use strict';
// Bounded, local-only diagnostic events. Never persist search text, media URLs,
// arbitrary errors, credentials, titles or vehicle identifiers.
const fs=require('fs'),path=require('path'),LIMIT=120;
const STAGES=['APP','SEARCH','VIDEO','AUDIO','AUDIO_SOURCE','VIDEO_SOURCE','ENGINE','DECODER','BROWSER','MGU','MUSIC_FOCUS','AUDIO_ROUTE'];
const EXACT=['START','OPEN','HANDLE_OPEN','KEYBOARD_REQUEST','KEYBOARD_START','KEYBOARD_STARTED','KEYBOARD_FAILED','ENDED','BUBE_ENGINE_SELECTED','BUBE_AUDIO_ACTIVE','BUBE_FIRST_FRAME','OAP_CLOCK_ACTIVE','BUBE_CLOCK_SYNC','MEDIA_REDIRECT','DIRECT_START','DIRECT_RESOLVED','SOURCE_WAIT','SOURCE_AVAILABLE','SOURCE_WAIT_LIMIT','DIRECT_READY','BACKGROUND_CONTINUED','PICTURE_RESTORED','FOCUS_PORT_UNVERIFIED','FOCUS_REQUESTED','FOCUS_HELD','FOCUS_DENIED','FOCUS_RELEASED','FOCUS_RELEASE_FAILED','ROUTE_SCAN_START','ROUTE_SCAN_FAILED','ROUTE_SCAN_OK','ROUTE_NO_ACTIVE','ROUTE_CATALOG_UNAVAILABLE','DEPENDENCIES_MISSING','TRANSFER_START','SOURCE_READY','AAC_READY','AAC_REMUX_START','AAC_VALIDATE_START','AAC_BOX_LAYOUT','AAC_MOVIE_LAYOUT','AAC_CHUNK_TABLE','AAC_PARAMETERS','AAC_SAMPLE_ENTRY','AAC_SAMPLE_CONFIG','AAC_EXTERNAL_REF','AAC_NOT_AUDIO','AAC_CONTAINER_REJECTED','AAC_NORMALIZE_START','AAC_NORMALIZE_DONE','OAP_OPEN_START','OAP_ROUTE_READY','OAP_CONNECTED','OAP_PLAYFILE','OAP_PLAYING','DECODER_READY','DECODER_PROCESS_ERROR','DECODER_PROCESS_EXIT','HTTP_200','AUDIO_FIRST_BYTES','AUDIO_TRANSFER_DONE','AUDIO_SLOW_TRANSFER','FIRST_FRAME','PCM_READY','PCM_SOURCE_NOT_ADVERTISED','PCM_SOURCE_AMBIGUOUS','PCM_SOURCE_UNAVAILABLE','PCM_FRONT_OCCUPIED','PCM_SOURCE_ADVERTISED','PCM_OUTPUT_UNVERIFIED','UNAVAILABLE','DIAGNOSTIC_FAILED','M_Tube player dependencies unavailable','AAC preparation failed','Video decoder unavailable','Video buffer timeout','Restricted or unsupported audio','Restricted or unsupported video','Media relay unavailable','No compatible unprotected AAC audio stream','No compatible unprotected H264/AAC stream','YouTube: autenticacao exigida','Resolver: processo falhou','Resolver: formato indisponivel','Resolver: erro JavaScript','Resolver: erro Python','Resolver: certificado TLS','Resolver: erro de ligacao proxy','Resolver: erro DNS','Resolver: tempo esgotado'];
function clean(v){
 const s=typeof v==='string'?v:'';
 if(/^ROUTE_(ANDROID_AUTO|CARPLAY|OAP|OTHER|UNKNOWN)_S[0-9]{1,5}_D[0-9]{1,5}$/.test(s)||EXACT.indexOf(s)>=0||/^RESULTS_\d{1,3}$/.test(s)||/^HTTP_[345]\d\d$/.test(s)||/^YouTube: HTTP [345]\d\d$/.test(s)||/^(PROVIDER_AUTH_REQUIRED|RESOLVER_[A-Z_]{1,28}|FORMAT_UNAVAILABLE|TLS_CERTIFICATE|JS_RUNTIME|PYTHON_RUNTIME|PROXY_CONNECTION)$/.test(s)||/^(audio|video|browser|decoder|adaptive|sabr|media|native-video|authorization|resolver|playback|hmi|bube)-[a-z0-9-]{1,55}$/.test(s)||/^R:[RV-] P:[+-] C:[+-] S:[+-] K:[+-] A:[?B+-] V:[+-] H:[+-]$/.test(s))return s;
 return 'UNCLASSIFIED';
}
function create(o){
 const io=o.fs||fs,file=path.join(o.dir,'technical-log-v1.json'),tmp=file+'.new';let rows=[];
 try{if(io.statSync(file).size<=64000){const v=JSON.parse(io.readFileSync(file,'utf8'));if(Array.isArray(v))rows=v.filter(x=>x&&STAGES.indexOf(x.stage)>=0&&/^[0-9:T.Z-]{20,24}$/.test(x.time)&&['INFO','ERROR'].indexOf(x.level)>=0).slice(0,LIMIT).map(x=>({time:x.time,stage:x.stage,code:clean(x.code),level:x.level}));}}catch(e){}
 function save(){try{io.writeFileSync(tmp,JSON.stringify(rows),{mode:0o600});io.renameSync(tmp,file);}catch(e){try{io.unlinkSync(tmp);}catch(x){}}}
 function add(stage,code,level){if(STAGES.indexOf(stage)<0)return;const time=new Date().toISOString();rows.unshift({time:time,stage:stage,code:clean(code),level:level==='ERROR'?'ERROR':'INFO'});rows=rows.slice(0,LIMIT);save();}
 function entries(){return rows.map(x=>Object.assign({},x));}
 function clear(){rows=[];save();}
 return {add:add,entries:entries,clear:clear};
}
module.exports={create:create,clean:clean};
