"""Forward native rotary events to apps managing their own focus."""
from pathlib import Path
import sys
f = Path(sys.argv[1]) / 'kit/runtime/display.js'
s = f.read_text()
old = """        gpu.on('ccu', (v) => { if (this.gpu !== gpu) return; if (this.onCcu && !this.own()) this.onCcu(v); else this._ccu(v); });"""
new = """        gpu.on('ccu', (v) => { if (this.gpu === gpu) this._dispatchAppController(v); });"""
if s.count(old)!=1:
    raise SystemExit('Unexpected App Kit controller dispatch')
s = s.replace(old,new)
old = "    /** The controller (held by the kit): knob, press and push, from the renderer. */"
new = """    _dispatchAppController(v) {
        if (this.onCcu && (!this.own() || (this.appOwnController && !this.sheet))) this.onCcu(v);
        else this._ccu(v);
    }

"""+old
if s.count(old)!=1:
    raise SystemExit('Unexpected App Kit controller method')
f.write_text(s.replace(old,new))
