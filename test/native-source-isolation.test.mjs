import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import host from '../apps/tubehaus_mgu/native-host.js';
import resolve from '../apps/tubehaus_mgu/resolver.js';
import uplink from '../apps/tubehaus_mgu/uplink.js';

test('native UI has no vehicle telemetry and cannot open video without a verified presentation port',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tube-host-isolation-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const reads=[];
 const sig={proxy(name){reads.push(name);throw Error('unexpected telemetry');},watch(name){reads.push(name);throw Error('unexpected watch');}};
 let frame;const app=host.start({signals:sig,ui:{isVisible:()=>true,hasFocus:()=>true},dataDir:dir,loop:(_,__,fn)=>{frame=fn;}},{});
 assert.equal(typeof frame,'function');
 assert.equal(await app.choose({id:'abcdefghijk',title:'Clip'}),false);
 assert.equal(app.data().error,'video-native-unavailable');
 await app.shutdown();assert.deepEqual(reads,[]);
 const d=JSON.parse(fs.readFileSync(new URL('../apps/tubehaus_mgu/app.json',import.meta.url)));
 assert.deepEqual(Object.keys(d.signals),['org.genivi.am.commandinterface.CommandControl','de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer']);
});
test('only the source User-Agent may pass through to the media client',()=>{
 const id='abcdefghijk';
 const track={ext:'m4a',protocol:'https',vcodec:'none',acodec:'mp4a.40.2',url:'https://rr1.googlevideo.com/videoplayback'};
 const source=resolve.chooseAudio({id,formats:[{...track,http_headers:{'User-Agent':'Fixture UA','Authorization':'secret','Cookie':'secret'}}]},id);
 assert.equal(source.userAgent,'Fixture UA');assert.equal(source.Authorization,undefined);assert.equal(source.Cookie,undefined);
 assert.equal(uplink.userAgent('bad\r\nX-Test: injected'),null);
});
