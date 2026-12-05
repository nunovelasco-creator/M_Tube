'use strict';
const assert=require('assert'),create=require('../apps/tubehaus_mgu_check/native-display-port').create;
let focus=true,shown=true,active=true;
const g={ready:true,native:true,front:true,onScreen:true,info:{frontGate:true,video:true},dropVideo(){}};
const ctx={ui:{isVisible:()=>shown,hasFocus:()=>focus},display:{active:()=>active,gpu:g}};
assert.equal(create({}),null);
const p=create(ctx);assert.equal(p.kind,'native-foreground');assert(p.canPresentVideo());
for(const key of ['ready','native','front','onScreen']){g[key]=false;assert(!p.canPresentVideo(),key);g[key]=true;}
for(const key of ['frontGate','video']){g.info[key]=false;assert(!p.canPresentVideo(),key);g.info[key]=true;}
focus=false;assert(!p.canPresentVideo());focus=true;shown=false;assert(!p.canPresentVideo());shown=true;
active=false;assert(!p.canPresentVideo());active=true;ctx.display.gpu=null;assert(!p.canPresentVideo());
ctx.display.gpu=g;assert(p.canPresentVideo());
console.log('Native foreground display contract verified; no vehicle signal calls or foreground override.');
