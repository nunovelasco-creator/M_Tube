#!/usr/bin/env python3
"""Stage opt-in PCM experiment, preserving the old OAP payload byte for byte."""
import gzip,hashlib,io,json,os,pathlib,re,shutil,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
published=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
oldplayer='m-tube-player@0.1.9.tgz'
oldsource='m-tube-ytplay-source-0.1.9.tar.gz'
pins={oldplayer:'64b19a3a2f4753075ffd0ca12ada0299f21da32f36569b55abdd80b237eae588',oldsource:'5ef98d2d78fe7502afaac71e0ce6014e7903c720b4661dea8c072d02341c08c8'}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for n,h in pins.items():
 assert sha(published/n)==h,n
 shutil.copyfile(published/n,out/n)
app=json.loads((root/'apps/m_tube/app.json').read_text())
repo=json.loads((root/'mgu-repo.json').read_text())
target=json.loads((root/'native/m-tube-player/component.json').read_text())
assert app['version']=='1.4.3' and app['autostart'] is False
assert app['id'] not in repo['apps'].get('exclude',[])
assert repo['apps']['requires']['m-tube-player']==target['version']=='0.1.10'
assert not target['units'] and not target['enable'] and not target['restart']
name='m_tube@1.4.3.tgz'
shutil.copyfile(root/'dist'/name,out/name)
with tarfile.open(out/name) as t:
 p=json.load(t.extractfile('package/package.json'))
 assert p['version']=='1.4.3' and p['mguHmi']==['ID7'] and p['license']=='GPL-3.0-only'
 for n in ('LICENSE','LICENSE-AppKit','NOTICE.md'):assert t.extractfile('package/'+n).read()==(root/n).read_bytes()
 assert not any(n.startswith('package/node_modules/oap-sdk') for n in t.getnames())
 for n in ('app.js','carlife-pcm-lease.js','progressive-playback.js','bube-installed-engine.js','aac-file.js'):assert 'package/javascript/'+n in t.getnames()
 main=t.extractfile('package/javascript/app.js').read().decode()
 assert 'continuous:true' in main and 'continuous:false' in main and 'pcmProgressive' in main and 'm-tube-ytplay-pcm' in main
q=root/'local-bube-qualification-target'
source='m-tube-pcm-source-0.1.10.tar.gz'
def add(t,n,b,mode=0o644):
 info=tarfile.TarInfo(n);info.size=len(b);info.mode=mode;info.mtime=0;t.addfile(info,io.BytesIO(b))
with (out/source).open('wb') as raw:
 with gzip.GzipFile(filename='',fileobj=raw,mode='wb',mtime=0) as gz:
  with tarfile.open(fileobj=gz,mode='w') as t:
   add(t,'COPYING',(q/'COPYING').read_bytes())
   for p in sorted((q/'corresponding-source').iterdir()):
    if p.is_file():add(t,p.name,p.read_bytes())
   add(t,'build-bube-target.py',(root/'tools/build-bube-target.py').read_bytes())
new={
 'm-tube-ytplay-pcm':(q/'m-tube-ytplay').read_bytes(),
 'm-tube-ytaudio':(q/'m-tube-ytaudio').read_bytes(),
 'PCM-SOURCES.txt':('Experimental CarLife PCM derivative. Corresponding source: '+source+' SHA256 '+sha(out/source)+'\nOriginal OAP source: '+oldsource+' SHA256 '+pins[oldsource]+'\n').encode()
}
newplayer='m-tube-player@0.1.10.tgz'
with tarfile.open(published/oldplayer) as old:
 m=json.load(old.extractfile('component.json'));assert m['version']=='0.1.9' and not m['units'] and not m['enable'] and not m['restart']
 oldfiles={f['path']:f for f in m['files']}
 payload={}
 for f in target['files']:
  n=f['path'];assert n==f['from'] and '/' not in n
  if n in new:payload[n]=new[n]
  else:
   assert {k:v for k,v in oldfiles[n].items() if k!='sha256'}==f
   member=old.getmember('files/'+n);assert member.isfile()
   payload[n]=old.extractfile(member).read()
   assert hashlib.sha256(payload[n]).hexdigest()==oldfiles[n]['sha256']
 assert set(payload)==set(oldfiles)|set(new)
 packed=dict(target);packed['files']=[dict(f,sha256=hashlib.sha256(payload[f['path']]).hexdigest()) for f in target['files']]
 with (out/newplayer).open('wb') as raw:
  with gzip.GzipFile(filename='',fileobj=raw,mode='wb',mtime=0) as gz:
   with tarfile.open(fileobj=gz,mode='w') as t:
    add(t,'component.json',json.dumps(packed,indent=2).encode())
    for f in packed['files']:add(t,'files/'+f['path'],payload[f['path']],int(f['mode'],8))
with tarfile.open(out/newplayer) as t:
 m=json.load(t.extractfile('component.json'))
 for f in m['files']:assert hashlib.sha256(t.extractfile('files/'+f['path']).read()).hexdigest()==f['sha256']
def art(n):
 p=out/n;return dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n)
c=json.loads((published/'catalog.json').read_text())
assert len(c['components'])==2
pair={(x['id'],x['version']) for x in c['components']}
assert pair in ({('m_tube','1.4.2'),('m-tube-player','0.1.9')},{('m_tube','1.4.3'),('m-tube-player','0.1.10')})
player=next(x for x in c['components'] if x['id']=='m-tube-player')
if player['version']=='0.1.9':assert player['artifact']['sha256']==pins[oldplayer]
entry=next(x for x in c['components'] if x['id']=='m_tube')
gate=os.environ.get('MTUBE_GATE_RESULT','av: NOT_RUN UNKNOWN; audio: NOT_RUN UNKNOWN')
assert re.fullmatch(r'av: [A-Z_0-9]+ [A-Z_0-9]+; audio: [A-Z_0-9]+ [A-Z_0-9]+',gate)
entry.update(version='1.4.3',title='M_Tube V1.4.3',description='Opt-in experimental CarLife PCM video playback; OAP fallback; physical validation pending. Audio-only uses OAP. Test parked only. Source metadata test: '+gate,requires=repo['apps']['requires'],artifact=art(name))
player.update(version='0.1.10',description=target['description'],artifact=art(newplayer))
shutil.copyfile(root/'apps/m_tube/icon.png',out/'m_tube.png')
assert entry['iconSha256']==sha(out/'m_tube.png')
for x in c['components']:assert x['artifact']==art(x['artifact']['name'])
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
print('App 1.4.3 and Player 0.1.10 staged; retained pinned OAP payload, PCM experiment and exact corresponding source verified.')
