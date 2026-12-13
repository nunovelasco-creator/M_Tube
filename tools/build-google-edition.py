#!/usr/bin/env python3
"""Build a second installable application from the same source, without credentials."""
import json,pathlib,shutil,subprocess,sys,tarfile
root=pathlib.Path(__file__).resolve().parents[1]
src=root/'apps/m_tube';dest=root/'apps/m_tube_g'
if dest.exists():raise SystemExit('Refuse to replace an existing source directory')
shutil.copytree(src,dest,ignore=shutil.ignore_patterns('google-oauth.json','*token*','__pycache__'))
try:
    spec=json.loads((dest/'app.json').read_text())
    version=spec['version']
    display='V1.7G' if version=='1.7.0' else 'V'+version+'G' if version in ('1.7.1','1.7.2') else 'V'+version+' G'
    spec.update(id='m_tube_g',title='M_Tube G',loggingId='MTGG',iconGlyph='MTG',description=spec['description']+' Google account edition; official device authorization and local QR. Not affiliated with Google.')
    for screen in spec['screens']:screen['title']='M_Tube G'
    (dest/'app.json').write_text(json.dumps(spec,indent=2)+'\n')
    (dest/'edition.js').write_text("'use strict';\nmodule.exports=Object.freeze({google:true,title:'M_Tube G',displayVersion:"+json.dumps(display)+"});\n")
    (dest/'version.js').write_text("'use strict';\nmodule.exports="+json.dumps(display)+";\n")
    if version in ('1.7.0','1.7.1','1.7.2'):
        subprocess.run(['node',str(root/'tools/make-v17-launcher-icon.js'),str(dest/'icon.png'),'google'],check=True,cwd=root)
    else:
        subprocess.run(['node',str(root/'tools/make-google-edition-icon.js'),str(dest/'icon.png')],check=True,cwd=root)
    subprocess.run([sys.executable,'kit/tools/build.py','--sdk-free','m_tube_g'],check=True,cwd=root)
    shutil.copyfile(dest/'icon.png',root/'dist/m_tube_g.png')
    with tarfile.open(root/('dist/m_tube_g@'+version+'.tgz')) as t:
        p=json.load(t.extractfile('package/package.json'))
        assert p['name']=='m_tube_g' and p['version']==version and p['license']=='GPL-3.0-only'
        assert 'package/javascript/google-qr.js' in t.getnames()
        assert 'google:true' in t.extractfile('package/javascript/edition.js').read().decode()
        assert 'package/javascript/audio-https-reader.py' in t.getnames()
        assert not any('google-oauth.json' in n for n in t.getnames())
finally:
    shutil.rmtree(dest)
print('Independent Google edition built, no OAuth credentials packaged.')
