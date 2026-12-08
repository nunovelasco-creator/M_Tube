#!/usr/bin/env python3
"""Separate diagnostic edition; existing released app packages remain untouched."""
import json,pathlib,shutil,subprocess,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
src=root/'apps/m_tube';dest=root/'apps/m_tube_pcm'
if dest.exists():raise SystemExit('Refuse to replace an existing source directory')
shutil.copytree(src,dest,ignore=shutil.ignore_patterns('google-oauth.json','*token*','__pycache__'))
try:
    spec=json.loads((dest/'app.json').read_text())
    spec.update(id='m_tube_pcm',title='M_Tube PCM',version='1.6.8',loggingId='MTPC',iconGlyph='PCM',description='V1.6.8 — Consolidated PCM test suite, format and continuity self-tests, privilege detection and OAP reference confirmation; normal OAP playback, Player 1.2; PCM output not qualified.')
    for screen in spec['screens']:screen['title']='M_Tube PCM'
    (dest/'app.json').write_text(json.dumps(spec,indent=2)+'\n')
    (dest/'edition.js').write_text("'use strict';\nmodule.exports=Object.freeze({google:false,pcm:true,title:'M_Tube PCM',displayVersion:'V1.6.8'});\n")
    (dest/'version.js').write_text("'use strict';\nmodule.exports='V1.6.8';\n")
    subprocess.run([sys.executable,'kit/tools/build.py','--sdk-free','m_tube_pcm'],check=True,cwd=root)
    shutil.copyfile(dest/'icon.png',root/'dist/m_tube_pcm.png')
    with tarfile.open(root/'dist/m_tube_pcm@1.6.8.tgz') as t:
        p=json.load(t.extractfile('package/package.json'))
        assert p['name']=='m_tube_pcm' and p['version']=='1.6.8' and p['license']=='GPL-3.0-only'
        assert 'package/javascript/smartx-inventory.js' in t.getnames()
        assert 'pcm:true' in t.extractfile('package/javascript/edition.js').read().decode()
        assert 'package/javascript/audio-https-reader.py' in t.getnames()
finally:
    shutil.rmtree(dest)
print('Independent V1.6.8 diagnostic package built.')
