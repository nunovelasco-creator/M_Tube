#!/usr/bin/env python3
"""
What the pinned yt-dlp itself does with a cookie file it can't read, and that resolve.py and logship.py keep the values out of the log. It holds
the words clean() and collect-logs.sh look for to that yt-dlp, so a new version that changes them is noticed. It needs yt-dlp and a Python
yt-dlp takes, which `make test` may not have, so docker/check_target.sh runs it on the car's Python. The cookies are made up, and no socket opens.

  python3 -I test/test_real_cookies.py <folder or zip for sys.path>...
"""
import contextlib
import io
import json
import os
import random
import shutil
import socket
import sys
import tempfile
import warnings

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [*sys.argv[1:], os.path.join(HERE, '..', 'src')]
import logship  # noqa: E402
import resolve  # noqa: E402
from yt_dlp.cookies import YoutubeDLCookieJar  # noqa: E402

FAKE = 'FAKE-COOKIE-VALUE'
HEADER = resolve.COOKIES_HEADER
GOOD = '.youtube.com\tTRUE\t/\tTRUE\t1893456000\tYSC\tGOOD-VALUE\n'
VID = 'dQw4w9WgXcQ'
SKIPPED = 'skipping cookie file entry'
REFUSED = 'invalid Netscape format cookies file'
passed = 0


def no_network(*args, **kwargs):
    raise OSError('no network in this test')


socket.getaddrinfo = socket.create_connection = socket.socket.connect = socket.socket.connect_ex = no_network


def check(cond, what, extra=None):
    global passed
    if not cond:
        raise SystemExit(f'FAIL {what}{"" if extra is None else f": {extra}"}')
    passed += 1
    print(f'ok   {what}')


def load(path):
    """(what yt-dlp's own cookie loading wrote to stderr, what it raised, the jar)."""
    err = io.StringIO()
    jar = YoutubeDLCookieJar(path)
    raised = ''
    with contextlib.redirect_stderr(err), warnings.catch_warnings():
        warnings.simplefilter('ignore')
        try:
            jar.load()
        except Exception as e:
            raised = str(e) or repr(e)
    return err.getvalue(), raised, jar


def put(path, text):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(text)


def resolver(state, cache):
    """resolve.py as the player runs it, with its stderr, which is the player's log, in a string. With no network, it gets as far as a refusal."""
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err), warnings.catch_warnings():
        warnings.simplefilter('always')
        resolve.main(['--cap', '720', '--state', state, '--cache', cache, 'url', '--', VID])
    return json.loads(out.getvalue()), err.getvalue()


tmp = tempfile.mkdtemp(prefix='real-cookies-')
try:
    path = os.path.join(tmp, 'cookies.txt')
    cache = os.path.join(tmp, 'cache')
    os.mkdir(cache)

    # ---- the leak, and that each way it shows has words the cleaning knows
    put(path, HEADER + GOOD)
    said, raised, jar = load(path)
    check(not said and not raised and [c.value for c in jar] == ['GOOD-VALUE'], 'a good file: nothing said, and its cookie read', (said, raised))

    QUOTED = {     # what yt-dlp prints and goes on
        'too few fields': f'.youtube.com\tTRUE\t/\tTRUE\tSID\t{FAKE}\n',
        'too many fields': f'.youtube.com\tTRUE\t/\tTRUE\t1\tSID\t{FAKE}\tmore\n',
        'a date for an expiry': f'.youtube.com\tTRUE\t/\tTRUE\t2030-01-01\tSID\t{FAKE}\n',
        'a negative expiry': f'.youtube.com\tTRUE\t/\tTRUE\t-1\tSID\t{FAKE}\n',
        'HttpOnly, too few fields': f'#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\tSID\t{FAKE}\n',
        'an indented comment': f'  # SID {FAKE}\n',
        'a line split by a lone CR': f'.youtube.com\tTRUE\t/\tTRUE\r1\tSID\t{FAKE}\n',
    }
    FATAL = {      # what yt-dlp quotes as it refuses the whole file, and leaves it there for the next video
        'a flag that disagrees with the dot': f'.youtube.com\tFALSE\t/\tTRUE\t1\tSID\t{FAKE}\n',
        'TRUE with no dot': f'youtube.com\tTRUE\t/\tTRUE\t1\tSID\t{FAKE}\n',
        'an expiry too long to be a number': f'.youtube.com\tTRUE\t/\tTRUE\t{"1" * 400}\tSID\t{FAKE}\n',
    }
    for what, line in QUOTED.items():
        put(path, HEADER + GOOD + line)
        said, raised, _ = load(path)
        check(FAKE in said and SKIPPED in said, f'yt-dlp prints it, value and all: {what}', said)
        check(FAKE not in logship.clean(said, 'a1b2c3d4'), 'and clean() takes the value out', said)
    for what, line in FATAL.items():
        put(path, HEADER + GOOD + line)
        said, raised, _ = load(path)
        check(FAKE in raised and REFUSED in raised, f'yt-dlp quotes it refusing the file: {what}', raised)
        check(FAKE not in logship.clean(raised, 'a1b2c3d4'), 'and clean() takes the value out', raised)

    # ---- what a car would write in its log: yt-dlp as the resolver runs it, given each of these left on the car by an older player
    for what, line in {**QUOTED, **FATAL}.items():
        state = os.path.join(tmp, 'state')
        shutil.rmtree(state, ignore_errors=True)
        os.mkdir(state)
        cookies = os.path.join(state, 'cookies.txt')
        put(cookies, HEADER + GOOD + line)
        a, log = resolver(state, cache)
        check(not a['ok'] and FAKE not in json.dumps(a) and FAKE not in log, f'no value in the log or the answer: {what}', log)
        check('left out' in log and a['reason'] == 'network', 'it says how many went, and yt-dlp went on to the network', (a, log))
        with open(cookies, encoding='utf-8') as f:
            kept = f.read()
        check(FAKE not in kept and 'GOOD-VALUE' in kept, 'nor is it in the file now', kept)
        a, log = resolver(state, cache)
        check('left out' not in log and FAKE not in log, 'and the next video has nothing to leave out', log)

    state = os.path.join(tmp, 'state')
    shutil.rmtree(state)
    os.mkdir(state)
    put(os.path.join(state, 'cookies.txt'), GOOD + QUOTED['too few fields'])
    a, log = resolver(state, cache)
    check(FAKE not in log and SKIPPED not in log and 'does not look like' not in log, 'no header as well: yt-dlp takes the file', log)

    # ---- many odd lines: what is kept never makes yt-dlp complain, and what it saves after that is still clean
    r = random.Random(20261104)
    JUNK = ['', ' ', '\t', '#', '$', '#HttpOnly_', '\r', '\n', '\r\n', '\x0b', '\x0c', '\x1c', '\x85', ' ', '﻿', '\x00', '"', "'", '\\', '[', '{', '²', '٣', '-', '.', 'é']
    EXPIRIES = ['', '0', '1893456000', '-1', '1.5', '1e9', '2030-01-01', 'nan', '²', '٣', '1' * 18, '1' * 19, '1' * 309, '1' * 400, ' 1', '1 ', '+1', '0x10', '1_000']
    DOMAINS = ['.youtube.com', 'www.youtube.com', '.YOUTUBE.COM', '', '.', ' .youtube.com', '#.youtube.com', '$.youtube.com', 'é.com']

    def odd_line():
        f = [r.choice(DOMAINS), r.choice(['TRUE', 'FALSE', 'true', '', 'TRUE ']), r.choice(['/', '', ' ', '/é']), r.choice(['TRUE', 'FALSE', '']), r.choice(EXPIRIES),
             r.choice(['SID', '', 'a b', '$Version', '#x', 'é']), FAKE + r.choice(['', ' x', 'é', '"', "'"])]
        if r.random() < .55:
            f[0], f[1] = r.choice((('.youtube.com', 'TRUE'), ('www.youtube.com', 'FALSE')))
        if r.random() < .5:
            f[4] = r.choice(['0', '1893456000', ''])
        if r.random() < .15:
            f.insert(r.randrange(8), r.choice(JUNK))
        if r.random() < .10:
            f.pop(r.randrange(len(f)))
        line = '\t'.join(f)
        if r.random() < .25:
            line = r.choice(['#HttpOnly_', '#', '$', ' ', '  #', '﻿']) + line
        for _ in range(r.choice([0, 0, 0, 1, 2])):
            i = r.randrange(len(line) + 1)
            line = line[:i] + r.choice(JUNK) + line[i:]
        return line

    bad_lines = 0
    for _ in range(3000):
        raw = HEADER + GOOD + '\n'.join(odd_line() for _ in range(r.choice([1, 2, 3]))) + r.choice(['\n', '', '\r\n'])
        put(path, raw)
        said, raised, _ = load(path)
        for text in said.split('\n') + raised.split('\n'):     # a log's lines end only at \n, whatever else one holds
            if FAKE in logship.clean(text, 'a1b2c3d4'):
                raise SystemExit(f'FAIL clean() let a value through: {ascii(text)}')
        readable, bad = resolve._readable_cookies(raw)
        bad_lines += bad
        put(path, readable)
        said, raised, jar = load(path)
        if said or raised:
            raise SystemExit(f'FAIL yt-dlp complained of what was kept: {ascii(raw)}: {ascii(said)} {ascii(raised)}')
        jar.save(path)
        with open(path, encoding='utf-8') as f:
            saved = f.read()
        if resolve._readable_cookies(saved)[1] or not saved.startswith(HEADER):
            raise SystemExit(f'FAIL what yt-dlp saved would be tidied again: {ascii(saved)}')
    check(bad_lines > 500, f'3000 files of odd lines, {bad_lines} left out: yt-dlp read the rest without a word, clean() let no value through', bad_lines)
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print(f'all ok ({passed} checks)')
