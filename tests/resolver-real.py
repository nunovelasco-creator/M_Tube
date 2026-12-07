#!/usr/bin/env python3
"""Real metadata test for the normal anonymous helper; no signed URLs in output."""
import argparse,hashlib,json,pathlib,re,subprocess,sys,tempfile,tarfile,os
root=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument('--player',type=pathlib.Path,help='Supported Player tgz (default: native/m-tube-player)')
p.add_argument('--video',default='dQw4w9WgXcQ',help='Public video you are authorized to test')
a=p.parse_args()
if not re.fullmatch(r'[-_A-Za-z0-9]{11}',a.video):p.error('invalid video ID')
if sys.version_info[:2]!=(3,12):print('WARNING: Python 3.12 recommended; using the source archive when available.',flush=True)
phases={'VISITOR','QUICK','LONG'}
codes={'AUTH_REQUIRED','HTTP_403','HTTP_429','TLS','TIMEOUT','FORMAT','RESTRICTED','INVALID_RESPONSE','FAILED'}
terminal={'authentication required':'AUTH_REQUIRED','HTTP Error 403':'HTTP_403','HTTP Error 429':'HTTP_429','Requested format is not available':'FORMAT','timeout':'TIMEOUT','resolver failed':'FAILED'}

def line(kind,phase,code):
    print(f'{kind}: {phase} {code}',flush=True)

def prepare(path):
    names=('yt-dlp','yt-dlp-py312.zip','m-tube-qjs')
    if a.player:
        with tarfile.open(a.player) as t:
            manifest=json.load(t.extractfile('component.json'))
            if manifest.get('id')!='m-tube-player' or manifest.get('version') not in ('0.1.7','0.1.8','0.1.9','0.1.10','1.2.0'):
                raise ValueError('unsupported Player')
            entries={f['path']:f for f in manifest['files']}
            for name in names:
                if name not in entries:continue
                member=t.getmember('files/'+name)
                if not member.isfile():raise ValueError('invalid member')
                data=t.extractfile(member).read()
                if hashlib.sha256(data).hexdigest()!=entries[name].get('sha256'):raise ValueError('bad file digest')
                (path/name).write_bytes(data)
    else:
        source=root/'native/m-tube-player'
        manifest=json.loads((source/'component.json').read_text())
        if manifest.get('id')!='m-tube-player' or manifest.get('version') not in ('0.1.7','0.1.8','0.1.9','0.1.10','1.2.0'):
            raise ValueError('unsupported local Player')
        for name in names:
            f=source/name
            if f.is_file():(path/name).write_bytes(f.read_bytes())
    archive=path/'yt-dlp-py312.zip' if sys.version_info[:2]==(3,12) and (path/'yt-dlp-py312.zip').is_file() else path/'yt-dlp'
    qjs=path/'m-tube-qjs'
    if not archive.is_file() or not qjs.is_file():raise ValueError('missing runtime')
    qjs.chmod(0o700)
    return archive,qjs

def run(kind,archive,qjs,tmp):
    env={k:v for k,v in os.environ.items() if k in ('PATH','LANG','SSL_CERT_FILE','SSL_CERT_DIR')}
    env.update(HOME=tmp,PYTHONNOUSERSITE='1')
    try:
        r=subprocess.run([sys.executable,str(root/'apps/m_tube/bube-authorized-resolver.py'),str(archive),'',str(qjs),a.video,'720',kind,tmp],capture_output=True,text=True,timeout=95,env=env)
    except subprocess.TimeoutExpired:
        line(kind,'RESOLVER','TIMEOUT');return False
    except OSError:
        line(kind,'SETUP','EXEC_FAILED');return False
    phase='RESOLVER';code='FAILED'
    for msg in r.stderr.splitlines():
        if re.fullmatch(r'MTUBE_STAGE:[A-Z_0-9]{1,60}',msg):
            print(kind,msg,flush=True)
        for part in phases:
            prefix='MTUBE_STAGE:RESOLVER_'+part+'_'
            if msg.startswith(prefix) and msg[len(prefix):] in codes:
                phase=part;code=msg[len(prefix):]
    if r.returncode:
        last=next((terminal[m] for m in reversed(r.stderr.splitlines()) if m in terminal),'FAILED')
        line(kind,phase,last if last!='FAILED' else code);return False
    try:
        d=json.loads(r.stdout)
        assert d['id']==a.video and d['duration']>0 and d['formats']
        if kind=='av':assert any(f['vcodec']!='none' for f in d['formats'])
        assert any(str(f['acodec']).startswith('mp4a') for f in d['formats'])
    except (ValueError,TypeError,KeyError,AssertionError):
        line(kind,'CONTRACT','INVALID_MEDIA_CONTRACT');return False
    line(kind,'CONTRACT','SOURCE_RESOLVED');return True

with tempfile.TemporaryDirectory() as tmp:
    try:
        archive,qjs=prepare(pathlib.Path(tmp))
    except (OSError,ValueError,KeyError,TypeError,AttributeError,tarfile.TarError):
        for kind in ('av','audio'):line(kind,'SETUP','INVALID_PLAYER')
        sys.exit(1)
    results=[run(kind,archive,qjs,tmp) for kind in ('av','audio')]
if not all(results):sys.exit(1)
print('Metadata test passed. This is not a physical playback test.')
