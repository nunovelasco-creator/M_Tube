"""M_Tube local resolver: return only the selected app-owned loopback relay."""
import json
import re
import sys
import pathlib

def main():
    if len(sys.argv) != 7 or sys.argv[2] != "--cap" or sys.argv[4:6] != ["url", "--"]:
        raise ValueError("unexpected command")
    p = pathlib.Path(sys.argv[1])
    if p.stat().st_size > 8192:
        raise ValueError("source size")
    v = json.loads(p.read_text())
    if not re.fullmatch(r"[-_A-Za-z0-9]{11}", sys.argv[6]) or v.get("id") != sys.argv[6]:
        raise ValueError("track")
    if not re.fullmatch(r"http://127\.0\.0\.1:[1-9][0-9]{0,4}/[0-9a-f]{48}", v.get("url", "")):
        raise ValueError("relay")
    out={k:v[k] for k in ("ok","id","url","width","height","fps","duration","live")}
    if "audio_url" in v:
        if not re.fullmatch(r"http://127\.0\.0\.1:[1-9][0-9]{0,4}/[0-9a-f]{48}",v["audio_url"]):
            raise ValueError("audio relay")
        out["audio_url"]=v["audio_url"]
    print(json.dumps(out))

try:
    main()
except Exception:
    print('{"ok":false,"error":"local source unavailable"}')
