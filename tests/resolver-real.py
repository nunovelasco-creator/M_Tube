#!/usr/bin/env python3
"""Real metadata test for the normal anonymous helper; no signed URLs in output.
Run on the actual authorized test network using Python 3.12 and exact Player files.
"""
import argparse,hashlib,json,pathlib,re,subprocess,sys,tempfile,time,tarfile,os
root=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument('--player',type=pathlib.Path,required=True,help='Exact published Player 0.1.7 tgz')
p.add_argument('--video',required=True,help='Public video you are authorized to test')
a=p.parse_args()
if not re.fullmatch(r'[-_A-Za-z0-9]{11}',a.video):p.error('invalid video ID')
if sys.version_info[:2]!=(3,12):p.error('Python 3.12 required')
if hashlib.sha256(a.player.read_bytes()).hexdigest()!='cae3d19c736988dfbaddc979da95ff438bcb90d97ba6de8d908c0e8daf712bd5':p.error('wrong Player package')
with tempfile.TemporaryDirectory() as tmp:
    path=pathlib.Path(tmp)
    with tarfile.open(a.player) as t:
        for name in ('yt-dlp-py312.zip','m-tube-qjs','stdlib-overlay.zip','stdlib-overlay.manifest'):
            f=path/name
            f.write_bytes(t.extractfile('files/'+name).read())
            f.chmod(0o700 if name=='m-tube-qjs' else 0o600)
    failures=[]
    for kind in ('av','audio'):
        start=time.monotonic()
        env={k:v for k,v in os.environ.items() if k in ('PATH','LANG','SSL_CERT_FILE','SSL_CERT_DIR')}
        env.update(HOME=tmp,PYTHONNOUSERSITE='1')
        try:
            r=subprocess.run([sys.executable,str(root/'apps/m_tube/bube-authorized-resolver.py'),str(path/'yt-dlp-py312.zip'),'',str(path/'m-tube-qjs'),a.video,'720',kind,tmp],capture_output=True,text=True,timeout=95,env=env)
        except subprocess.TimeoutExpired:
            print(kind+': RESOLVER_TIMEOUT',flush=True)
            failures.append(kind)
            continue
        for line in r.stderr.splitlines():
            if re.fullmatch(r'MTUBE_STAGE:[A-Z_0-9]{1,60}',line):print(kind,line,flush=True)
        if r.returncode:
            safe={'authentication required','HTTP Error 403','HTTP Error 429','Requested format is not available','timeout','resolver failed'}
            code=next((l for l in reversed(r.stderr.splitlines()) if l in safe),'resolver failed')
            print(kind+': '+code+'; '+str(round(time.monotonic()-start,3))+'s',flush=True)
            failures.append(kind)
            continue
        try:
            d=json.loads(r.stdout)
            assert d['id']==a.video and d['duration']>0 and d['formats']
            if kind=='av':assert any(f['vcodec']!='none' for f in d['formats'])
            assert any(str(f['acodec']).startswith('mp4a') for f in d['formats'])
        except (ValueError,TypeError,KeyError,AssertionError):
            print(kind+': INVALID_MEDIA_CONTRACT',flush=True)
            failures.append(kind)
            continue
        print(kind,'SOURCE_RESOLVED',round(time.monotonic()-start,3),'s; formats:',len(d['formats']),flush=True)
if failures:sys.exit('REAL_SOURCE_GATE_FAILED: '+','.join(failures))
print('Metadata test passed. This is not a physical playback test.')
