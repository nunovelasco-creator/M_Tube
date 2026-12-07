#!/usr/bin/env python3
"""Stage one edition, preserving the other and a single compatible Player."""
import copy,hashlib,json,pathlib,re,shutil,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
candidate,previous,out=map(pathlib.Path,sys.argv[1:4])
edition=sys.argv[4]
assert edition in ('standard','google')
out.mkdir(parents=True,exist_ok=True)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
names={'m_tube@1.6.1.tgz','m_tube_g@1.6.1.tgz','m-tube-player@1.2.0.tgz','player-1.2-source.tar.gz','m-tube-pcm-source-0.1.10.tar.gz'}
verified={}
for line in (candidate/'SHA256SUMS').read_text().splitlines():
    digest,name=line.split()
    assert name in names and re.fullmatch('[a-f0-9]{64}',digest) and name not in verified
    assert sha(candidate/name)==digest,name
    verified[name]=digest
assert set(verified)==names
for name in sorted(names|{'m_tube_g.png'}):shutil.copyfile(candidate/name,out/name)
shutil.copyfile(root/'apps/m_tube/icon.png',out/'m_tube.png')
old=json.loads((previous/'catalog.json').read_text())
assert old['schema']==2
old_pairs={(x['id'],x['version']) for x in old['components']}
assert old_pairs in (
    {('m_tube','1.5.9'),('m-tube-player','0.1.10')},
    {('m_tube','1.6.0'),('m-tube-player','0.1.10')},
    {('m_tube','1.6.1'),('m-tube-player','1.2.0')},
    {('m_tube','1.6.1'),('m_tube_g','1.6.1'),('m-tube-player','1.2.0')})
assert len(old['components'])==len(old_pairs)
if edition=='google' and ('m_tube','1.6.1') not in old_pairs:
    raise SystemExit('Publish standard V1.6.1 with Player 1.2.0 first; older standard edition requires Player 0.1.10.')
c=copy.deepcopy(old)
normal=next(x for x in c['components'] if x['id']=='m_tube')
player=next(x for x in c['components'] if x['id']=='m-tube-player')
assert normal['icon']=='m_tube.png' and normal['iconSha256']==sha(out/'m_tube.png')
def art(n):
    p=out/n
    return dict(name=n,size=p.stat().st_size,sha256=sha(p),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+n)
for app,flag,version in [('m_tube','google:false','V1.6.1'),('m_tube_g','google:true','V1.6.G')]:
    with tarfile.open(out/(app+'@1.6.1.tgz')) as t:
        p=json.load(t.extractfile('package/package.json'))
        assert p['name']==app and p['version']=='1.6.1' and p['license']=='GPL-3.0-only'
        assert p['mguHmi']==['ID7']
        assert flag in t.extractfile('package/javascript/edition.js').read().decode()
        assert version in t.extractfile('package/javascript/version.js').read().decode()
        assert {'package/LICENSE','package/LICENSE-AppKit','package/NOTICE.md'} <= set(t.getnames())
        assert not any('google-oauth.json' in n for n in t.getnames())
        assert not any(n.startswith('package/node_modules/oap-sdk') for n in t.getnames())
with tarfile.open(out/'m-tube-player@1.2.0.tgz') as t:
    m=json.load(t.extractfile('component.json'))
    assert m['version']=='1.2.0' and not m['units'] and not m['enable'] and not m['restart']
    assert {'m-tube-ytplay','m-tube-ytplay-pcm','m-tube-ytaudio','PCM-SOURCES.txt'} <= {f['path'] for f in m['files']}
    for f in m['files']:assert hashlib.sha256(t.extractfile('files/'+f['path']).read()).hexdigest()==f['sha256']
    assert sha(out/'m-tube-pcm-source-0.1.10.tar.gz') in t.extractfile('files/PCM-SOURCES.txt').read().decode()
    assert 'player-1.2-source.tar.gz' in t.extractfile('files/BUBE-SOURCES.txt').read().decode()
if edition=='standard':
    normal.update(version='1.6.1',title='M_Tube V1.6.1',description='Standard edition without Google account. Adaptive Player 1.2, instant media selection cards, M palette, measured cache, proportional wallpapers, independent collections and one Settings page. Physical vehicle validation pending. Video test parked only.',artifact=art('m_tube@1.6.1.tgz'))
    normal['requires']['m-tube-player']='1.2.0'
    player.update(version='1.2.0',description='Shared adaptive Player 1.2. Host and target ABI build validated; physical MGU qualification pending.',artifact=art('m-tube-player@1.2.0.tgz'))
else:
    assert normal['artifact']==art('m_tube@1.6.1.tgz')
    assert player['artifact']==art('m-tube-player@1.2.0.tgz')
    google=copy.deepcopy(normal)
    google.update(id='m_tube_g',title='M_Tube G V1.6.G',description='Experimental independent Google account edition. Official device OAuth and QR code; private OAuth client provisioning required. Live account login and persistent session not qualified. Not affiliated with Google. Video test parked only.',artifact=art('m_tube_g@1.6.1.tgz'),icon='m_tube_g.png',iconSha256=sha(out/'m_tube_g.png'))
    index=next((i for i,x in enumerate(c['components']) if x['id']=='m_tube_g'),None)
    if index is None:c['components'].insert(c['components'].index(normal)+1,google)
    else:c['components'][index]=google
assert len(c['components'])==len({x['id'] for x in c['components']})
assert all(x['artifact']==art(x['artifact']['name']) for x in c['components'])
assert all(x['requires']['m-tube-player']=='1.2.0' for x in c['components'] if x['id']!='m-tube-player')
for x in c['components']:
    if x['id']!='m-tube-player':assert x['iconSha256']==sha(out/x['icon'])
(out/'catalog.json').write_text(json.dumps(c,indent=2)+'\n')
shutil.copyfile(previous/'catalog.json',out/'catalog-before-v161.json')
print(edition+' edition verified; other entries preserved; catalogue staged, not published.')
