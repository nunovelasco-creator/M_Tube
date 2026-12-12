#!/usr/bin/env python3
"""Stage a version-matched pair without modifying PCM or Player entries."""
import copy,hashlib,json,pathlib,re,shutil,sys,tarfile
version,candidate,previous,out=sys.argv[1:]
candidate,previous,out=map(pathlib.Path,(candidate,previous,out))
out.mkdir(exist_ok=True)
assert re.fullmatch(r'\d+\.\d+\.\d+',version)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
old=json.loads((previous/'catalog.json').read_text());assert old['schema']==2
entries=old['components'];assert len(entries)==4 and {x['id'] for x in entries}=={'m_tube','m_tube_g','m_tube_pcm','m-tube-player'}
assert next(x for x in entries if x['id']=='m-tube-player')['version']=='1.2.0'
c=copy.deepcopy(old)
for app in ('m_tube','m_tube_g'):
    n=f'{app}@{version}.tgz'; p=candidate/n
    with tarfile.open(p) as t:
        m=json.load(t.extractfile('package/package.json'));assert m['name']==app and m['version']==version and m['license']=='GPL-3.0-only'
    entry=next(x for x in c['components'] if x['id']==app)
    assert entry['requires']['m-tube-player']=='1.2.0'
    if entry['version']==version:
        # Never overwrite an already published version. The current standard V1.6.7 predates the shared Google QR additions.
        continue
    assert tuple(map(int,entry['version'].split('.')))<tuple(map(int,version.split('.'))),'Refuse downgrade'
    shutil.copyfile(p,out/n)
    entry.update(version=version,title=('M_Tube V1.7'+('G' if app=='m_tube_g' else '')) if version=='1.7.0' else 'M_Tube V'+version+(' G' if app=='m_tube_g' else ''),description=('Google account edition; official device authorization and local QR. ' if app=='m_tube_g' else 'Standard edition. ')+'Four engine modes, original TubeHaus V12 WEB core (experimental), external HTTPS server and pairing, DKOMBI/HUD controls and Player 1.2.0. Physical validation pending.',artifact=dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n))
assert all(x['version']==version for x in c['components'] if x['id'] in ('m_tube','m_tube_g'))
assert [x for x in entries if x['id'] not in ('m_tube','m_tube_g')]==[x for x in c['components'] if x['id'] not in ('m_tube','m_tube_g')]
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
shutil.copyfile(previous/'catalog.json',out/('catalog-before-pair-'+version+'.json'))
