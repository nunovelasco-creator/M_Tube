'use strict';
const assert=require('assert'),path=require('path');
const mod=require('../apps/tubehaus_mgu_check/mgu-engine-runtime');
const root=mod.ROOT;
const dirs=[root,path.dirname(root),path.dirname(path.dirname(root)),path.dirname(path.dirname(path.dirname(root))),'/var/opt','/var'];
let foreign='',write='',redirect='',wrongSandbox=false;
const io={
 realpathSync(p){return p===redirect?'/tmp/other':p;},
 statSync(p){const dir=dirs.includes(p),sandbox=p===root+'/chrome-sandbox';return {uid:p===foreign?1000:0,mode:p===write?0o777:dir?0o755:sandbox?(wrongSandbox?0o755:0o4755):0o755,isDirectory:()=>dir,isFile:()=>!dir};},
 lstatSync(p){return this.statSync(p);},accessSync(){}
};
const r=mod.locate(io);assert(r);assert.equal(r.binary,root+'/chromium');assert.equal(r.environment.CHROME_DEVEL_SANDBOX,root+'/chrome-sandbox');
wrongSandbox=true;assert.equal(mod.locate(io),null);wrongSandbox=false;
foreign=root+'/chromium';assert.equal(mod.locate(io),null);foreign='';
write=path.dirname(root);assert.equal(mod.locate(io),null);write='';
redirect=root+'/lib/ld-linux-x86-64.so.2';assert.equal(mod.locate(io),null);redirect='';
assert(mod.locate(io));assert(!('verified' in r)&&!('canPresentVideo' in r));
console.log('Pinned Chromium Store runtime: immutable installation, genuine sandbox and private loader; no vehicle policy or simulated permission.');
