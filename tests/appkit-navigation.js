'use strict';
const assert=require('assert'), path=require('path');
const root=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const {Display}=require(path.join(root,'kit/display'));
const {Recorder}=require(path.join(root,'kit/record'));
const host=require(path.join(root,'native-host'));
let closed=0, fallback=0;
const display=Object.create(Display.prototype);
Object.assign(display,{
  gpu:{native:true,ready:true,touch:true},
  place:{x:0,y:0,w:1920,h:720,scale:1.16,ox:32,oy:55,full:true},
  active:()=>true,barH:()=>0,buttons:()=>[],_tabList:()=>({tabs:[],settings:-1,sel:-1}),
  _repaint:()=>{},_scroll:()=>{},_press:()=>{},_focus:Display.prototype._focus,log:{error:(_label,e)=>{throw e;}}
});
let loop, rec;
const fs=require('fs'), os=require('os'),dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-focus-'));
const ctx={display, dataDir, ui:{isVisible:()=>true,hasFocus:()=>false,close:()=>{closed++;return Promise.resolve()},image:(_n,r)=>{rec=r;display.pageTargets=r.targets}},signals:{},controller:{grab:()=>{fallback++},onInput:fn=>{display.onCcu=fn}},
 onTap:()=>{},loop:(_n,_fps,fn)=>{loop=fn},canvas:(w,h)=>{const r=new Recorder(w,h);r.chrome={tabs:null};r.place=display.place;r.own=true;r.extra=44;return r}};
host.start(ctx,null);loop();
assert(rec.chrome,'App Kit chrome must remain enabled');
assert(rec.extraUsed,'app should use extra page space');
assert.strictEqual(fallback,0,'App Kit owns the knob');
assert(rec.targets.length>3);
for(const t of rec.targets){assert(t.x>=0&&t.y>=38&&t.x+t.w<=1600&&t.y+t.h<=564,t.key);}
const power=rec.targets.findIndex(t=>t.key==='power');
assert(power>=0);
display._dispatchAppController({frontRotaryEncoderOperation:50,frontRotaryEncoderPushButton:0,frontRotaryEncoderDeflection:0});
display._dispatchAppController({frontRotaryEncoderOperation:51,frontRotaryEncoderPushButton:0,frontRotaryEncoderDeflection:0});
if(power)display._dispatchAppController({frontRotaryEncoderOperation:51+power,frontRotaryEncoderPushButton:0,frontRotaryEncoderDeflection:0});
assert.strictEqual(display.focusKey,'tgt:power');
display._dispatchAppController({frontRotaryEncoderOperation:51+power,frontRotaryEncoderPushButton:1,frontRotaryEncoderDeflection:0});
display._dispatchAppController({frontRotaryEncoderOperation:51+power,frontRotaryEncoderPushButton:1,frontRotaryEncoderDeflection:0});
setImmediate(()=>{assert.strictEqual(closed,1);console.log('Packaged native targets, layout bounds, first iDrive selection and press debounce: passed');});
