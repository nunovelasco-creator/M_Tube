'use strict';
// Run directly against the source, without BMW SDK or a vehicle.
async function regress(createSession,eq){
 const rows=['abcdefghijk','bcdefghijkl','cdefghijklm'].map(id=>({id,title:id}));
 const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
 function setup(){
  let permit=true;const opens=[];
  const open=kind=>(item,o)=>{let finish;const h={kind,item,opts:o,done:new Promise(r=>{finish=r;}),stop:reason=>finish({reason}),finish:()=>finish({reason:'ended'}),position:()=>12,ownsAudioFocus:()=>o.allowed(),draw:()=>true};opens.push(h);return h;};
  const media=createSession({openAudio:open('audio'),nativePresentation:{verified:true,allowed:()=>permit,open:open('video')},autoplay:()=>true});
  return {media,opens,allow:v=>{permit=v;}};
 }
 {
  const {media,opens}=setup();
  eq(await media.play(rows,rows[0].id,'video'),true);
  eq(await media.step(1),true);eq(opens[1].kind,'video');eq(opens[1].item.id,rows[1].id);
  opens[1].finish();await tick();eq(opens[2].kind,'video');eq(opens[2].item.id,rows[2].id);
  eq(media.snapshot().position,12);await media.shutdown();
 }
 {
  const {media,opens}=setup();
  await media.play(rows,rows[0].id,'audio');
  opens[0].finish();const replacement=media.play(rows,rows[2].id,'audio');eq(await replacement,true);await tick();
  eq(opens.length,2);eq(media.snapshot().item.id,rows[2].id);eq(media.snapshot().state,'playing');
  const before=media.snapshot().queue;eq(await media.play(rows,'invalid','audio'),false);eq(media.snapshot().queue.index,before.index);eq(media.snapshot().item.id,rows[2].id);
  opens[1].finish();const stopping=media.stop('power');await stopping;await tick();eq(media.snapshot().state,'idle');eq(opens.length,2);await media.shutdown();
 }
 {
  const {media,opens,allow}=setup();
  const pending=media.play(rows,rows[0].id,'video');allow(false);eq(await pending,false);eq(media.snapshot().state,'error');eq(opens.length,0);
  allow(true);await media.play(rows,rows[0].id,'video');allow(false);eq(await media.step(1),false);eq(media.snapshot().queue.index,0);opens[0].finish();await tick();eq(opens.length,1);await media.shutdown();
 }
 {
  const {media,opens}=setup();await media.play(rows,rows[0].id,'video');await media.hide();
  eq(opens[1].kind,'audio');eq(opens[1].opts.position,12);eq(media.snapshot().kind,'audio');
  media.show();eq(opens.length,2);await media.shutdown();
 }
}
module.exports=regress;
if(require.main===module)regress(require('../apps/tubehaus_mgu_check/session').createSession,require('assert').strictEqual).then(()=>console.log('Media session regression scenarios passed'),e=>{console.error(e);process.exitCode=1;});
