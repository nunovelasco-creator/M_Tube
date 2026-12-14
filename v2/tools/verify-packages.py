#!/usr/bin/env python3
"""Verify package identity, independent configuration and source payload before distribution."""
import json,sys,tarfile,pathlib,hashlib
root=pathlib.Path(sys.argv[1])
ids=['m_tube_v2','m_tube_v2_g']
version=sys.argv[2] if len(sys.argv)>2 else '2.0.0-alpha.3'
assert version in ('2.0.0-alpha.3','2.0.3')
for app in ids:
    p=root/(app+'@'+version+'.tgz')
    with tarfile.open(p) as t:
        m=json.load(t.extractfile('package/package.json'))
        assert m['name']==app and m['version']==version
        assert m['license']=='GPL-3.0-only'
        assert not m.get('mguAppStartType')
        names=t.getnames()
        for f in ['app.js','edition.js','mgu-display-adapter.js','next-audio-cache.js','recovery-adapter.js','tubehaus-core.js','bube-local-resolver.py','audio-https-reader.py']:
            assert 'package/javascript/'+f in names,f
        edition=t.extractfile('package/javascript/edition.js').read().decode()
        assert ('"google": true' in edition)==(app.endswith('_g'))
        assert not any('google-oauth.json' in n for n in names)
    print(app,hashlib.sha256(p.read_bytes()).hexdigest())
