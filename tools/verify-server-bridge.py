#!/usr/bin/env python3
"""Exercise the actual local clip preparation and HTTP companion."""
import json, pathlib, subprocess, tempfile, threading, urllib.request, urllib.error, wave, sys
from http.server import ThreadingHTTPServer
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"server"))
from prepare_media import prepare
from mgu_bridge import handler
with tempfile.TemporaryDirectory() as tmp:
    root=pathlib.Path(tmp)
    inp=root/"sample.mp4"
    subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i","testsrc2=size=320x176:rate=10","-f","lavfi","-i","sine=frequency=440:sample_rate=44100","-t","2","-c:v","libx264","-c:a","aac",str(inp)],check=True)
    clip=prepare(inp,root/"library","testclip001",2)
    with wave.open(str(clip/"audio.wav"),"rb") as w:
        assert w.getnchannels()==2 and w.getframerate()==44100 and w.getsampwidth()==2
        assert w.getnframes()==88200
    server=ThreadingHTTPServer(("127.0.0.1",0),handler(root/"library"))
    t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
    base="http://127.0.0.1:"+str(server.server_port)+"/"
    try:
        with urllib.request.urlopen(base+"mgu/video/testclip001") as r:
            meta=json.load(r);assert meta["authorized"] and meta["seconds"]==2
        for key,mime in [("videoTs","video/mp2t"),("audioUrl","audio/wav")]:
            with urllib.request.urlopen(base+meta[key]) as r:
                assert r.headers.get_content_type()==mime and len(r.read())>44
        try:urllib.request.urlopen(base+"mgu/video/unknown0001");raise AssertionError("Unexpected source")
        except urllib.error.HTTPError as e:assert e.code==404
        print("Prepared 2-second H264 and PCM clip; real HTTP metadata/media retrieval and missing source handling passed.")
    finally:server.shutdown();server.server_close();t.join()
