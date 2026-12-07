#!/usr/bin/env python3
"""Stage a candidate only, using the exact prior Player and replacing only OAP decoder."""
import hashlib,io,json,pathlib,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
old=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(old.read_bytes()).hexdigest()=="621a8fb6a12800fb4b5fde1172e4f00453ef8d4c5bad124583f6d28e4a5a7130"
decoder=(root/"native/m-tube-player/m-tube-ytplay").read_bytes()
with tarfile.open(old) as t:
    m=json.load(t.extractfile("component.json"))
    assert m["version"]=="0.1.10" and not m["units"] and not m["enable"] and not m["restart"]
    m["version"]="1.2.0";m["description"]="Player 1.2 adaptive OAP candidate; physical qualification pending"
    payload={}
    for f in m["files"]:
        data=t.extractfile("files/"+f["path"]).read()
        assert hashlib.sha256(data).hexdigest()==f["sha256"]
        if f["path"]=="m-tube-ytplay":
            data=decoder;f["sha256"]=hashlib.sha256(data).hexdigest()
            if "size" in f:f["size"]=len(data)
        if f["path"]=="BUBE-SOURCES.txt":
            data=data+b"\nPlayer 1.2: adaptive queue modifications; exact corresponding source in player-1.2-source.tar.gz.\n"
            f["sha256"]=hashlib.sha256(data).hexdigest()
            if "size" in f:f["size"]=len(data)
        payload[f["path"]]=data
    assert "m-tube-ytplay" in payload
    with tarfile.open(out/"m-tube-player@1.2.0.tgz","w:gz") as dest:
        def add(name,data,mode):
            info=tarfile.TarInfo(name);info.size=len(data);info.mode=mode;dest.addfile(info,io.BytesIO(data))
        add("component.json",json.dumps(m,indent=2).encode(),0o644)
        for f in m["files"]:add("files/"+f["path"],payload[f["path"]],0o755 if f["path"] in ("m-tube-ytplay","m-tube-ytplay-pcm","m-tube-ytaudio","m-tube-ffmpeg","m-tube-qjs") else 0o644)
with tarfile.open(out/"player-1.2-source.tar.gz","w:gz") as t:
    t.add(root/"local-bube-source",arcname="corresponding-source")
    t.add(root/"native/m-tube-player/BUBE-COPYING",arcname="COPYING")
    t.add(root/"tools/build-bube-target.py",arcname="build-bube-target.py")
print("Candidate Player 1.2 staged, no catalogue publication.")
