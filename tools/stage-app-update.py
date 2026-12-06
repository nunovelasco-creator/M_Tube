#!/usr/bin/env python3
"""Stage M_Tube 1.2.2 and repackage the pinned Player 0.1.8 as 0.1.9."""
import gzip,hashlib,io,json,os,pathlib,re,shutil,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
published=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
pins={
 'm-tube-player@0.1.8.tgz':'2fbd6b7c965c3be712c47e534d8520fb3e0e33ab2db51b57b0755b97f31b3ce9',
 'm-tube-ytplay-source-0.1.8.tar.gz':'5ef98d2d78fe7502afaac71e0ce6014e7903c720b4661dea8c072d02341c08c8'}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for n,h in pins.items():
 assert sha(published/n)==h,n
app=json.loads((root/'apps/m_tube/app.json').read_text())
repo=json.loads((root/'mgu-repo.json').read_text())
target=json.loads((root/'native/m-tube-player/component.json').read_text())
assert app['version']=='1.2.2' and app['autostart'] is False
assert app['id'] not in repo['apps'].get('exclude',[])
assert repo['apps']['requires']['m-tube-player']==target['version']=='0.1.9'
name='m_tube@1.2.2.tgz'
shutil.copyfile(root/'dist'/name,out/name)
with tarfile.open(out/name) as t:
 p=json.load(t.extractfile('package/package.json'))
 assert p['version']=='1.2.2' and p['mguHmi']==['ID7']
 assert p['license']=='GPL-3.0-only'
 for licensefile in ('LICENSE','LICENSE-AppKit','NOTICE.md'):
  assert t.extractfile('package/'+licensefile).read()==(root/licensefile).read_bytes()
 assert not any(n.startswith('package/node_modules/oap-sdk') for n in t.getnames())
 for n in ('app.js','google-account.js','bube-authorized-resolver.py','resolver.js','aac-file.js'):
  assert 'package/javascript/'+n in t.getnames()
 assert 'bubeApi:true,continuous:false' in t.extractfile('package/javascript/app.js').read().decode()
 assert 'function shape(payload,id,kind,quality)' in t.extractfile('package/javascript/resolver.js').read().decode()
c=json.loads((published/'catalog.json').read_text())
assert {(x['id'],x['version']) for x in c['components']}=={('m_tube','1.2.1'),('m-tube-player','0.1.8')}
player=next(x for x in c['components'] if x['id']=='m-tube-player')
assert player['artifact']['sha256']==pins['m-tube-player@0.1.8.tgz']
newplayer='m-tube-player@0.1.9.tgz'
with tarfile.open(published/'m-tube-player@0.1.8.tgz') as old:
 m=json.load(old.extractfile('component.json'))
 assert m['version']=='0.1.8' and not m['units'] and not m['enable'] and not m['restart']
 assert {k:v for k,v in m.items() if k not in ('version','files')}=={k:v for k,v in target.items() if k not in ('version','files')}
 assert [{k:v for k,v in f.items() if k!='sha256'} for f in m['files']]==target['files']
 m['version']='0.1.9'
 with (out/newplayer).open('wb') as raw:
  with gzip.GzipFile(filename='',fileobj=raw,mode='wb',mtime=0) as gz:
   with tarfile.open(fileobj=gz,mode='w') as new:
    data=json.dumps(m,indent=2).encode()
    ti=tarfile.TarInfo('component.json');ti.size=len(data);ti.mode=0o644
    new.addfile(ti,io.BytesIO(data))
    for f in m['files']:
     n='files/'+f['path']
     data=old.extractfile(n).read()
     assert hashlib.sha256(data).hexdigest()==f['sha256']
     ti=tarfile.TarInfo(n);ti.size=len(data);ti.mode=int(f['mode'],8)
     new.addfile(ti,io.BytesIO(data))
with tarfile.open(out/newplayer) as t:
 m=json.load(t.extractfile('component.json'))
 assert m['version']=='0.1.9'
 for f in m['files']:
  assert hashlib.sha256(t.extractfile('files/'+f['path']).read()).hexdigest()==f['sha256']
shutil.copyfile(published/'m-tube-ytplay-source-0.1.8.tar.gz',out/'m-tube-ytplay-source-0.1.9.tar.gz')
assert sha(out/'m-tube-ytplay-source-0.1.9.tar.gz')==pins['m-tube-ytplay-source-0.1.8.tar.gz']
def art(n):
 p=out/n
 return dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n)
entry=next(x for x in c['components'] if x['id']=='m_tube')
gate=os.environ.get('MTUBE_GATE_RESULT','av: NOT_RUN UNKNOWN; audio: NOT_RUN UNKNOWN')
assert re.fullmatch(r'av: [A-Z_0-9]+ [A-Z_0-9]+; audio: [A-Z_0-9]+ [A-Z_0-9]+',gate)
entry.update(version='1.2.2',title='M_Tube V1.2.2',description='Acquisition implemented. Source metadata test: '+gate+'. Physical playback unverified. Parked video only.',requires=repo['apps']['requires'],artifact=art(name))
player.update(version='0.1.9',artifact=art(newplayer))
shutil.copyfile(root/'apps/m_tube/icon.png',out/'m_tube.png')
assert entry['iconSha256']==sha(out/'m_tube.png')
for x in c['components']:
 assert x['artifact']==art(x['artifact']['name'])
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
print('App 1.2.2 and Player 0.1.9 staged; identical native payloads and GPL source verified.')
