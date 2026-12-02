#!/usr/bin/env python3
"""Independent local MGU adapter; mount /mgu/ behind your own HTTPS TubeHaus reverse proxy.
Only locally imported, operator-authorized files are served. No arbitrary URL ingestion.
"""
import argparse, json, pathlib, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ID=re.compile(r"^[A-Za-z0-9_-]{11}$")
FILES={"clip.ts":("video/mp2t",4*1024*1024),"audio.wav":("audio/wav",16*1024*1024)}
def handler(root):
    root=root.resolve()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            parts=self.path.split("?")[0].strip("/").split("/")
            if len(parts) not in (3,4) or parts[0]!="mgu" or not ID.fullmatch(parts[2]):
                self.send_error(404);return
            d=(root/parts[2]).resolve()
            if d.parent!=root:self.send_error(404);return
            try:
                meta_path=d/"manifest.json"
                if meta_path.stat().st_size>32768:raise ValueError()
                meta=json.loads(meta_path.read_text(encoding="utf-8"))
                if meta.get("id")!=parts[2] or meta.get("authorized") is not True or not 0<meta["seconds"]<=10:raise ValueError()
                for n,(_,limit) in FILES.items():
                    f=d/n
                    if f.resolve().parent!=d or not f.is_file() or not 0<f.stat().st_size<=limit:raise ValueError()
                if len(parts)==3 and parts[1]=="video":
                    data=json.dumps(meta).encode();mime="application/json"
                elif len(parts)==4 and parts[1]=="media" and parts[3] in FILES:
                    mime,limit=FILES[parts[3]];data=(d/parts[3]).read_bytes()
                    if len(data)>limit:raise ValueError()
                else:raise ValueError()
            except (OSError,ValueError,TypeError,KeyError):
                self.send_error(404,"No authorized prepared clip");return
            self.send_response(200)
            self.send_header("Content-Type",mime)
            self.send_header("Content-Length",str(len(data)))
            self.send_header("Cache-Control","private, no-store")
            self.send_header("X-Content-Type-Options","nosniff")
            self.end_headers();self.wfile.write(data)
        def log_message(self,fmt,*args):pass
    return Handler
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--root",type=pathlib.Path,required=True);p.add_argument("--port",type=int,default=8090);a=p.parse_args()
    ThreadingHTTPServer(("127.0.0.1",a.port),handler(a.root)).serve_forever()
