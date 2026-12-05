#!/usr/bin/env python3
"""
The compiled code the resolver starts from. mgu-python's standard library is a zip of .py files and so is yt-dlp, and Python keeps no
compiled code for what it imports from a zip: every start of resolve.py compiles all it imports again, which is most of what a start costs.

  compile_zips.py <yt-dlp's own zip> <resolve.py> <folder>

Run by the Python the unit runs (fetch_python.sh), it writes:

  yt-dlp.zip              yt-dlp's zip, whole, with the .pyc of what a YouTube request loads beside each .py. A Python of another version
                          passes over them and compiles the .py as before: slower, and nothing else.
  python-<version>.zip    the .pyc of the parts of the standard library the resolver uses. A package goes in whole, because Python looks
                          for a package's submodules only where it found the package. Anything else falls through to the unit's own zip.

The .pyc hold no source's date, and Python does not check them against a source, so nothing about them depends on when or where this ran.
"""
import importlib.util
import json
import marshal
import os
import subprocess
import sys
import sysconfig
import zipfile

# Every other site's extractor stays source: 934 files nobody opens, and about 5 MB to download.
SITE_EXTRACTOR = 'yt_dlp/extractor/'
NOT_SHIPPED = {'__pycache__', 'test', 'tests', 'idle_test'}
OLD_ENOUGH = (1980, 1, 1, 0, 0, 0)

# What a request loads, in a Python of its own so that nothing of this script counts. It stops short of the network. What is there before
# anything runs was imported before resolve.py could have a say, so compiled code for it would never be used.
TRACE = r'''
import sys
at_start = list(sys.modules)
import importlib.util, json
source_zip, resolve_py = sys.argv[1:3]
spec = importlib.util.spec_from_file_location('resolve', resolve_py)
spec.loader.exec_module(importlib.util.module_from_spec(spec))
sys.path.insert(0, source_zip)
import yt_dlp
import yt_dlp.extractor.youtube
import _strptime, stringprep  # a running request's own, which nothing above loads
with yt_dlp.YoutubeDL({'quiet': True, 'no_warnings': True, 'cachedir': False}):
    pass
print(json.dumps({'at_start': at_start, 'modules': {name: getattr(m, '__file__', None) for name, m in sys.modules.items()
                                                    if getattr(getattr(m, '__spec__', None), 'origin', None) != 'frozen'}}))
'''


def loaded(source_zip, resolve_py):
    p = subprocess.run([sys.executable, '-I', '-c', TRACE, source_zip, resolve_py], stdout=subprocess.PIPE, check=True)
    return json.loads(p.stdout)


def pyc(source, name):
    """Hash-based and unchecked: zipimport runs it without looking at the source, which is the point."""
    code = compile(source, name, 'exec', dont_inherit=True, optimize=0)
    return importlib.util.MAGIC_NUMBER + (1).to_bytes(4, 'little') + importlib.util.source_hash(source) + marshal.dumps(code)


def add(out, name, data):
    info = zipfile.ZipInfo(name, OLD_ENOUGH)
    info.external_attr = 0o644 << 16
    out.writestr(info, data, zipfile.ZIP_DEFLATED, 9)


def yt_dlp_zip(source_zip, modules, path):
    in_zip = source_zip + os.sep
    site_loaded = {file[len(in_zip):] for file in modules.values() if file and file.startswith(in_zip + SITE_EXTRACTOR)}
    compiled = 0
    with zipfile.ZipFile(source_zip) as src, zipfile.ZipFile(path + '.tmp', 'w', zipfile.ZIP_DEFLATED) as out:
        for name in src.namelist():
            data = src.read(name)
            add(out, name, data)
            if not name.endswith('.py') or name == '__main__.py':
                continue
            is_site = name.startswith(SITE_EXTRACTOR) and '/' not in name[len(SITE_EXTRACTOR):]
            if is_site and name not in site_loaded:
                continue
            add(out, name + 'c', pyc(data, name))
            compiled += 1
    os.replace(path + '.tmp', path)
    return compiled


def stdlib_files(modules, at_start, stdlib):
    """The names in the zip and the files they come from, for each top-level name the request loaded from the standard library."""
    tops = set()
    for name, file in modules.items():
        top = name.split('.')[0]
        if file and top not in at_start and os.path.realpath(file).startswith(stdlib + os.sep) and 'site-packages' not in file:
            tops.add(top)
    files = {}
    for top in sorted(tops):
        folder = os.path.join(stdlib, top)
        if os.path.exists(os.path.join(folder, '__init__.py')):
            for root, dirs, names in os.walk(folder):
                dirs[:] = sorted(d for d in dirs if d not in NOT_SHIPPED)
                for n in sorted(names):
                    if n.endswith('.py'):
                        full = os.path.join(root, n)
                        files[os.path.relpath(full, stdlib).replace(os.sep, '/')] = full
        elif os.path.exists(folder + '.py'):
            files[top + '.py'] = folder + '.py'
    return files


def stdlib_zip(modules, at_start, path):
    files = stdlib_files(modules, at_start, os.path.realpath(sysconfig.get_path('stdlib')))
    if not files:
        raise SystemExit(f'nothing found of the standard library in {sysconfig.get_path("stdlib")}')
    with zipfile.ZipFile(path + '.tmp', 'w', zipfile.ZIP_DEFLATED) as out:
        for name, full in sorted(files.items()):
            with open(full, 'rb') as f:
                add(out, name + 'c', pyc(f.read(), name))
    os.replace(path + '.tmp', path)
    return len(files)


def main(argv):
    source_zip, resolve_py, folder = argv
    source_zip = os.path.abspath(source_zip)
    trace = loaded(source_zip, os.path.abspath(resolve_py))
    version = sys.version.split()[0]
    ytdlp = os.path.join(folder, 'yt-dlp.zip')
    stdlib = os.path.join(folder, f'python-{version}.zip')
    n_ytdlp = yt_dlp_zip(source_zip, trace['modules'], ytdlp)
    n_stdlib = stdlib_zip(trace['modules'], set(trace['at_start']), stdlib)
    print(f'{ytdlp}: {n_ytdlp} files compiled, {os.path.getsize(ytdlp)} bytes')
    print(f'{stdlib}: {n_stdlib} files compiled, {os.path.getsize(stdlib)} bytes')


if __name__ == '__main__':
    main(sys.argv[1:])
