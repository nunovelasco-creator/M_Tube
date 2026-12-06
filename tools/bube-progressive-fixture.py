"""Throttled loopback HTTPS source for continuous decode, not external media."""
import functools
import http.server
import pathlib
import ssl
import sys
import time
root,cert,key,portfile=sys.argv[1:]
base=pathlib.Path(root)
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        names={"/video.mp4":"video.mp4","/audio.m4a":"audio.m4a"}
        if self.path not in names:
            self.send_error(404);return
        file=base/names[self.path]
        size=file.stat().st_size
        self.send_response(200)
        self.send_header("Content-Type","audio/mp4" if self.path=="/audio.m4a" else "video/mp4")
        self.send_header("Content-Length",str(size))
        self.end_headers()
        try:
            with file.open("rb") as f:
                while True:
                    data=f.read(8192)
                    if not data:break
                    self.wfile.write(data)
                    self.wfile.flush()
                    # 160 KiB/s per request: fast enough for playback, much slower than full transfer.
                    time.sleep(.05)
            (base/(names[self.path]+".complete")).touch()
        except (BrokenPipeError,ConnectionResetError,ssl.SSLError):
            pass
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler)
context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(cert,key)
server.socket=context.wrap_socket(server.socket,server_side=True)
p=pathlib.Path(portfile)
p.write_text(str(server.server_port))
server.serve_forever()
