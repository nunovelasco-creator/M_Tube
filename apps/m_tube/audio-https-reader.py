"""Single sequential HTTPS response. No URL rewriting, retries, or credentials on argv."""
import json, ssl, sys, urllib.parse, urllib.request, urllib.error

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def main():
    v=json.loads(sys.stdin.buffer.readline(65537))
    u=urllib.parse.urlsplit(v['url'])
    if u.scheme!='https' or not u.hostname or not u.hostname.endswith('.googlevideo.com') or u.port or u.username or u.password or u.fragment or u.path!='/videoplayback':
        raise ValueError('invalid media source')
    p=urllib.parse.urlsplit(v['proxy'])
    if p.scheme!='http' or p.hostname!='127.0.0.1' or not p.port or not p.username or not p.password:
        raise ValueError('invalid proxy')
    ctx=ssl.create_default_context(cafile=v['ca'])
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({'https':v['proxy']}),urllib.request.HTTPSHandler(context=ctx),NoRedirect())
    headers={k:value for k,value in v['headers'].items() if k.lower() in ('accept','accept-encoding','user-agent')}
    req=urllib.request.Request(v['url'],headers=headers,method='GET')
    try:
        response=opener.open(req,timeout=30)
    except urllib.error.HTTPError as e:
        response=e
    with response as res:
        h={k.lower():res.headers[k] for k in ('Content-Type','Content-Length','Content-Encoding','Location') if k in res.headers}
        out=sys.stdout.buffer
        out.write((json.dumps({'status':res.code,'headers':h})+'\n').encode('utf-8'));out.flush()
        if res.code!=200:
            return
        total=0
        while True:
            chunk=res.read1(65536)
            if not chunk: break
            total+=len(chunk)
            if total>64*1024*1024: raise ValueError('size limit')
            out.write(chunk);out.flush()

if __name__=='__main__':
    try: main()
    except Exception: sys.exit(1)
