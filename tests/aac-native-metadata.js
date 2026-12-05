'use strict';
// A JPEG in an iTunes covr tag is metadata, not a second MP4 track.
// Reuse the bundled generated tone; no on-car or network dependencies.
const assert=require('assert'),path=require('path');
const root=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const tone=require(path.join(root,'audio-test-tone.js'))();
const aac=require(path.join(root,'aac-file.js'));
const write=require(path.join(root,'aac-native-metadata.js')).write;
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYxLjE5LjEwMQD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABLAAEBAAAAAAAAAAAAAAAAAAAACAEBAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIABAAEAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AJ/AB//Z','base64');
function find(buf,type,start=0,end=buf.length){
 for(let at=start;at+8<=end;){
  const n=buf.readUInt32BE(at);
  if(n<8||at+n>end)throw Error('Invalid fixture box');
  if(buf.toString('latin1',at+4,at+8)===type)return {at,p:at+8,end:at+n};
  at+=n;
 }
 throw Error('Missing fixture box '+type);
}
const original=Buffer.from(tone);
const tagged=write(tone,{title:'Faixa de ensaio',artist:'TubeHaus',cover:jpeg});
assert(tone.equals(original),'writer must not mutate input');
const movie=find(tagged,'moov'),trak=find(tagged,'trak',movie.p,movie.end),mdia=find(tagged,'mdia',trak.p,trak.end);
const minf=find(tagged,'minf',mdia.p,mdia.end),stbl=find(tagged,'stbl',minf.p,minf.end),stco=find(tagged,'stco',stbl.p,stbl.end);
const oldMdat=find(tone,'mdat'),newMdat=find(tagged,'mdat');
assert(tone.slice(oldMdat.p,oldMdat.end).equals(tagged.slice(newMdat.p,newMdat.end)),'AAC body must be byte-identical');
const replaced=write(tagged,{title:'Nova faixa'});
assert(replaced.includes(Buffer.from('Nova faixa')));
assert(!replaced.includes(Buffer.from('Faixa de ensaio'))&&!replaced.includes(jpeg));
assert(write(replaced,{title:'Nova faixa'}).equals(replaced),'repeat write must be stable');
assert.throws(()=>write(tone,{title:'bad'+String.fromCharCode(10)+'line'}),/text metadata/);
assert.throws(()=>write(tone,{title:'ó'.repeat(256)}),/text metadata/);
assert.throws(()=>write(tone,{cover:Buffer.alloc(4)}),/JPEG/);
// Also exercise the usual trailing-moov layout: mdat then metadata, no offset relocation.
const originalMovie=find(tone,'moov'), trailingHeader= tone.slice(0,originalMovie.at);
const trailing=Buffer.concat([trailingHeader,tone.slice(originalMovie.end),tone.slice(originalMovie.at,originalMovie.end)]);
const lateMovie=find(trailing,'moov'),lateTrack=find(trailing,'trak',lateMovie.p,lateMovie.end);
const lateMedia=find(trailing,'mdia',lateTrack.p,lateTrack.end),lateMinf=find(trailing,'minf',lateMedia.p,lateMedia.end);
const lateStbl=find(trailing,'stbl',lateMinf.p,lateMinf.end),lateStco=find(trailing,'stco',lateStbl.p,lateStbl.end);
for(let at=lateStco.p+8;at<lateStco.end;at+=4)trailing.writeUInt32BE(trailing.readUInt32BE(at)-(originalMovie.end-originalMovie.at),at);
const lateResult=write(trailing,{title:'Depois do áudio',cover:jpeg});
const lateMdat=find(lateResult,'mdat');
assert.strictEqual(lateMdat.p,find(trailing,'mdat').p);
assert(tone.slice(oldMdat.p,oldMdat.end).equals(lateResult.slice(lateMdat.p,lateMdat.end)));
const before=aac.info(tone),after=aac.info(tagged);
assert.deepStrictEqual(after,{...before,bytes:tagged.length});
assert(tagged.includes(jpeg),'metadata fixture really contains the JPEG');
const notAudio=Buffer.from(tagged);
const handler=find(tagged,'hdlr',mdia.p,mdia.end);
notAudio.write('vide',handler.p+8,4,'ascii');
assert.throws(()=>aac.info(notAudio),/Audio track required/);
const external=Buffer.from(tagged);
external.writeUInt32BE(0,stco.p+8);
assert.throws(()=>aac.info(external),/External chunk offset/);
if(process.argv.includes('--fixture-stdout'))process.stdout.write(tagged);
else console.log('AAC: native metadata tags and JPEG accepted, video handler and external offset still rejected.');
