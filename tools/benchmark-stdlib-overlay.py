#!/usr/bin/env python3
import pathlib
import statistics
import subprocess
import sys
import time

root=pathlib.Path(__file__).resolve().parents[1]
source,overlay,archive=map(lambda p:str(pathlib.Path(p).resolve()),sys.argv[1:])
script=r"""
import sys,os
source,overlay,archive,helper,mode=sys.argv[1:]
# Reproduce the Store's source-only stdlib path with the pinned interpreter.
lib=os.path.join(sys.base_prefix,'lib','python3.12')
sys.path=[source if os.path.realpath(p)==os.path.realpath(lib) else p for p in sys.path]
sys.path.insert(0,helper)
import resolver_stdlib
if mode=='compiled':assert resolver_stdlib.activate(overlay,source)
if mode=='mismatch':
    assert not resolver_stdlib.activate(overlay,source+'.invalid')
    assert source in sys.path
    print('fallback verified')
    sys.exit(0)
sys.path.insert(0,archive)
import yt_dlp
import yt_dlp.extractor.youtube
from yt_dlp import YoutubeDL
with YoutubeDL({'quiet':True,'no_warnings':True,'cachedir':False,'skip_download':True,'check_formats':False}):
    pass
import http.cookiejar
assert http.cookiejar.__file__.startswith(os.path.join(overlay,'stdlib-overlay.zip') if mode=='compiled' else source),http.cookiejar.__file__
print(yt_dlp.version.__version__)
"""
def run(mode):
    start=time.monotonic()
    p=subprocess.run([sys.executable,'-I','-c',script,source,overlay,archive,str(root/'apps/m_tube'),mode],check=True,capture_output=True,text=True)
    return time.monotonic()-start,p.stdout.strip()
assert run('mismatch')[1]=='fallback verified'
results={}
for mode in ('original','compiled'):
    samples=[run(mode) for _ in range(5)]
    assert len({v for _,v in samples})==1
    results[mode]=statistics.median(t for t,_ in samples)
    print(mode,round(results[mode]*1000,1),'ms',samples[0][1])
print('Includes verification cost; no real media request. Improvement:',round(100*(1-results['compiled']/results['original']),1),'percent')
