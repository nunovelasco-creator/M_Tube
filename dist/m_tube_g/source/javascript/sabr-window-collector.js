'use strict';
// Bounded prebuffer orchestration with an injected transport. Not attached to the live resolver.
const timing=require('./sabr-timing');
async function collect(options){
 const sel=options.selection,allowed=options.allowed;
 if(!sel||!sel.source||typeof sel.continuation!=='function'||typeof options.request!=='function'||typeof allowed!=='function')
  throw Error('Invalid SABR window collector');
 const windows=[options.first];
 let previous=null;
 for(;;){
  if(allowed()!==true)throw Error('SABR collector cancelled');
  const ranges=timing.rangesForWindows(windows,sel.source,allowed);
  // A window can extend one track while replaying the other. The playhead
  // still uses the shorter track, but a new contiguous span is real progress.
  if(previous&&!ranges.some((r,i)=>r.end>previous[i].end))throw Error('SABR continuation made no progress');
  const next=sel.continuation(ranges);
  if(next===null)return Object.assign({},sel.source,{sabrWindows:windows});
  if(windows.length>=timing.MAX_WINDOWS)throw Error('SABR continuation window limit');
  if(allowed()!==true)throw Error('SABR collector cancelled');
  // Refusals/errors propagate unchanged. No retry, redirect or alternate identity.
  const response=await options.request(next);
  if(allowed()!==true)throw Error('SABR collector cancelled');
  windows.push(response);previous=ranges;
 }
}
module.exports={collect:collect};
