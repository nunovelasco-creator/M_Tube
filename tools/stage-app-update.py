#!/usr/bin/env python3
"""Stage app-only validation with the exact existing published Player 0.1.7."""
import hashlib,json,pathlib,shutil,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
published=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
pins={
 'catalog.json':'c3fbbb17a38b10724c2b6574026e30725a77c54ba4e7784ecb8b30f55ef930a2',
 'm-tube-player@0.1.7.tgz':'cae3d19c736988dfbaddc979da95ff438bcb90d97ba6de8d908c0e8daf712bd5',
 'm-tube-ytplay-source-0.1.7.tar.gz':'5ef98d2d78fe7502afaac71e0ce6014e7903c720b4661dea8c072d02341c08c8'}
for n,h in pins.items():
 assert hashlib.sha256((published/n).read_bytes()).hexdigest()==h,n
app=json.loads((root/'apps/m_tube/app.json').read_text())
repo=json.loads((root/'mgu-repo.json').read_text())
assert app['version']=='1.2.0' and app['autostart'] is False
assert app['id'] in repo['apps']['exclude']
assert repo['apps']['requires']['m-tube-player']=='0.1.7'
name='m_tube@1.2.0.tgz'
shutil.copyfile(root/'dist'/name,out/name)
with tarfile.open(out/name) as t:
 p=json.load(t.extractfile('package/package.json'))
 assert p['version']=='1.2.0' and p['mguHmi']==['ID7']
 assert not any(n.startswith('package/node_modules/oap-sdk') for n in t.getnames())
 for n in ('app.js','google-account.js','bube-authorized-resolver.py','resolver.js','aac-file.js'):
  assert 'package/javascript/'+n in t.getnames()
 assert 'bubeApi:true,continuous:false' in t.extractfile('package/javascript/app.js').read().decode()
 assert 'function shape(payload,id,kind,quality)' in t.extractfile('package/javascript/resolver.js').read().decode()
c=json.loads((published/'catalog.json').read_text())
player=next(x for x in c['components'] if x['id']=='m-tube-player')
assert player['version']=='0.1.7' and player['artifact']['sha256']==pins['m-tube-player@0.1.7.tgz']
for n in pins:
 if n!='catalog.json':shutil.copyfile(published/n,out/n)
with tarfile.open(out/'m-tube-player@0.1.7.tgz') as t:
 m=json.load(t.extractfile('component.json'))
 assert m['version']=='0.1.7' and not m['units'] and not m['enable'] and not m['restart']
 for f in m['files']:
  assert hashlib.sha256(t.extractfile('files/'+f['path']).read()).hexdigest()==f['sha256']
def art(n):
 p=out/n
 return dict(name=n,size=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n)
entry=next(x for x in c['components'] if x['id']=='m_tube')
entry.update(version='1.2.0',title='M_Tube V1.2.0 (development candidate)',description='App-only contract validation. Real provider playback unverified. Parked video only.',artifact=art(name))
player['artifact']=art('m-tube-player@0.1.7.tgz')
shutil.copyfile(root/'apps/m_tube/icon.png',out/'m_tube.png')
assert entry['iconSha256']==hashlib.sha256((out/'m_tube.png').read_bytes()).hexdigest()
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
shutil.copyfile(root/'V1.2.0-VALIDATION.md',out/'V1.2.0-VALIDATION.md')
print('App 1.2.0 staged; exact immutable Player 0.1.7 and corresponding GPL source retained.')
