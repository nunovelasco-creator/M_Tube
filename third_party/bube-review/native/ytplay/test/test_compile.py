#!/usr/bin/env python3
"""
docker/compile_zips.py and what resolve.py does with what it makes, on whichever Python runs this: a stand-in for yt-dlp in a zip, and this
Python's own standard library.

  python3 test/test_compile.py
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.dirname(HERE)
COMPILE = os.path.join(TOOL, 'docker', 'compile_zips.py')
RESOLVE = os.path.join(TOOL, 'src', 'resolve.py')
VERSION = sys.version.split()[0]
passed = 0


def check(cond, what, extra=None):
    global passed
    if not cond:
        raise SystemExit(f'FAIL {what}{"" if extra is None else f": {extra}"}')
    passed += 1
    print(f'ok   {what}')


def py(*args, cwd=None):
    env = {k: v for k, v in os.environ.items() if not k.startswith('PYTHON')}
    return subprocess.run([sys.executable, *args], stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding='utf-8', cwd=cwd, env=env, check=False)


STANDIN = {
    '__main__.py': 'import yt_dlp\n',
    'yt_dlp/__init__.py': 'import ctypes.util  # a stdlib package, for the trace\nclass YoutubeDL:\n    def __init__(self, opts): pass\n    def __enter__(self): return self\n    def __exit__(self, *a): pass\n',
    'yt_dlp/version.py': '__version__ = "1"\n',
    'yt_dlp/extractor/__init__.py': '',
    'yt_dlp/extractor/common.py': 'NAME = "common"\n',
    'yt_dlp/extractor/othersite.py': 'NAME = "other"\n',
    'yt_dlp/extractor/youtube/__init__.py': 'from ..common import NAME\n',
    'yt_dlp_ejs/__init__.py': '',
    'yt_dlp_ejs/core.min.js': 'the solver',
}

tmp = tempfile.mkdtemp(prefix='compile-')
try:
    source = os.path.join(tmp, 'source.zip')
    with zipfile.ZipFile(source, 'w') as z:
        for name, text in STANDIN.items():
            z.writestr(name, text)
    p = py(COMPILE, source, RESOLVE, tmp)
    check(p.returncode == 0, 'it runs', p.stderr)
    ytdlp = os.path.join(tmp, 'yt-dlp.zip')
    stdlib = os.path.join(tmp, f'python-{VERSION}.zip')

    # ---- yt-dlp.zip
    with zipfile.ZipFile(ytdlp) as z:
        names = set(z.namelist())
        check(set(STANDIN) <= names and z.read('yt_dlp_ejs/core.min.js') == b'the solver', 'yt-dlp\'s zip is all there, its sources and its data')
    check('yt_dlp/__init__.pyc' in names and 'yt_dlp/version.pyc' in names, 'with its code compiled')
    check('yt_dlp/extractor/youtube/__init__.pyc' in names and 'yt_dlp/extractor/common.pyc' in names, 'what a YouTube request loads')
    check('yt_dlp/extractor/othersite.pyc' not in names, 'and not the other sites\'')
    check('__main__.pyc' not in names, 'nor what nobody imports')

    SHOW = 'import sys, yt_dlp, yt_dlp.extractor.youtube as y, importlib.resources as r; print(yt_dlp.__file__, y.NAME, r.files("yt_dlp_ejs").joinpath("core.min.js").read_text())'
    p = py('-I', '-c', f'import sys; sys.path.insert(0, {ytdlp!r}); {SHOW}')
    check(p.returncode == 0 and p.stdout.split()[0].endswith('yt_dlp/__init__.pyc'), 'it is what gets imported', p.stderr)
    check(p.stdout.split()[1:] == ['common', 'the', 'solver'], 'and it works, its data found beside it', p.stdout)

    other = os.path.join(tmp, 'other-python.zip')
    with zipfile.ZipFile(ytdlp) as z, zipfile.ZipFile(other, 'w') as o:
        for name in z.namelist():
            data = z.read(name)
            o.writestr(name, b'\0\0\r\n' + data[4:] if name.endswith('.pyc') else data)
    p = py('-I', '-c', f'import sys; sys.path.insert(0, {other!r}); {SHOW}')
    check(p.returncode == 0 and p.stdout.split()[0].endswith('yt_dlp/__init__.py'), 'a Python of another version compiles the source, as it always did', p.stderr)
    check(p.stdout.split()[1:] == ['common', 'the', 'solver'], 'and works the same', p.stdout)

    # ---- python-<version>.zip
    with zipfile.ZipFile(stdlib) as z:
        names = set(z.namelist())
    check(names and all(n.endswith('.pyc') for n in names), 'the standard library\'s zip holds compiled code only')
    check({'json/__init__.pyc', 'argparse.pyc', 'subprocess.pyc'} <= names, 'of what resolve.py imports', sorted(names)[:20])
    check('ctypes/__init__.pyc' in names, 'and what yt-dlp imports')
    check('json/tool.pyc' in names, 'a package whole: Python looks for its submodules nowhere else')
    check(not any(n.startswith('encodings/') or n in ('os.pyc', 'codecs.pyc') for n in names), 'and not what Python imports before resolve.py can have a say')
    check(not any(re.search(r'(^|/)(tests?|__pycache__)/', n) for n in names), 'and no tests')

    p = py('-I', '-c', f'import sys; sys.path.insert(0, {stdlib!r}); import json, json.tool, colorsys; print(json.__file__); print(colorsys.__file__); print(json.dumps([1]))')
    lines = p.stdout.split()
    check(p.returncode == 0 and lines[0].endswith('json/__init__.pyc') and stdlib in lines[0], 'it is what gets imported', p.stderr)
    check(stdlib not in lines[1], 'and whatever it does not hold comes from where it always did', lines[1])
    check(lines[2] == '[1]', 'and works', lines)

    # ---- resolve.py beside them
    current = os.path.join(tmp, 'current')
    os.mkdir(current)
    shutil.copy(RESOLVE, current)
    run = [os.path.join(current, 'resolve.py'), 'thumb', '--', '../notanid']
    p = py('-v', *run)
    check(json.loads(p.stdout)['reason'] == 'badlink', 'resolve.py without its zips answers')
    check(f'python-{VERSION}.zip' not in p.stderr, 'from the standard library as it is')
    shutil.copy(stdlib, current)
    p = py('-v', *run)
    check(json.loads(p.stdout)['reason'] == 'badlink', 'with them it answers the same')
    from_zip = re.findall(r"^import '(\S+)' # <zipimporter object \"([^\"]+)\"", p.stderr, re.M)
    mine = [m for m, where in from_zip if f'python-{VERSION}.zip' in where]
    check('json' in mine and 'argparse' in mine and 'subprocess' in mine, 'from the compiled code', from_zip[:5])
    os.replace(os.path.join(current, f'python-{VERSION}.zip'), os.path.join(current, 'python-0.0.0.zip'))
    p = py('-v', *run)
    check(json.loads(p.stdout)['reason'] == 'badlink' and 'python-0.0.0.zip' not in p.stderr, 'another Python\'s zip is left alone: the sources must be its own')

    # ---- the pin says the same thing in both places
    with open(os.path.join(TOOL, 'docker', 'fetch_python.sh')) as f:
        pinned = re.search(r'^VERSION=(\S+)$', f.read(), re.M).group(1)
    with open(os.path.join(TOOL, 'component.json')) as f:
        shipped = [e['path'] for e in json.load(f)['files']]
    check(f'python-{pinned}.zip' in shipped and 'yt-dlp.zip' in shipped, 'the tool ships the zip the build makes', shipped)
finally:
    shutil.rmtree(tmp)
print(f'all ok ({passed})')
