#!/usr/bin/env python3
"""Append optional numeric-version candidates, preserving every existing entry."""
import copy,hashlib,json,pathlib,sys
source,packages,out=map(pathlib.Path,sys.argv[1:])
old=json.loads(source.read_text())
assert old['schema']==2
entries=old['components']
by_id={x['id']:x for x in entries}
assert len(by_id)==len(entries)
catalog=copy.deepcopy(old)
for original,app,title in [('m_tube','m_tube_v2','M_Tube V2.0 Alpha 3'),('m_tube_g','m_tube_v2_g','M_Tube V2.0G Alpha 3')]:
    assert app not in by_id
    entry=copy.deepcopy(by_id[original])
    assert entry['requires']['m-tube-player']=='1.2.0'
    assert entry['requires']['m-tube-sabr-player']=='1.0.0'
    # Shared tools can be resolved by the Store from other configured sources.
    for dep in ('m-tube-player','m-tube-sabr-player'):
        assert by_id[dep]['version']==entry['requires'][dep]
    print(app, 'preserving original dependencies:', entry['requires'])
    p=packages/(app+'@2.0.3.tgz')
    description='Experimental Alpha 3. Independent optional install; M_Tube Playback Engine 2.0. BMW stationary testing only; physical qualification pending.'
    entry.update(id=app,version='2.0.3',title=title,description=description,optional=True,uninstallable=True,
        artifact=dict(name=p.name,size=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/catalog/'+p.name))
    entry.pop('texts',None)
    entry['texts']={'pt':{'title':title,'description':'Versão experimental Alpha 3. Instalação independente e opcional. Testar apenas com o BMW estacionado.'},'en':{'title':title,'description':description}}
    catalog['components'].append(entry)
assert catalog['components'][:len(entries)]==entries
(out/'catalog-before-alpha3-2.0.3.json').write_bytes(source.read_bytes())
(out/'catalog.json').write_text(json.dumps(catalog,indent=2)+'\n')
