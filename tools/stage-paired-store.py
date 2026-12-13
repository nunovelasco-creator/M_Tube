#!/usr/bin/env python3
"""Stage a version-matched pair without modifying PCM or Player entries."""
import copy,hashlib,json,pathlib,re,shutil,sys,tarfile
version,candidate,previous,out=sys.argv[1:]
candidate,previous,out=map(pathlib.Path,(candidate,previous,out))
out.mkdir(exist_ok=True)
assert re.fullmatch(r'\d+\.\d+\.\d+',version)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
old=json.loads((previous/'catalog.json').read_text());assert old['schema']==2
entries=old['components'];assert {x['id'] for x in entries} in ({'m_tube','m_tube_g','m_tube_pcm','m-tube-player'},{'m_tube','m_tube_g','m_tube_pcm','m-tube-player','m-tube-sabr-player'}) and len(entries)==len({x['id'] for x in entries})
assert next(x for x in entries if x['id']=='m-tube-player')['version']=='1.2.0'
c=copy.deepcopy(old)
if version=='1.7.0':
    n='m-tube-sabr-player@1.0.0.tgz'; p=candidate/n
    with tarfile.open(p) as t:
        m=json.load(t.extractfile('component.json'));assert m['id']=='m-tube-sabr-player' and m['version']=='1.0.0' and m['kind']=='tool' and not m['units'] and not m['enable'] and not m['restart']
        for f in m['files']:assert hashlib.sha256(t.extractfile('files/'+f['path']).read()).hexdigest()==f['sha256']
    tool=next((x for x in c['components'] if x['id']=='m-tube-sabr-player'),None)
    if tool is None:
        tool=copy.deepcopy(next(x for x in entries if x['id']=='m-tube-player'))
        tool.update(id='m-tube-sabr-player',version='1.0.0',title='M_Tube SABR Player 1.0',description='Dedicated TubeHaus playback controller; optional experimental SABR transport. Requires Player 1.2.0.',requires={'m-tube-player':'1.2.0'},artifact=dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n))
        c['components'].append(tool);shutil.copyfile(p,out/n)
    else:assert tool['version']=='1.0.0' and tool['artifact']['sha256']==sha(p),'Refuse replacement of published player'
if version in ('1.7.1','1.7.2'):
    tool=next(x for x in entries if x['id']=='m-tube-sabr-player');assert tool['version']=='1.0.0' and tool['requires']['m-tube-player']=='1.2.0'
for app in ('m_tube','m_tube_g'):
    n=f'{app}@{version}.tgz'; p=candidate/n
    with tarfile.open(p) as t:
        m=json.load(t.extractfile('package/package.json'));assert m['name']==app and m['version']==version and m['license']=='GPL-3.0-only'
    entry=next(x for x in c['components'] if x['id']==app)
    assert entry['requires']['m-tube-player']=='1.2.0'
    if version in ('1.7.0','1.7.1','1.7.2','1.7.3'):entry['requires']['m-tube-sabr-player']='1.0.0'
    if entry['version']==version:
        # Never overwrite an already published version. The current standard V1.6.7 predates the shared Google QR additions.
        continue
    assert tuple(map(int,entry['version'].split('.')))<tuple(map(int,version.split('.'))),'Refuse downgrade'
    shutil.copyfile(p,out/n)
    entry.update(version=version,title=('M_Tube V1.7'+('G' if app=='m_tube_g' else '')) if version=='1.7.0' else 'M_Tube V'+version+('G' if app=='m_tube_g' else '') if version in ('1.7.1','1.7.2') else 'M_Tube V'+version+(' G' if app=='m_tube_g' else ''),description=('Google account edition; official device authorization and local QR. ' if app=='m_tube_g' else 'Standard edition. ')+('TubeHaus V12 reason classification, persistent diagnostics and external HTTPS server error handling. Physical validation pending.' if version=='1.7.2' else 'TubeHaus V12 response diagnostics and single authorized WEB player request. Physical validation pending.' if version=='1.7.1' else 'Four engine modes, original TubeHaus V12 WEB core (experimental), external HTTPS server and pairing, DKOMBI/HUD controls and Player 1.2.0. Physical validation pending.'),artifact=dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n))
assert all(x['version']==version for x in c['components'] if x['id'] in ('m_tube','m_tube_g'))
assert [x for x in entries if x['id'] not in ('m_tube','m_tube_g','m-tube-sabr-player')]==[x for x in c['components'] if x['id'] not in ('m_tube','m_tube_g','m-tube-sabr-player')]
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
shutil.copyfile(previous/'catalog.json',out/('catalog-before-pair-'+version+'.json'))
