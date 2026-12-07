#!/usr/bin/env python3
"""Stage M_Tube 1.4.2 with the pinned, already published Player 0.1.9."""
import hashlib,json,os,pathlib,re,shutil,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
published=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
pins={
 'm-tube-player@0.1.9.tgz':'64b19a3a2f4753075ffd0ca12ada0299f21da32f36569b55abdd80b237eae588',
 'm-tube-ytplay-source-0.1.9.tar.gz':'5ef98d2d78fe7502afaac71e0ce6014e7903c720b4661dea8c072d02341c08c8'}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for n,h in pins.items():
 assert sha(published/n)==h,n
app=json.loads((root/'apps/m_tube/app.json').read_text())
repo=json.loads((root/'mgu-repo.json').read_text())
target=json.loads((root/'native/m-tube-player/component.json').read_text())
assert app['version']=='1.4.2' and app['autostart'] is False
assert app['id'] not in repo['apps'].get('exclude',[])
assert repo['apps']['requires']['m-tube-player']==target['version']=='0.1.9'
name='m_tube@1.4.2.tgz'
shutil.copyfile(root/'dist'/name,out/name)
with tarfile.open(out/name) as t:
 p=json.load(t.extractfile('package/package.json'))
 assert p['version']=='1.4.2' and p['mguHmi']==['ID7']
 assert p['license']=='GPL-3.0-only'
 for licensefile in ('LICENSE','LICENSE-AppKit','NOTICE.md'):
  assert t.extractfile('package/'+licensefile).read()==(root/licensefile).read_bytes()
 assert not any(n.startswith('package/node_modules/oap-sdk') for n in t.getnames())
 for n in ('app.js','google-account.js','bube-authorized-resolver.py','resolver.js','aac-file.js'):
  assert 'package/javascript/'+n in t.getnames()
 assert 'bubeApi:true,continuous:false' in t.extractfile('package/javascript/app.js').read().decode()
 assert 'function shape(payload,id,kind,quality)' in t.extractfile('package/javascript/resolver.js').read().decode()
c=json.loads((published/'catalog.json').read_text())
assert len(c['components'])==2
assert {(x['id'],x['version']) for x in c['components']} in ({('m_tube','1.2.8'),('m-tube-player','0.1.9')},{('m_tube','1.2.9'),('m-tube-player','0.1.9')},{('m_tube','1.3.0'),('m-tube-player','0.1.9')},{('m_tube','1.3.1'),('m-tube-player','0.1.9')},{('m_tube','1.3.2'),('m-tube-player','0.1.9')},{('m_tube','1.4.0'),('m-tube-player','0.1.9')},{('m_tube','1.4.1'),('m-tube-player','0.1.9')},{('m_tube','1.4.2'),('m-tube-player','0.1.9')})
player=next(x for x in c['components'] if x['id']=='m-tube-player')
newplayer='m-tube-player@0.1.9.tgz'
assert player['artifact']['name']==newplayer
assert player['artifact']['sha256']==pins[newplayer]
assert player['artifact']['size']==(published/newplayer).stat().st_size
with tarfile.open(published/newplayer) as t:
 m=json.load(t.extractfile('component.json'))
 assert m['version']=='0.1.9' and not m['units'] and not m['enable'] and not m['restart']
 assert {k:v for k,v in m.items() if k!='files'}=={k:v for k,v in target.items() if k!='files'}
 assert [{k:v for k,v in f.items() if k!='sha256'} for f in m['files']]==target['files']
 for f in m['files']:
  member=t.getmember('files/'+f['path'])
  assert member.isfile()
  assert hashlib.sha256(t.extractfile(member).read()).hexdigest()==f['sha256']
shutil.copyfile(published/newplayer,out/newplayer)
source='m-tube-ytplay-source-0.1.9.tar.gz'
shutil.copyfile(published/source,out/source)
assert sha(out/newplayer)==pins[newplayer]
assert sha(out/source)==pins[source]
def art(n):
 p=out/n
 return dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n)
entry=next(x for x in c['components'] if x['id']=='m_tube')
gate=os.environ.get('MTUBE_GATE_RESULT','av: NOT_RUN UNKNOWN; audio: NOT_RUN UNKNOWN')
assert re.fullmatch(r'av: [A-Z_0-9]+ [A-Z_0-9]+; audio: [A-Z_0-9]+ [A-Z_0-9]+',gate)
entry.update(version='1.4.2',title='M_Tube V1.4.2',description='Wheel notification and diagnostic update; experimental opt-in fragmented AAC head via native OAP; classified fallback. Progressive PCM not enabled. Source metadata test: '+gate+'. Physical playback unverified. Parked video only.',requires=repo['apps']['requires'],artifact=art(name))
player.update(version='0.1.9',artifact=art(newplayer))
shutil.copyfile(root/'apps/m_tube/icon.png',out/'m_tube.png')
assert entry['iconSha256']==sha(out/'m_tube.png')
for x in c['components']:
 assert x['artifact']==art(x['artifact']['name'])
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
print('App 1.4.2 and Player 0.1.9 staged; identical native payloads and GPL source verified.')
