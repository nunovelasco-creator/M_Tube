#!/usr/bin/env python3
"""Repair the published validation component without changing any payload bytes."""
import hashlib
import io
import json
import pathlib
import tarfile
import gzip
import re
import sys

root=pathlib.Path(sys.argv[1])
cat=json.loads((root/"catalog.json").read_text())
app=next(c for c in cat["components"] if c["id"]=="m_tube")
tool=next(c for c in cat["components"] if c["id"]=="m-tube-player")
assert tool["version"]=="0.1.4" and app["requires"]["m-tube-player"]=="0.1.4"
old=root/tool["artifact"]["name"]
def digest(b): return hashlib.sha256(b).hexdigest()
assert old.stat().st_size==tool["artifact"]["size"] and digest(old.read_bytes())==tool["artifact"]["sha256"]
assert digest((root/app["artifact"]["name"]).read_bytes())==app["artifact"]["sha256"]
new=root/"m-tube-player@0.1.5.tgz"
with tarfile.open(old,"r:gz") as src:
    manifest=json.load(src.extractfile("component.json"))
    assert manifest["version"]=="0.1.4" and manifest["kind"]=="tool" and manifest["id"]=="m-tube-player"
    assert not manifest["units"] and not manifest["enable"] and not manifest["restart"]
    manifest["version"]="0.1.5"
    payload={}
    for f in manifest["files"]:
        path=f["path"]
        assert re.fullmatch(r"[a-zA-Z0-9_.-]+",path) and path not in payload
        member=src.getmember("files/"+path)
        assert member.isfile() and f["mode"] in ("0755","0644")
        b=src.extractfile(member).read()
        f["sha256"]=digest(b)
        payload[path]=b
    assert set(src.getnames())=={"component.json"}|{"files/"+p for p in payload}
    with gzip.GzipFile(new,"wb",mtime=0) as gz:
        with tarfile.open(fileobj=gz,mode="w") as dst:
            def add(name,b,mode):
                info=tarfile.TarInfo(name)
                info.size=len(b)
                info.mode=mode
                dst.addfile(info,io.BytesIO(b))
            add("component.json",json.dumps(manifest,indent=2).encode(),0o644)
            for f in manifest["files"]:
                add("files/"+f["path"],payload[f["path"]],int(f["mode"],8))
with tarfile.open(new,"r:gz") as t:
    m=json.load(t.extractfile("component.json"))
    for f in m["files"]:
        assert re.fullmatch("[0-9a-f]{64}",f["sha256"])
        data=t.extractfile("files/"+f["path"]).read()
        assert digest(data)==f["sha256"] and data==payload[f["path"]]
        assert t.getmember("files/"+f["path"]).mode==int(f["mode"],8)
        print(f["path"],f["sha256"])
tool["version"]="0.1.5"
tool["artifact"]={"name":new.name,"size":new.stat().st_size,"sha256":digest(new.read_bytes()),"url":"https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/m-tube-player%400.1.5.tgz"}
app["requires"]["m-tube-player"]="0.1.5"
(root/"catalog.json").write_text(json.dumps(cat,indent=2)+"\n")
print("Every file verified against its manifest. Original payload bytes unchanged.")
