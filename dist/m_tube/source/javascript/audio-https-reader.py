"""Single sequential HTTPS response. No URL rewriting, retries, or credentials on argv."""
import json, ssl, sys, urllib.parse, urllib.request, urllib.error, socket
stage='input'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def main():
    global stage
    v=json.loads(sys.stdin.buffer.readline(65537))
    u=urllib.parse.urlsplit(v['url'])
    if u.scheme!='https' or not u.hostname or not u.hostname.endswith('.googlevideo.com') or u.port or u.username or u.password or u.fragment or u.path!='/videoplayback':
        raise ValueError('invalid media source')
    stage='proxy'
    p=urllib.parse.urlsplit(v['proxy'])
    if p.scheme!='http' or p.hostname!='127.0.0.1' or not p.port or not p.username or not p.password:
        raise ValueError('invalid proxy')
    stage='ca'
    ctx=ssl.create_default_context(cafile=v['ca'])
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({'https':v['proxy']}),urllib.request.HTTPSHandler(context=ctx),NoRedirect())
    headers={k:value for k,value in v['headers'].items() if k.lower() in ('accept','accept-encoding','user-agent')}
    req=urllib.request.Request(v['url'],headers=headers,method='GET')
    stage='connect'
    try:
        response=opener.open(req,timeout=30)
    except urllib.error.HTTPError as e:
        response=e
    stage='response'
    with response as res:
        h={k.lower():res.headers[k] for k in ('Content-Type','Content-Length','Content-Encoding','Location') if k in res.headers}
        out=sys.stdout.buffer
        out.write((json.dumps({'status':res.code,'headers':h})+'\n').encode('utf-8'));out.flush()
        if res.code!=200:
            return
        stage='body'
        total=0
        while True:
            chunk=res.read1(65536)
            if not chunk: break
            total+=len(chunk)
            if total>64*1024*1024: raise ValueError('size limit')
            out.write(chunk);out.flush()

if __name__=='__main__':
    try: main()
    except Exception as exc:
        # Fixed classifications only; never print URLs, headers, proxy credentials or exception text.
        reason=exc.reason if isinstance(exc,urllib.error.URLError) else exc
        if isinstance(reason,ssl.SSLError): code='tls'
        elif isinstance(reason,(TimeoutError,socket.timeout)): code='timeout'
        elif isinstance(reason,ConnectionError): code='connection'
        elif isinstance(reason,OSError): code='io'
        elif isinstance(reason,ValueError): code='invalid'
        else: code='failed'
        sys.stderr.write('PYHTTPS_'+stage.upper()+'_'+code.upper()+'\n')
        sys.exit(1)
