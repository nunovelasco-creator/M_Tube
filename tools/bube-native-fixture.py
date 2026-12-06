"""HTTPS loopback-only fixture for the native decoder integration bench."""
import functools
import http.server
import pathlib
import ssl
import sys
root,cert,key,portfile=sys.argv[1:]
class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/test.mp4':
            self.send_error(404)
            return
        super().do_GET()
    def log_message(self,*args):
        pass
handler=functools.partial(Handler,directory=root)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),handler)
context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(cert,key)
server.socket=context.wrap_socket(server.socket,server_side=True)
p=pathlib.Path(portfile)
p.with_suffix('.tmp').write_text(str(server.server_port))
p.with_suffix('.tmp').replace(p)
server.serve_forever()
