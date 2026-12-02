// Desktop only: generate an offline MGVF fixture, not a live renderer file.
import {spawnSync} from 'node:child_process';
import {writeFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,dirname,basename,join} from 'node:path';
import c from '../ui/mgu-frame-codec.js';
const [input,output]=process.argv.slice(2);
if(!input||!output||!output.endsWith('.mgvf'))throw Error('Usage: node tools/frame-fixture.mjs <local-video> <new-file.mgvf>');
const src=realpathSync(input),dest=join(realpathSync(dirname(resolve(output))),basename(output));
if(!statSync(src).isFile())throw Error('Only local regular files');
if(dest.startsWith('/dev/')||dest.startsWith('/run/')||dest.startsWith('/var/opt/'))throw Error('Desktop fixture only');
const cfg=c.config(1280,720,3,1,0);
const p=spawnSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',src,'-frames:v','3','-an','-vf','scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,scale=1280:720:out_color_matrix=bt709:out_range=tv,format=yuv420p','-f','rawvideo','-pix_fmt','yuv420p','pipe:1'],{maxBuffer:cfg.frameBytes*3+65536,timeout:30000});
if(p.error||p.status!==0)throw Error('ffmpeg failed: '+(p.error||String(p.stderr).slice(0,2000)));
if(!p.stdout.length||p.stdout.length%cfg.frameBytes)throw Error('Incomplete frame data');
const frames=[];for(let i=0;i<p.stdout.length;i+=cfg.frameBytes)frames.push(p.stdout.subarray(i,i+cfg.frameBytes));
const data=c.fixture(cfg,frames);writeFileSync(dest,data,{flag:'wx',mode:0o600});console.log(JSON.stringify(c.decodeHeader(data,data.length),null,2));
