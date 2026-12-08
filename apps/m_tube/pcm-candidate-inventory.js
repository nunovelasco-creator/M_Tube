'use strict';
// Read-only correlation. A matching name is evidence for investigation, not a platform grant.
// Keep original projection, USB, telephony, alerts, navigation and interrupt sources out of candidates.
const candidates=['M_TubeMedia','GameStationMedia','ActiveSoundMedia','OnlineEntertainment','DynamicMedia'];
function assess(report){
 const entries=report.local&&report.local.entries||[],sources=report.sources||[];
 return candidates.map(name=>{
  const rows=sources.filter(s=>s.name===name),s=rows.length===1?rows[0]:null;
  const matches=entries.filter(e=>e.type==='FIFO'&&e.name===name+'_CF_48_STEREO_p');
  const endpoint=matches.length===1?matches[0]:null;
  const state=report.catalog!=='READABLE'?'CATALOG_UNKNOWN':rows.length>1?'AMBIGUOUS':!s?'NOT_ADVERTISED':s.availability!=='AVAILABLE'?'SOURCE_UNAVAILABLE':s.connection!=='NO_LINK'?'SOURCE_OCCUPIED':report.front==='UNKNOWN'?'FRONT_UNKNOWN':report.front==='OCCUPIED'?'SINK_OCCUPIED':report.local.state!=='READABLE'?'ENDPOINT_UNKNOWN':matches.length>1?'AMBIGUOUS':!endpoint?'ENDPOINT_NOT_OBSERVED':endpoint.access!=='RW_BITS'?'ACCESS_DENIED':'NAME_MATCH_ONLY';
  return {name,id:s?s.id:null,availability:s?s.availability:'UNKNOWN',connection:s?s.connection:'UNKNOWN',endpoint:endpoint?endpoint.name:null,access:endpoint?endpoint.access:'UNKNOWN',state,authorization:'UNVERIFIED'};
 });
}
module.exports={assess,candidates};
