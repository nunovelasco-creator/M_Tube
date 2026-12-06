# SPDX-License-Identifier: GPL-3.0-only
# Selection functions from Bube resolve.py at 00e3c02, retained verbatim.
# See third_party/bube-review/LICENSE. Normal yt-dlp Python API acquisition;
# public anonymous acquisition; no account relay, cookies, or retries after provider refusal.
import sys
# Like Bube, optionally use precompiled stdlib from the exact Store runtime.
# A missing or mismatched overlay is harmless: the original zip remains.
if __name__=='__main__':
    import resolver_stdlib
    resolver_stdlib.activate()
import json
import re
import urllib.parse
import os
import stat

def _is_h264(f):
    return str(f.get('vcodec') or '').lower().startswith(('avc1', 'h264'))

def _plays(f, live):
    if not str(f.get('url') or '').startswith('https://'):
        return False
    protocol = f.get('protocol') or 'https'
    return protocol in ('m3u8', 'm3u8_native') if live else protocol == 'https'

def pick_video(formats, cap, live=False):
    """The H.264 stream to play: the tallest at or under cap, a 30 fps one over a 60 fps one of near that height."""
    usable = [f for f in formats if _is_h264(f) and _plays(f, live) and 0 < (f.get('height') or 0) <= cap]
    if not usable:
        return None
    low_rate = [f for f in usable if (f.get('fps') or 30) <= 30 and f['height'] * 3 >= cap * 2]
    return max(low_rate or usable, key=lambda f: (f['height'], -(f.get('fps') or 30), f.get('tbr') or 0))

def _is_aac(f):
    return str(f.get('acodec') or '').lower().startswith('mp4a')

def pick_audio(formats):
    """The AAC track, for when the car has a way to play one."""
    usable = [f for f in formats if _is_aac(f) and (f.get('vcodec') in (None, 'none')) and str(f.get('url') or '').startswith('https://')]
    return max(usable, key=lambda f: f.get('abr') or f.get('tbr') or 0) if usable else None

def direct(f):
    if not isinstance(f,dict) or f.get('has_drm') or f.get('protocol')!='https':
        return False
    u=urllib.parse.urlsplit(str(f.get('url') or ''))
    return (u.scheme=='https' and u.hostname and (u.hostname=='googlevideo.com' or u.hostname.endswith('.googlevideo.com')) and not u.username and not u.password and not u.port and not u.fragment and u.path=='/videoplayback')

def select(info, vid, cap, kind='av'):
    if info.get('id')!=vid or info.get('is_live') or info.get('live_status')=='is_live' or info.get('has_drm') or (info.get('availability') or 'public') not in ('public','unlisted') or (info.get('age_limit') or 0)>=18:
        raise ValueError('Restricted or unsupported video')
    formats=[f for f in info.get('formats',[]) if direct(f)]
    v=pick_video([f for f in formats if f.get('acodec')=='none' and f.get('ext')=='mp4' and 0<(f.get('fps') or 30)<=60],cap)
    a=pick_audio([f for f in formats if f.get('ext')=='m4a' and f.get('vcodec')=='none' and all(f.get(k) is None or 0<f[k]<=64*1024*1024 for k in ('filesize','filesize_approx'))])
    # The BMW output supports validated AAC-only files. Prefer the
    # upstream separate AAC track; a normal muxed public MP4 can be
    # demuxed by our existing audio-file adapter when necessary.
    muxed=pick_video([f for f in formats if f.get('ext')=='mp4' and _is_aac(f) and 0<(f.get('fps') or 30)<=60],cap)
    if kind=='audio':
        selected=[a or muxed]
    elif v and a:
        selected=[v,a]
    else:
        selected=[muxed]
    if not all(selected):
        raise ValueError('Requested format is not available')
    def item(f):
        keys=('url','protocol','ext','vcodec','acodec','width','height','fps','abr','tbr','available_at','filesize','filesize_approx')
        out={k:f[k] for k in keys if k in f}
        out['http_headers']={'User-Agent':(f.get('http_headers') or {}).get('User-Agent','')}
        return out
    return {'id':vid,'duration':info.get('duration'),'availability':info.get('availability'),'age_limit':info.get('age_limit'),'formats':[item(f) for f in selected],'available_at':info.get('available_at')}

def normal_cache(root):
    """Reuse only normal extractor cache, never account or session credentials."""
    if not os.path.isabs(root):
        return False
    p=os.path.join(root,'.m-tube-public-resolver-cache')
    try:
        try: os.mkdir(p,0o700)
        except FileExistsError: pass
        s=os.lstat(p)
        if not stat.S_ISDIR(s.st_mode) or s.st_uid!=os.getuid() or s.st_mode&0o077:
            return False
        return p
    except OSError:
        return False

class PublicLogger:
    # Keep only fixed diagnostic categories, never request URLs or tokens.
    def __init__(self):
        self.refused=None
    def debug(self,m): pass
    def warning(self,m): self.check(m)
    def error(self,m): self.check(m)
    def check(self,m):
        text=str(m)
        if re.search(r'not a bot|sign in|authentication required|login required',text,re.I):
            self.refused='authentication required'
        elif re.search(r'HTTP Error (403|429)',text):
            self.refused=re.search(r'HTTP Error (403|429)',text).group(0)

def acquire_public(yt_dlp,vid,cap,kind,qjs,proxy,root):
    # Bube's native Python API path: a single anonymous metadata operation,
    # no external login, no CLI subprocess within Python, no downloads.
    # Default provider-supported client selection; a refusal is terminal.
    logger=PublicLogger()
    opts={'quiet':True,'no_warnings':True,'noprogress':True,'skip_download':True,
          'noplaylist':True,'socket_timeout':10,'retries':0,'extractor_retries':0,
          'check_formats':False,'logger':logger,'cachedir':normal_cache(root),
          'js_runtimes':{'quickjs':{'path':qjs}},'proxy':proxy,'format':'all',
          'remote_components':[],'plugin_dirs':[]}
    print('MTUBE_STAGE:RESOLVER_PUBLIC_REQUEST',file=sys.stderr,flush=True)
    with yt_dlp.YoutubeDL(opts) as ydl:
        info=ydl.extract_info('https://www.youtube.com/watch?v='+vid,download=False)
    if logger.refused:
        raise ValueError(logger.refused)
    result=select(info,vid,cap,kind)
    print('MTUBE_STAGE:RESOLVER_PUBLIC_RESPONSE',file=sys.stderr,flush=True)
    return result

def main():
    archive,proxy,qjs,vid,cap,kind,root=sys.argv[1:]
    if not re.fullmatch(r'[-_A-Za-z0-9]{11}',vid) or int(cap) not in (360,480,720) or kind not in ('av','audio'):
        raise ValueError('Invalid request')
    sys.path.insert(0,archive)
    import yt_dlp
    print('MTUBE_STAGE:RESOLVER_PY_READY',file=sys.stderr,flush=True)
    print(json.dumps(acquire_public(yt_dlp,vid,int(cap),kind,qjs,proxy,root)))
if __name__=='__main__':
    try: main()
    except Exception as e:
        # Only a fixed classification reaches the JS boundary; never signed URLs or secrets.
        msg=str(e)
        if re.search(r'not a bot|sign in|authentication required|login required',msg,re.I): code='authentication required'
        elif re.search(r'HTTP Error (403|429)',msg): code=re.search(r'HTTP Error (403|429)',msg).group(0)
        elif 'Requested format is not available' in msg: code='Requested format is not available'
        elif re.search(r'timed out|timeout',msg,re.I): code='timeout'
        else: code='resolver failed'
        print(code,file=sys.stderr)
        sys.exit(1)
