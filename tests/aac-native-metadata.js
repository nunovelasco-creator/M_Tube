'use strict';
// A JPEG in an iTunes covr tag is metadata, not a second MP4 track.
// Reuse the bundled generated tone; no on-car or network dependencies.
const assert=require('assert'),path=require('path');
const root=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const tone=require(path.join(root,'audio-test-tone.js'))();
const aac=require(path.join(root,'aac-file.js'));
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYxLjE5LjEwMQD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABLAAEBAAAAAAAAAAAAAAAAAAAACAEBAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIABAAEAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AJ/AB//Z','base64');
function atom(type,...parts){
 const contents=Buffer.concat(parts), head=Buffer.alloc(8);
 head.writeUInt32BE(head.length+contents.length);head.write(type,4,4,'latin1');
 return Buffer.concat([head,contents]);
}
function find(buf,type,start=0,end=buf.length){
 for(let at=start;at+8<=end;){
  const n=buf.readUInt32BE(at);
  if(n<8||at+n>end)throw Error('Invalid fixture box');
  if(buf.toString('latin1',at+4,at+8)===type)return {at,p:at+8,end:at+n};
  at+=n;
 }
 throw Error('Missing fixture box '+type);
}
const metaAtom=(name,type,data)=>atom(name,atom('data',Buffer.from([0,0,0,type,0,0,0,0]),data));
const tags=Buffer.concat([
 metaAtom('©nam',1,Buffer.from('Faixa de ensaio')),metaAtom('©ART',1,Buffer.from('TubeHaus')),
 metaAtom('covr',13,jpeg)
]);
const movie=find(tone,'moov'),udta=find(tone,'udta',movie.p,movie.end),meta=find(tone,'meta',udta.p,udta.end);
const ilst=find(tone,'ilst',meta.p+4,meta.end), mdats=find(tone,'mdat');
assert(movie.end<mdats.p);
const trak=find(tone,'trak',movie.p,movie.end),mdia=find(tone,'mdia',trak.p,trak.end);
const minf=find(tone,'minf',mdia.p,mdia.end),stbl=find(tone,'stbl',minf.p,minf.end),stco=find(tone,'stco',stbl.p,stbl.end);
assert(stco.end<=ilst.end,'fixture chunk offsets must predate insertion');
const tagged=Buffer.concat([tone.slice(0,ilst.end),tags,tone.slice(ilst.end)]);
for(const box of [movie,udta,meta,ilst])tagged.writeUInt32BE(box.end-box.at+tags.length,box.at);
for(let at=stco.p+8;at<stco.end;at+=4)tagged.writeUInt32BE(tone.readUInt32BE(at)+tags.length,at);
const before=aac.info(tone),after=aac.info(tagged);
assert.deepStrictEqual(after,{...before,bytes:before.bytes+tags.length});
assert(tagged.includes(jpeg),'metadata fixture really contains the JPEG');
const notAudio=Buffer.from(tagged);
const handler=find(tone,'hdlr',mdia.p,mdia.end);
notAudio.write('vide',handler.p+8,4,'ascii');
assert.throws(()=>aac.info(notAudio),/Audio track required/);
const external=Buffer.from(tagged);
external.writeUInt32BE(0,stco.p+8);
assert.throws(()=>aac.info(external),/External chunk offset/);
if(process.argv.includes('--fixture-stdout'))process.stdout.write(tagged);
else console.log('AAC: native metadata tags and JPEG accepted, video handler and external offset still rejected.');
