#!/usr/bin/env python3
"""Measure the same CLI on this runner, with no external media requests."""
import pathlib
import statistics
import subprocess
import sys
import time
import zipfile
original, compiled = map(str,sys.argv[1:3])
with zipfile.ZipFile(original) as a, zipfile.ZipFile(compiled) as b:
    for name in a.namelist():
        assert a.read(name)==b.read(name)
print("All upstream source and data files are byte-identical")
check="import sys; sys.path.insert(0,sys.argv[1]); import yt_dlp; print(yt_dlp.__file__); assert yt_dlp.__file__.endswith('.pyc')"
print(subprocess.check_output([sys.executable,"-I","-c",check,compiled],text=True).strip())
def samples(archive):
    result=[]
    versions=[]
    for i in range(5):
        start=time.monotonic()
        versions.append(subprocess.check_output([sys.executable,"-I",archive,"--version"],text=True).strip())
        result.append(time.monotonic()-start)
    assert len(set(versions))==1
    return versions[0],statistics.median(result)
v0,t0=samples(original)
v1,t1=samples(compiled)
assert v0==v1
print(f"CLI {v0}: original median {t0:.3f}s; compiled median {t1:.3f}s")
print(f"Archive sizes: {pathlib.Path(original).stat().st_size} and {pathlib.Path(compiled).stat().st_size} bytes")
assert t1<t0, "No measured startup improvement"
