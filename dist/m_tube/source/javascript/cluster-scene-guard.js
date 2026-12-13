'use strict';
// A renderer status snapshot is useful only as a refusal signal. It never
// grants a display surface or bypasses BMW layout or navigation ownership.
function independent(report) {
 if(typeof report!=='string'||report.length>131072)return null;
 const ids=Object.create(null);
 for(const line of report.split(/\r?\n/)){
  if(!/^target (panel|hud):/.test(line))continue;
  const m=/^target (panel|hud): slot (0x[0-9a-f]{1,16}) scene (0x[0-9a-f]{1,8}) [1-9]\d{0,3}x[1-9]\d{0,3}: /.exec(line);
  if(!m||ids[m[1]])return null;
  ids[m[1]]=m.slice(2).map(x=>x.slice(2).replace(/^0+/,''));
 }
 if(!ids.panel||!ids.hud||!ids.panel.every(Boolean)||!ids.hud.every(Boolean))return null;
 return ids.panel[0]!==ids.hud[0]&&ids.panel[1]!==ids.hud[1];
}
function create(client,didChange,clock){
 const now=clock||(()=>{const t=process.hrtime();return t[0]*1000+t[1]/1000000;});
 let admitted=null,seen=0;
 const change=v=>{if(admitted!==v){admitted=v;didChange();}};
 const clear=()=>change(null);
 const receive=report=>{seen=now();change(independent(report));};
 client.on('status',receive);
 client.on('disconnected',clear);
 client.on('ready',clear);
 return {bothPossible:()=>admitted===true&&now()-seen<=8000,request(){if(admitted===true&&now()-seen>8000)clear();if(client.ready)try{client.status();}catch(e){clear();}},close(){
  client.removeListener('status',receive);
  client.removeListener('disconnected',clear);
  client.removeListener('ready',clear);
  admitted=null;
 }};
}
module.exports={independent,create};
