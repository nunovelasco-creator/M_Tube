"""Install the documented native IMAGE dialect into the pinned App Kit."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'kit/runtime/renderd.js'
s=p.read_text()
def replace(old,new):
    global s
    if s.count(old)!=1:
        raise SystemExit('Unexpected renderer adapter source: '+old[:100])
    s=s.replace(old,new)
replace('const X_MODE_LAYER = 1;', '''const X_MODE_LAYER = 1;
const NATIVE_IMAGE = 10, NATIVE_DROP_IMAGE = 11;
// Recorder and fallback keep the legacy IMAGE layout. Translate only on native wire.
function imageWords(input) {
    const out = new Uint32Array(input);
    const fixed = [0,2,6,0,7,8,0,9,12,7,0,0,4,5,1,10,2,4,7,7];
    for (let i=0; i<out.length;) {
        const op=input[i];
        let n=fixed[op];
        if (op===3) n=6+2*input[i+5];
        else if (op===6) n=7+2*input[i+6];
        else if (op===10) n=2+9*input[i+1];
        else if (op===11) n=4+8*input[i+3];
        if (!Number.isSafeInteger(n)||n<1||i+n>out.length) throw Error('Unsupported render command');
        if (op===18) {
            for(let k=1;k<=4;k++) out[i+k]=input[i+k+2];
            out[i+5]=0; out[i+6]=input[i+1];
        }
        i+=n;
    }
    return out;
}''')
replace("        if (this.native) { if (!this.imgWarned) { this.imgWarned = true; this.log.warn('renderd: pixel images need the upstream dialect'); } return; }\n", '')
replace('        const n = im.w * im.h * 4, b = this._imageBuf(8 + 12 + n);\n        b.writeUInt32LE(M.IMAGE, 0);', '''        if (this.native && (im.w>1024 || im.h>1024)) return;
        const n = im.w * im.h * 4, b = this._imageBuf(8 + 12 + n);
        b.writeUInt32LE(this.native ? NATIVE_IMAGE : M.IMAGE, 0);''')
replace('    _ensureLayer(id) {','''    dropNativeImage(id) {
        if (this.sent.image.delete(id) && this.native && this.ready) this._write(this._u32msg(NATIVE_DROP_IMAGE, [id]));
    }
    _ensureLayer(id) {''')
replace('words(L.words)', 'words(this.native && L.images && L.images.size ? imageWords(L.words) : L.words)')
replace('words(r.words())', 'words(this.native && r.images && r.images.size ? imageWords(r.words()) : r.words())')
p.write_text(s)
