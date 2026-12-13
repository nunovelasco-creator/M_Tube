#!/usr/bin/env python3
"""Verify both actual installable packages, from the same commit, with shared code identical."""
import hashlib,json,os,pathlib,subprocess,tarfile,tempfile
root=pathlib.Path(__file__).resolve().parents[1]
version=json.loads((root/'apps/m_tube/app.json').read_text())['version']
shared=('application.js','screen.js','settings-model.js','settings-store.js','cluster-media.js','cluster-media-card.js','cluster-media-controller.js','kombi-shade.js','kombi-shade-editor.js','native-host.js','tubehaus-direct-engine.js','technical-log.js','tubehaus-external.js')
digests=[]
for app,google in [('m_tube',False),('m_tube_g',True)]:
    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(root/'dist'/f'{app}@{version}.tgz') as t:
            t.extractall(tmp,filter='data')
        pkg=pathlib.Path(tmp)/'package'
        m=json.loads((pkg/'package.json').read_text())
        assert m['name']==app and m['version']==version and m['license']=='GPL-3.0-only'
        assert m['mguHmi']==['ID7'] and m['main']=='javascript/app.js'
        js=pkg/'javascript'
        assert not (js/'smartx-inventory.js').exists() and not (js/'pcm-candidate-inventory.js').exists()
        assert not list(pkg.rglob('google-oauth.json'))
        digests.append({n:hashlib.sha256((js/n).read_bytes()).hexdigest() for n in shared})
        subprocess.run(['node',str(root/'tests/kombi-shade-direct-v167.js')],cwd=root,env={**os.environ,'MTUBE_TEST_JS_DIR':str(js),'MTUBE_TEST_GOOGLE':'1' if google else '0'},check=True)
assert digests[0]==digests[1], 'Shared packaged source diverged'
print('Both packages: same version and shared UI/engine bytes, independent IDs and DKOMBI editor verified.')
