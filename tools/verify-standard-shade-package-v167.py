#!/usr/bin/env python3
"""Exercise the actual installable package, not just the intermediate build."""
import os,pathlib,subprocess,tarfile,tempfile,json
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    with tarfile.open(root/'dist/m_tube@1.6.7.tgz') as archive:
        archive.extractall(tmp,filter='data')
    package=pathlib.Path(tmp)/'package'
    metadata=json.loads((package/'package.json').read_text())
    assert metadata['name']=='m_tube' and metadata['version']=='1.6.7'
    js=package/'javascript'
    for name in ('screen.js','application.js','settings-model.js','settings-store.js','kombi-shade.js','kombi-shade-editor.js','cluster-media-card.js'):
        assert (js/name).is_file(),name
    assert not (js/'pcm-candidate-inventory.js').exists()
    assert not (js/'smartx-inventory.js').exists()
    subprocess.run(['node',str(root/'tests/kombi-shade-direct-v167.js')],cwd=root,env={**os.environ,'MTUBE_TEST_JS_DIR':str(js)},check=True)
