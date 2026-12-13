#!/usr/bin/env python3
"""Verify the independently installed tool, rolling buffer and Store dependency staging."""
import hashlib,json,pathlib,subprocess,tarfile,tempfile
root=pathlib.Path(__file__).resolve().parents[1]
dist=root/'dist'
version=json.loads((root/'apps/m_tube/app.json').read_text())['version']
with tempfile.TemporaryDirectory() as d:
    tmp=pathlib.Path(d);tool=tmp/'tool';tool.mkdir()
    with tarfile.open(dist/'m-tube-sabr-player@1.0.0.tgz') as t:
        m=json.load(t.extractfile('component.json'))
        assert m['id']=='m-tube-sabr-player' and m['version']=='1.0.0' and not m['units'] and not m['enable'] and not m['restart']
        for f in m['files']:
            b=t.extractfile('files/'+f['path']).read()
            assert hashlib.sha256(b).hexdigest()==f['sha256']
            (tool/f['path']).write_bytes(b)
    subprocess.run(['node',str(root/'tests/sabr-player-package-v17.js'),str(tool)],cwd=root,check=True)
    prev=tmp/'previous';prev.mkdir()
    pcm={'id':'m_tube_pcm','version':'1.6.9','requires':{'m-tube-player':'1.2.0'}}
    player={'id':'m-tube-player','kind':'tool','version':'1.2.0','requires':{},'artifact':{'name':'unchanged'}}
    old={'schema':2,'components':[pcm,player]+[{'id':i,'version':'1.6.14','requires':{'m-tube-player':'1.2.0'}} for i in ('m_tube','m_tube_g')]}
    if version in ('1.7.1','1.7.2','1.7.3'):
        existing={'id':'m-tube-sabr-player','version':'1.0.0','requires':{'m-tube-player':'1.2.0'},'artifact':{'name':'existing-player','sha256':'preserved'}}
        old['components'].append(existing)
        for entry in old['components']:
            if entry['id'] in ('m_tube','m_tube_g'):entry['version']='1.7.1' if version=='1.7.2' else '1.7.0';entry['requires']['m-tube-sabr-player']='1.0.0'
    (prev/'catalog.json').write_text(json.dumps(old))
    out=tmp/'staged'
    subprocess.run(['python3',str(root/'tools/stage-paired-store.py'),version,str(dist),str(prev),str(out)],check=True)
    entries={x['id']:x for x in json.loads((out/'catalog.json').read_text())['components']}
    assert entries['m_tube_pcm']==pcm and entries['m-tube-player']==player
    for app in ('m_tube','m_tube_g'):assert entries[app]['requires']['m-tube-sabr-player']=='1.0.0'
    assert entries['m-tube-sabr-player']['requires']=={'m-tube-player':'1.2.0'}
    if version in ('1.7.1','1.7.2','1.7.3'):
        assert entries['m-tube-sabr-player']==existing
        assert not list(out.glob('m-tube-sabr-player*.tgz'))
        assert all(entries[i]['version']==version for i in ('m_tube','m_tube_g'))
print('Independent tool package, required dependencies and preserved PCM/Player verified.')
