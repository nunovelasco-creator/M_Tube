#!/usr/bin/env python3
"""Build a source-preserving zip overlay for exact MGU Python 3.12.15.
Inspired by upstream Bube docker/compile_zips.py. All original files remain
byte-identical. No installed system changes, no provider requests.
"""
import hashlib
import importlib.util
import marshal
import pathlib
import sys
import zipfile

def build(source, root):
    if sys.version_info[:3]!=(3,12,15):
        raise RuntimeError('exact MGU Python 3.12.15 required')
    source=pathlib.Path(source);root=pathlib.Path(root);root.mkdir(exist_ok=True,parents=True)
    target=root/'stdlib-overlay.zip'
    with zipfile.ZipFile(source) as src,zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as dst:
        names=src.namelist()
        assert len(names)==len(set(names)) and len(names)<3000
        assert sum(i.file_size for i in src.infolist())<32*1024*1024
        compiled=0
        for name in names:
            rel=pathlib.PurePosixPath(name)
            assert not rel.is_absolute() and '..' not in rel.parts and '\\' not in name
            data=src.read(name);dst.writestr(name,data)
            if name.endswith('.py'):
                assert name+'c' not in names
                code=compile(data,name,'exec',dont_inherit=True,optimize=0)
                pyc=importlib.util.MAGIC_NUMBER+(1).to_bytes(4,'little')+importlib.util.source_hash(data)+marshal.dumps(code)
                dst.writestr(name+'c',pyc)
                compiled+=1
    assert compiled>100 and target.stat().st_size<=32*1024*1024
    with zipfile.ZipFile(source) as src,zipfile.ZipFile(target) as dst:
        for name in src.namelist():
            assert src.read(name)==dst.read(name)
    (root/'stdlib-overlay.manifest').write_text('3.12.15 '+hashlib.sha256(source.read_bytes()).hexdigest()+' '+hashlib.sha256(target.read_bytes()).hexdigest()+'\n')
    print('Exact Store stdlib:',compiled,'modules compiled; original entries preserved;',target.stat().st_size,'bytes')
if __name__=='__main__':
    build(sys.argv[1],sys.argv[2])
