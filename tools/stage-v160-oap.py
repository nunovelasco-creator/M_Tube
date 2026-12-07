#!/usr/bin/env python3
"""App-only progressive OAP and diagnostics update. Preserve exact published native payloads."""
import hashlib,json,os,pathlib,re,shutil,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
published=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
pins={
'm-tube-player@0.1.9.tgz':'64b19a3a2f4753075ffd0ca12ada0299f21da32f36569b55abdd80b237eae588',
'm-tube-ytplay-source-0.1.9.tar.gz':'5ef98d2d78fe7502afaac71e0ce6014e7903c720b4661dea8c072d02341c08c8',
'm-tube-player@0.1.10.tgz':'621a8fb6a12800fb4b5fde1172e4f00453ef8d4c5bad124583f6d28e4a5a7130',
'm-tube-pcm-source-0.1.10.tar.gz':'26e2b69c74f2bed703946ac385eb1dd76b846e61eb380e5299936d4ddbc7eff4'}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for n,h in pins.items():
 assert sha(published/n)==h,n
 shutil.copyfile(published/n,out/n)
name='m_tube@1.6.0.tgz'
shutil.copyfile(root/'dist'/name,out/name)
with tarfile.open(out/name) as t:
 p=json.load(t.extractfile('package/package.json'))
 assert p['version']=='1.6.0' and p['license']=='GPL-3.0-only' and p['mguHmi']==['ID7']
 for n in ('LICENSE','LICENSE-AppKit','NOTICE.md'):assert t.extractfile('package/'+n).read()==(root/n).read_bytes()
 assert not any(n.startswith('package/node_modules/oap-sdk') for n in t.getnames())
 s=t.extractfile('package/javascript/screen.js').read().decode()
 assert "'pcmProgressive','oapProgressive'" in s
 main=t.extractfile('package/javascript/app.js').read().decode()
 assert 'continuous:true' in main and 'continuous:false' in main
 assert 'hud-position-editor' in s and 'package/javascript/hud-position-editor.js' in t.getnames()
 assert 'package/javascript/bube-ffmpeg-audio.js' in t.getnames()
 for n in ('next-track-prebuffer.js','user-manual.js','m-progress.js'):assert 'package/javascript/'+n in t.getnames()
 assert t.extractfile('package/javascript/audio-https-reader.py').read()==(root/'apps/m_tube/audio-https-reader.py').read_bytes()
def art(n):
 p=out/n;return dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n)
c=json.loads((published/'catalog.json').read_text())
assert len(c['components'])==2
assert {(x['id'],x['version']) for x in c['components']} in ({('m_tube','1.4.3'),('m-tube-player','0.1.10')},{('m_tube','1.4.4'),('m-tube-player','0.1.10')},{('m_tube','1.4.5'),('m-tube-player','0.1.10')},{('m_tube','1.4.6'),('m-tube-player','0.1.10')},{('m_tube','1.4.7'),('m-tube-player','0.1.10')},{('m_tube','1.4.8'),('m-tube-player','0.1.10')},{('m_tube','1.4.9'),('m-tube-player','0.1.10')},{('m_tube','1.5.0'),('m-tube-player','0.1.10')},{('m_tube','1.5.1'),('m-tube-player','0.1.10')},{('m_tube','1.5.2'),('m-tube-player','0.1.10')},{('m_tube','1.5.3'),('m-tube-player','0.1.10')},{('m_tube','1.5.6'),('m-tube-player','0.1.10')},{('m_tube','1.5.7'),('m-tube-player','0.1.10')},{('m_tube','1.5.8'),('m-tube-player','0.1.10')},{('m_tube','1.5.9'),('m-tube-player','0.1.10')})
player=next(x for x in c['components'] if x['id']=='m-tube-player')
assert player['artifact']==art('m-tube-player@0.1.10.tgz')
with tarfile.open(out/'m-tube-player@0.1.10.tgz') as t:
 m=json.load(t.extractfile('component.json'));assert m['version']=='0.1.10' and not m['units'] and not m['enable'] and not m['restart']
 for f in m['files']:assert hashlib.sha256(t.extractfile('files/'+f['path']).read()).hexdigest()==f['sha256']
entry=next(x for x in c['components'] if x['id']=='m_tube')
gate=os.environ.get('MTUBE_GATE_RESULT','av: NOT_RUN UNKNOWN; audio: NOT_RUN UNKNOWN')
assert re.fullmatch(r'av: [A-Z_0-9]+ [A-Z_0-9]+; audio: [A-Z_0-9]+ [A-Z_0-9]+',gate)
entry.update(version='1.6.0',title='M_Tube V1.6.0',description='Clean fullscreen with iDrive zoom, independent library and histories, real queue and bounded next-track AAC preparation, in-app offline guide, M gradient and measured ellipsis. AV sync hysteresis, bounded video recovery and independent HUD/DKOMBI metadata clock. Fullscreen zoom touch inside app-owned area, outside native back column. Fullscreen video without track buttons, persistent crop-to-fill and HUD card size controls. Optional Bube FFmpeg AAC fragment consumer with existing BMW OAP output; parallel startup and latency metrics. Visual HUD position editor with touch dragging and fine directional adjustment; classified Python HTTPS diagnostics. Track controls, independent HUD metadata, bounded fine placement, verified wheel fallback and earlier PCM preflight. Alternate opt-in Python HTTPS audio client and faster validated AAC prefix checks; explicit combined MP4 test (no silent separate-stream fallback), single-transfer (complete local cache before playback), relay local-cancellation isolation and experimental same-route AAC replacement and confirmed release fallback, ordinary and fragmented validated OAP AAC prefixes, wheel focus refresh and touch search. No new PCM service; physical validation pending. Test parked only. Source metadata test: '+gate,artifact=art(name))
shutil.copyfile(root/'apps/m_tube/icon.png',out/'m_tube.png')
assert entry['iconSha256']==sha(out/'m_tube.png')
for x in c['components']:assert x['artifact']==art(x['artifact']['name'])
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
print('V1.6.0 OAP and diagnostics staged; unchanged pinned Player 0.1.10 and source verified.')
