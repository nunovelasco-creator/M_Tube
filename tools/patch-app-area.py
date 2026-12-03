"""When app chrome is not drawn, don't submit an undefined header rectangle."""
from pathlib import Path
import sys
f = Path(sys.argv[1]) / 'kit/runtime/display.js'
text = f.read_text()
old = """        const he = HMI.status.h ? this.headEnd : W;
        if (this.own()) {
            // header (tabs), page and the slim bar: the back column and the status corner stay the HMI's
            this.gpu.claim([{ x: hx, y: 0, w: he - hx, h: this.headH() }, { x: hx, y: this.headH(), w: W - hx, h: pl.h - this.headH() }].map(logical));"""
new = """        const he = HMI.status.h ? (Number.isFinite(this.headEnd) ? this.headEnd : hx) : W;
        if (this.own()) {
            // The app can draw its own page without composing a header. Keep the system's back/status areas.
            this.gpu.claim([{ x: hx, y: 0, w: he - hx, h: this.headH() }, { x: hx, y: this.headH(), w: W - hx, h: pl.h - this.headH() }].filter(q => q.w > 0 && q.h > 0).map(logical));"""
if text.count(old) != 1:
    raise SystemExit('Unexpected App Kit touch geometry')
f.write_text(text.replace(old,new))
