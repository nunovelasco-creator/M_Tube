#!/usr/bin/env python3
"""Build a second installable application from the same source, without credentials."""
import json,pathlib,shutil,subprocess,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
src=root/'apps/m_tube';dest=root/'apps/m_tube_g'
if dest.exists():raise SystemExit('Refuse to replace an existing source directory')
shutil.copytree(src,dest,ignore=shutil.ignore_patterns('google-oauth.json','*token*','__pycache__'))
try:
    spec=json.loads((dest/'app.json').read_text())
    spec.update(id='m_tube_g',title='M_Tube G',version='1.6.1',loggingId='MTGG',iconGlyph='MTG',description='M_Tube V1.6.G — independent Google account edition, official device authorization and local QR. Independent app, not affiliated with Google.')
    for screen in spec['screens']:screen['title']='M_Tube G'
    (dest/'app.json').write_text(json.dumps(spec,indent=2)+'\n')
    (dest/'edition.js').write_text("'use strict';\nmodule.exports=Object.freeze({google:true,title:'M_Tube G',displayVersion:'V1.6.G'});\n")
    (dest/'version.js').write_text("'use strict';\nmodule.exports='V1.6.G';\n")
    subprocess.run(['node',str(root/'tools/make-google-edition-icon.js'),str(dest/'icon.png')],check=True,cwd=root)
    subprocess.run([sys.executable,'kit/tools/build.py','--sdk-free','m_tube_g'],check=True,cwd=root)
    shutil.copyfile(dest/'icon.png',root/'dist/m_tube_g.png')
    with tarfile.open(root/'dist/m_tube_g@1.6.1.tgz') as t:
        p=json.load(t.extractfile('package/package.json'))
        assert p['name']=='m_tube_g' and p['version']=='1.6.1' and p['license']=='GPL-3.0-only'
        assert 'package/javascript/google-qr.js' in t.getnames()
        assert 'google:true' in t.extractfile('package/javascript/edition.js').read().decode()
        assert 'package/javascript/audio-https-reader.py' in t.getnames()
        assert not any('google-oauth.json' in n for n in t.getnames())
finally:
    shutil.rmtree(dest)
print('Independent Google edition built, no OAuth credentials packaged.')
