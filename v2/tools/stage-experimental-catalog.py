#!/usr/bin/env python3
"""Stage a separate catalog for review/testing; never replace the live catalog."""
import copy,hashlib,json,pathlib,sys
source=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
old=json.loads(source.read_text())
assert old['schema']==2
entries=old['components']
by_id={x['id']:x for x in entries}
assert len(by_id)==len(entries)
assert by_id['m-tube-player']['version']=='1.2.0'
assert by_id['m-tube-sabr-player']['version']=='1.0.0'
catalog=copy.deepcopy(old)
for original,app,title in [('m_tube','m_tube_v2','M_Tube V2.0 Alpha 3'),('m_tube_g','m_tube_v2_g','M_Tube V2.0G Alpha 3')]:
    assert app not in by_id
    entry=copy.deepcopy(by_id[original])
    assert entry['requires']['m-tube-player']=='1.2.0'
    assert entry['requires']['m-tube-sabr-player']=='1.0.0'
    p=out/(app+'@2.0.0-alpha.3.tgz')
    entry.update(id=app,version='2.0.0-alpha.3',title=title,
        description='Experimental independent edition; M_Tube Playback Engine 2.0; stationary vehicle testing only. Physical qualification pending.',
        artifact=dict(name=p.name,size=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),url='https://github.com/nunovelasco-creator/M_Tube/releases/download/v2.0.0-alpha.3/'+p.name))
    catalog['components'].append(entry)
assert catalog['components'][:len(entries)]==entries
(out/'catalog-experimental.json').write_text(json.dumps(catalog,indent=2)+'\n')
print('Experimental catalog staged; every existing component preserved.')
