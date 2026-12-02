import {test} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import engine from '../apps/tubehaus_mgu/tubehaus-engine.js';
import proxy from '../apps/tubehaus_mgu/stream-proxy.js';
const id='abcdefghijk',url='https://rr1.example.googlevideo.com/videoplayback?x=1';
const fmt={url,protocol:'https',ext:'mp4',vcodec:'avc1.42001e',acodec:'mp4a.40.2',height:360,fps:30};
test('standalone resolver selects a compatible public stream, rejects restricted formats',()=>{
 const data={id,availability:'public',formats:[fmt,{...fmt,height:720}]};
 assert.equal(engine.choose(data,id).height,720);
 for(const d of [{...data,availability:'private'},{...data,age_limit:18},{...data,is_live:true},{...data,has_drm:true},{...data,id:'zzzzzzzzzzz'}])assert.throws(()=>engine.choose(d,id));
 for(const f of [{...fmt,url:'https://googlevideo.com.evil.test/videoplayback'},{...fmt,has_drm:true},{...fmt,acodec:'none'},{...fmt,protocol:'http'}])assert.throws(()=>engine.choose({id,formats:[f]},id));
});
test('private resolver proxy rejects unrelated hosts and nonpublic addresses',()=>{
 for(const h of ['youtube.com','www.youtube.com','r1.googlevideo.com','i.ytimg.com'])assert.equal(proxy.allowedHost(h),true);
 for(const h of ['youtube.com.attacker.test','127.0.0.1','googlevideo.com.attacker.test'])assert.equal(proxy.allowedHost(h),false);
 for(const ip of ['127.0.0.1','169.254.1.1','10.1.1.1','192.168.1.1','172.16.0.1','100.64.1.1','::1'])assert.equal(proxy.publicIPv4(ip),false);
 assert.equal(proxy.publicIPv4('8.8.8.8'),true);
});
test('private CONNECT listener rejects unauthenticated and foreign domains',async()=>{
 const p=proxy.start(()=>true);try{
 const address=new URL(await p.ready);
 async function send(h,authorized){return new Promise((resolve,reject)=>{
  const c=net.connect({host:'127.0.0.1',port:Number(address.port)},()=>c.write('CONNECT '+h+':443 HTTP/1.1\r\nHost: '+h+'\r\n'+(authorized?'Proxy-Authorization: Basic '+Buffer.from(address.username+':'+address.password).toString('base64')+'\r\n':'')+'\r\n'));
  c.setTimeout(1500,()=>c.destroy(Error('timeout')));c.once('error',reject);c.once('data',d=>{c.destroy();resolve(d.toString());});
 });}
 assert.match(await send('www.youtube.com',false),/^HTTP\/1\.1 407/);
 assert.match(await send('example.org',true),/^HTTP\/1\.1 403/);
 }finally{p.stop();}
});

test('audio-only resolver accepts bounded unprotected AAC; rejects video, DRM and restricted media',()=>{
 const audio={url,protocol:'https',ext:'m4a',vcodec:'none',acodec:'mp4a.40.2',abr:128,filesize:1200000};
 const data={id,availability:'public',formats:[fmt,audio]};
 assert.deepEqual(engine.chooseAudio(data,id),{id,audio:url,audioUrl:url,audioFormat:'m4a',bytes:1200000});
 for(const v of [{...data,availability:'private'},{...data,is_live:true},{...data,age_limit:18},{...data,has_drm:true}])assert.throws(()=>engine.chooseAudio(v,id));
 for(const f of [fmt,{...audio,has_drm:true},{...audio,filesize:17*1024*1024},{...audio,url:'https://example.org/videoplayback'}])assert.throws(()=>engine.chooseAudio({id,formats:[f]},id));
});
