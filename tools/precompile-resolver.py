#!/usr/bin/env python3
"""Prepare a Python 3.12 zipimport cache for the exact installed yt-dlp archive.
Preserve all source and data files; do not modify resolver behavior.
"""
import io
import pathlib
import py_compile
import stat
import sys
import tempfile
import zipfile

def build(source, target):
    if sys.version_info[:2] != (3,12):
        raise RuntimeError("Python 3.12 required")
    with zipfile.ZipFile(source) as src, zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as dst:
        infos = src.infolist()
        if len(infos)>4000 or sum(i.file_size for i in infos)>32*1024*1024:
            raise ValueError("archive limit")
        names = {i.filename for i in infos}
        if len(names)!=len(infos):
            raise ValueError("duplicate archive member")
        compiled = 0
        with tempfile.TemporaryDirectory() as tmp:
            source_file=pathlib.Path(tmp)/"module.py"
            code_file=pathlib.Path(tmp)/"module.pyc"
            for item in infos:
                rel=pathlib.PurePosixPath(item.filename)
                if rel.is_absolute() or ".." in rel.parts or "\\" in item.filename or stat.S_ISLNK(item.external_attr>>16):
                    raise ValueError("unsafe archive member")
                data=src.read(item)
                dst.writestr(item.filename,data)
                if item.filename.endswith(".py"):
                    name=item.filename+"c"
                    if name in names:
                        raise ValueError("existing bytecode member")
                    source_file.write_bytes(data)
                    py_compile.compile(str(source_file),cfile=str(code_file),dfile=item.filename,doraise=True,optimize=0,invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH)
                    dst.writestr(name,code_file.read_bytes())
                    compiled+=1
        if not compiled or "yt_dlp/__init__.py" not in names:
            raise ValueError("missing resolver modules")
        print("Compiled",compiled,"modules for",sys.implementation.cache_tag)
if __name__=="__main__":
    build(sys.argv[1],sys.argv[2])
