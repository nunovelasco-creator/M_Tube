#!/usr/bin/env python3
"""
logship.py against log files in a temporary folder, with a stand-in for the send, then a real local server for what a send can
answer. The whole way through the relay is in services/logs-relay/test/test_relay.js.
"""
import calendar
import gzip
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'src'))
sys.dont_write_bytecode = True
import logship  # noqa: E402

fails = 0
count = 0


def check(cond, what, extra=None):
    global fails, count
    count += 1
    if cond:
        print(f'ok   {what}')
    else:
        fails += 1
        print(f'FAIL {what}' + (f': {extra!r}' if extra is not None else ''))


ID = 'a1b2c3d4'
clean = lambda s: logship.clean(s, ID)  # noqa: E731

# ---- what must not leave the car
c = clean('error https://rr3.googlevideo.com/videoplayback?sig=SECRETSIG&ip=1.2.3.4 failed')
check(c == 'error https://rr3.googlevideo.com/... failed', 'a signed link keeps only its host', c)
c = clean('Connection to tcp://rr3.googlevideo.com:443/x?y failed')
check(c == 'Connection to tcp://rr3.googlevideo.com:443/... failed', 'of any scheme', c)
c = clean('phone AA:BB:CC:DD:EE:FF and 11-22-33-44-55-66')
check(c == 'phone <mac> and <mac>', 'a phone address goes', c)
c = clean('vin WBA12345678901234 here')
check(c == 'vin <17-chars> here', 'and a VIN-shaped word', c)
for before, secret in (('refresh_token: "SECRET1"', 'SECRET1'), ('"access_token":"SECRET2"', 'SECRET2'), ('client_secret=SECRET3', 'SECRET3'),
                       ('Authorization: Bearer SECRET4', 'SECRET4'), ('device_code=SECRET5', 'SECRET5'), ('password: SECRET6', 'SECRET6'),
                       ('bearer SECRET7', 'SECRET7')):
    check(secret not in clean(before), f'a secret goes: {before}', clean(before))
c = clean('signed in as someone.else+x@example.com today')
check(c == 'signed in as <email> today', 'an email address goes', c)
c = clean('from 192.168.43.17 and 2a02:8071:1234::1 and fe80:1:2:3:4:5:6:7')
check(c == 'from <ip> and <ip> and <ip>', 'and an IP address, of either kind', c)
c = clean('ERROR: unable to download ytsearch20:what someone searched for')
check('someone searched' not in c, 'what someone searched for goes', c)

for line in ('2026-11-03 10:00:00 ytplay: play dQw4w9WgXcQ from 0', 'resolved dQw4w9WgXcQ: 1280x720, 212 s', 'resolve.py: dQw4w9WgXcQ: Video unavailable',
             'ERROR: [youtube] dQw4w9WgXcQ: Sign in to confirm'):
    check('dQw4w9WgXcQ' not in clean(line) and 'video-' in clean(line), f'which video is not said: {line}', clean(line))
one = clean('play dQw4w9WgXcQ from 0')
check(clean('resolved dQw4w9WgXcQ: x').split()[1].rstrip(':') == one.split()[1], 'but lines about one video can be found together', one)
check(one != logship.clean('play dQw4w9WgXcQ from 0', 'ffffffff'), 'and it cannot be looked up across cars', one)
check(clean('play abcdefghijk from 0') != one, 'another video has another name')

for fine in ('state playing, sound off, at 12.345', 'stats: at 3.1, frames 90, dropped 0, queue 12', 'error: the stream could not be reached',
             'version 0.1.2, uid 3920, listening', 'sound: 3 underruns', 'at 10:00:00 it stalled', 'std::string'):
    check(clean(fine) == fine, f'what is useful stays: {fine}', clean(fine))

# yt-dlp, on a line of a cookie file it can't read, word for word. test_real_cookies.py holds these words to the real one
COOKIE_LINES = (
    r"WARNING: skipping cookie file entry due to invalid length 6: '.youtube.com\tTRUE\t/\tTRUE\tSID\tFAKECOOKIEVALUE\n'",
    r"WARNING: skipping cookie file entry due to invalid expires at 2030-01-01: '.youtube.com\tTRUE\t/\tTRUE\t2030-01-01\tSID\tFAKECOOKIEVALUE\n'",
    r"resolve.py: dQw4w9WgXcQ with cookies: ERROR: invalid Netscape format cookies file '/var/opt/drake1804-ytplay/state/cookies.txt': '.youtube.com\tFALSE\t/\tTRUE\t1\tSID\tFAKECOOKIEVALUE'",
    r"http.cookiejar.LoadError: invalid Netscape format cookies file '/var/opt/drake1804-ytplay/state/cookies.txt': 'youtube.com\tTRUE\t/\tTRUE\t1\tSID\tFAKECOOKIEVALUE'",
    r"yt_dlp.utils.DownloadError: ERROR: invalid Netscape format cookies file '/var/opt/drake1804-ytplay/state/cookies.txt': '.youtube.com\tFALSE\t/\tTRUE\t1\tSID\tFAKECOOKIEVALUE'",
)
for line in COOKIE_LINES:
    check('FAKECOOKIEVALUE' not in clean(line) and 'youtube.com' not in clean(line), f'no cookie line leaves: {line[:60]}', clean(line))
    check(clean(line).endswith(' <removed>') and ('skipping cookie file entry' in clean(line) or 'invalid Netscape format cookies file' in clean(line)), 'and that it happened still shows', clean(line))
long_line = clean('WARNING: skipping cookie file entry due to invalid length 1: ' + 'x' * 3000 + 'FAKECOOKIEVALUE')
check('FAKECOOKIEVALUE' not in long_line and 'xxx' not in long_line, 'however long the line', long_line)
check('FAKECOOKIEVALUE' not in clean("WARNING: skipping cookie file entry due to invalid expires at \x85\u2028\x0b\r: 'FAKECOOKIEVALUE'"), 'and whatever is in it: a line ends only at a newline')

# collect-logs.sh and this must cut the same things: its lines, from test_collect.sh's fake unit
sample = '2026-11-03 10:00:00 ytplay: error https://rr3.googlevideo.com/videoplayback?sig=SECRETSIG&ip=1.2.3.4 failed\nphone AA:BB:CC:DD:EE:FF vin WBA12345678901234 token: "SECRETTOKEN"\n' + '\n'.join(COOKIE_LINES) + '\n'
root = tempfile.mkdtemp()
tool = os.path.join(root, 'var/opt/drake1804-ytplay')
os.makedirs(os.path.join(tool, 'log'))
with open(os.path.join(tool, 'log/ytplay.log'), 'w', encoding='utf-8') as f:
    f.write(sample)
out = os.path.join(root, 'out.tgz')
with open(out, 'wb') as f:
    subprocess.run(['sh', os.path.join(HERE, '..', 'src', 'collect-logs.sh'), '--no-probe'], env=dict(os.environ, COLLECT_ROOT=root), stdout=f, stderr=subprocess.DEVNULL, check=False)
listed = subprocess.run(f'tar -xzOf "{out}" --wildcards "*/player/ytplay.log" 2>/dev/null || tar -xzOf "{out}" "*/player/ytplay.log"', shell=True, capture_output=True, text=True, check=False).stdout
check('https://rr3.googlevideo.com/...' in listed and '<mac>' in listed and '<removed>' in listed, 'the collector cuts this line as expected', listed)
ours = '\n'.join(clean(x) for x in sample.splitlines())
for piece in ('https://rr3.googlevideo.com/...', '<mac>', '<17-chars>', '<removed>'):
    check(piece in ours and piece in listed, f'and so does the uploader: {piece}', ours)
for gone in ('SECRETSIG', 'AA:BB', 'WBA123', 'SECRETTOKEN', 'FAKECOOKIEVALUE'):
    check(gone not in ours and gone not in listed, f'neither lets through {gone}', listed)
shutil.rmtree(root)

# ---- reading
d = tempfile.mkdtemp()
path = os.path.join(d, 'ytplay.log')


def put(name, text, mode='a'):
    with open(os.path.join(d, name), mode, encoding='utf-8') as f:
        f.write(text)


lines, mark, more = logship.read_new(path, None, 4096)
check(lines == [] and mark is None and not more, 'no log yet: nothing, and no fuss')
put('ytplay.log', 'one\ntwo\nhalf a li')
lines, mark, more = logship.read_new(path, None, 4096)
check(lines == ['one', 'two'] and not more, 'only complete lines', lines)
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == [], 'and the half is left until it is whole', lines)
put('ytplay.log', 'ne\nthree\n')
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['half a line', 'three'], 'then it comes whole', lines)
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == [] and not more, 'nothing twice', lines)

# it moves to .1: what was left in it comes first, then the new one
put('ytplay.log', 'last of the old\n')
os.rename(path, path + '.1')
put('ytplay.log', 'first of the new\n')
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['last of the old'] and more, 'a log that moved to .1 is read to its end', lines)
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['first of the new'], 'and then the new one, from its start', lines)

# it moved twice between looks: all that is still there, oldest first
os.rename(path, path + '.1')
put('ytplay.log', 'b\n')
os.rename(path, path + '.1')
put('ytplay.log', 'c\n')
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['b'] and more, 'moved twice: from the oldest that is left', lines)
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['c'], 'and on', lines)

# a batch's end doesn't cut a line of the older log in two: the second half wouldn't say what it is, so the cleaning wouldn't know it
put('ytplay.log', 'older, the first line\nolder, the second line\nolder, the third, and no newline', 'w')
os.rename(path, path + '.1')
put('ytplay.log', 'the new one\n', 'w')
got, mark, more = [], None, True
for _ in range(10):
    lines, mark, more = logship.read_new(path, mark, 40)
    got += lines
    if not more:
        break
check(got == ['older, the first line', 'older, the second line', 'older, the third, and no newline', 'the new one'], 'a batch ends between the lines of an older log', got)
os.unlink(path + '.1')

# the way lines really go: from the file, with the player's time on them
put('ytplay.log', ''.join(f'2026-11-03 10:00:0{i} {line}\n' for i, line in enumerate(COOKIE_LINES)), 'w')
sent, _, _ = logship.gather(d, {}, ID)
sent = [x for x in sent if x['s'] == 'player']
check(len(sent) == len(COOKIE_LINES) and 'FAKECOOKIEVALUE' not in json.dumps(sent), 'none of it is in what goes online', sent)
check([x['l'] for x in sent[:3]] == ['warn', 'warn', 'error'], 'each with the level such a line gets', sent)
put('ytplay.log', '', 'w')

# Linux soon gives a deleted file's inode to a new one: the same inode, and another file, with more in it than the mark's place
put('ytplay.log', 'the first file, first line\nthe first file, second line\n', 'w')
lines, mark, more = logship.read_new(path, None, 4096)
lines, mark, more = logship.read_new(path, mark, 4096)
ino = mark['ino']
put('ytplay.log', 'another file, its first line\nanother file, its second line\nanother file, its third line\n', 'w')
check(os.stat(path).st_ino == ino and os.stat(path).st_size > mark['pos'], 'the same inode, a longer file')
if os.path.exists(path + '.1'):
    os.unlink(path + '.1')
lines, mark, more = logship.read_new(path, mark, 4096)
check(len(lines) == 3 and lines[0] == 'another file, its first line', 'an inode used again is read as the new file it is, not from the middle', lines)
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == [], 'and then as usual', lines)
put('ytplay.log', 'more\n')
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['more'], 'a log that only grew still counts as the same one', lines)

# ytaudio starts its log again in place
put('ytplay.log', 'x\n' * 50, 'w')
lines, mark, more = logship.read_new(path, None, 4096)
check(len(lines) == 50, 'with only one log, that one', len(lines))
put('ytplay.log', 'short\n', 'w')
lines, mark, more = logship.read_new(path, mark, 4096)
check(lines == ['short'], 'a log started again in place is read from its start', lines)

put('ytplay.log', 'n' * 100, 'w')
lines, mark, more = logship.read_new(path, None, 40)
check(len(lines) == 1 and len(lines[0]) == 40 and more, 'a line longer than a batch does not stop everything', lines)
put('ytplay.log', 'x' * 3000 + '\n', 'w')
lines, mark, more = logship.read_new(path, None, 8192)
check(len(lines[0]) == logship.LINE_MAX, 'a long line is cut', len(lines[0]))
with open(path, 'wb') as f:
    f.write(b'bad \xff bytes\n')
lines, mark, more = logship.read_new(path, None, 8192)
check(len(lines) == 1 and lines[0].startswith('bad'), 'bytes that are not UTF-8 do no harm', lines)
shutil.rmtree(d)

# ---- each line's time
TEN_UTC = calendar.timegm((2026, 11, 3, 10, 0, 0))
t, level, words = logship.parse('2026-11-03T10:00:00.250Z warn renderer: gone', 0)
check(t == TEN_UTC + 0.25 and level == 'warn' and words == 'renderer: gone', "the app's line: UTC, with its level", (t, level, words))
os.environ['TZ'] = 'Europe/Berlin'
time.tzset()
t, level, words = logship.parse('2026-11-03 11:00:00 ytplay: state playing', 0)
check(t == TEN_UTC and level == 'info' and words == 'ytplay: state playing', "the player's line: the unit's own time", (t, level, words))
os.environ.pop('TZ')
time.tzset()
t, level, words = logship.parse('[https @ 0x55] HTTP error 403', 1234.5)
check(t == 1234.5 and words.startswith('[https'), 'a line with no time has the time of the one before', (t, words))
t, _, _ = logship.parse('no time at all', 0)
check(abs(t - time.time()) < 5, 'and failing that, now', t)
t, _, words = logship.parse('2026-99-99 25:00:00 not a real time', 7.0)
check(t == 7.0 and words.startswith('2026-99-99'), 'a time that is no time does no harm', words)

# ---- each line's level: the wording here is what ytplay.c, ytaudio.c and resolve.py write
for line, want in (('ytplay: state error, sound off, at 12.345', 'error'),
                   ('ytplay: state playing, sound failed, at 12.345', 'error'),
                   ('ytplay: state stalled, sound failed, at 12.345', 'error'),
                   ('ytplay: error: the resolver gave no stream', 'error'),
                   ('ytplay: resolve failed: This video is unavailable', 'error'),
                   ('ytplay: sound: the sound stream would not play', 'error'),
                   ('ytplay: sound: no libasound on this unit: not found', 'error'),
                   ('ytplay: sound: smartx:media: Device or resource busy', 'error'),
                   ('ytplay: fork: Resource temporarily unavailable', 'error'),
                   ('ytplay: logs: fork: Resource temporarily unavailable', 'error'),
                   ('ytplay: /run/drake1804-ytplay/ctl.sock: Address already in use', 'error'),
                   ('ytplay: root could be taken back', 'error'),
                   ('ytaudio: smartx:media: writing: Broken pipe', 'error'),
                   ('ytaudio: tone: writing failed: Broken pipe', 'error'),
                   ('ytplay: state stalled, sound playing, at 12.345', 'warn'),
                   ('ytplay: sound: 3 underruns', 'warn'),
                   ('ytplay: sound: the stream ended early at 3.210, trying again (1)', 'warn'),
                   ('ytplay: sound: an odd line from the helper: err what', 'warn'),
                   ('ytaudio: open failed: smartx:carplay: Device or resource busy', 'warn'),
                   ('ytaudio: set_params failed: smartx:carplay: its format: Input/output error', 'warn'),
                   ('ytplay: logs: the sender ended (1)', 'warn'),
                   ('ytplay: logs: the sender ended (-9)', 'warn'),
                   ('ytplay: no group media: only root can reach the socket', 'warn'),
                   ('ytplay: state playing, sound off, at 12.345', 'info'),
                   ('ytplay: state idle, sound off, at 0.000', 'info'),
                   ('ytplay: state ended, sound off, at 212.000', 'info'),
                   ('ytplay: stats: at 3.100, frames 90, dropped 0, queue 12, sound playing on smartx:media, written 1, in device 2, drift 0.000, underruns 0', 'info'),
                   ('ytplay: stats: at 3.100, frames 90, dropped 7, queue 12, sound failed on smartx:media, written 1, in device 2, drift 0.000, underruns 3', 'info'),
                   ('ytplay: play ytsearch20:fatal error failed from 0', 'info'),
                   ('ytplay: command: stop', 'info'),
                   ('resolve.py: feed liked: 1 row, first dQw4w9WgXcQ, kept 312 s', 'info'),
                   ('resolve.py: feed home: 24 rows, first dQw4w9WgXcQ, subs fetched fresh in 4.1 s, the kept one was 3.0 days ahead of this clock, '
                    'popular refused, quota', 'info'),
                   ('resolve.py: feed playlist:PLx: 0 rows, fetched in 0.4 s', 'info'),
                   ('resolve.py: feed subs: refused, network, after 10.2 s', 'warn'),
                   ('resolve.py: feed fatal: refused, badfeed, after 0.0 s', 'warn'),
                   ('ytplay: resolved dQw4w9WgXcQ: 1280x720, 212 s, no sound track', 'info'),
                   ('ytplay: version 0.1.4, uid 3920, listening on /run/x/ctl.sock, frames in /run/x/ring, sound helper /opt/x/ytaudio', 'info'),
                   ('ytplay: video: ffmpeg from 0.000, 1280x720 at 30.000 fps', 'info'),
                   ('ytplay: sound: 0 underruns', 'info'),
                   ('ytplay: sound: starting at 1.200, -6 dB', 'info'),
                   ('ytplay: sound: playing on smartx:media', 'info'),
                   ('ytplay: sound: level quiet', 'info'),
                   ('ytplay: sound: 0.500 s behind the picture, skipping', 'info'),
                   ('ytplay: logs: the sender ended (0)', 'info'),
                   ('ytplay: logs: off, the time is up', 'info'),
                   ('ytaudio: opening smartx:media', 'info'),
                   ('ytaudio: open: smartx:media, 48 kHz stereo, buffer 4096 frames, period 1024', 'info'),
                   ('ytaudio: the stream ended after 4800 frames, 3 underruns', 'info'),
                   ('ytaudio: tone: done, 4800 frames, 0 underruns', 'info')):
    _, level, words = logship.parse(f'2026-11-03 11:00:00 {line}', 0)
    check(level == want and words == line, f'{want}: {line}', level)
# these have no time of their own, because whatever a child of the player writes goes straight into its log
for line, want in (('resolve.py: dQw4w9WgXcQ: ERROR: [youtube] dQw4w9WgXcQ: Video unavailable', 'error'),
                   ('resolve.py: dQw4w9WgXcQ: Video unavailable', 'error'),
                   ('resolve.py: device/code 500: None', 'error'),
                   ("resolve.py: TypeError('oops')", 'error'),
                   ('resolve.py: popular: network', 'warn'),
                   ('resolve.py: token 428: access_denied', 'warn'),
                   ('resolve.py: signin/token 428: access_denied', 'warn'),
                   ('resolve.py: signin/start 500: None', 'error'),
                   ('resolve.py: found the quick way in 3.1 s, 0.4 s of it starting Python', 'info'),
                   ('resolve.py: found the long way, with cookies, solving a new player in 21.0 s, 0.4 s of it starting Python', 'info'),
                   ('resolve.py: dQw4w9WgXcQ: not found the quick way: ERROR: [youtube] dQw4w9WgXcQ: Sign in to confirm you are not a bot', 'info'),
                   ('resolve.py: a solved player did not work: solving it again', 'warn'),
                   ('resolve.py: no keeping of solved players: No module named x', 'warn'),
                   ('resolve.py: no compiled code for Python 3.12.15: every start compiles it all', 'warn'),
                   ('resolve.py: subtitles of dQw4w9WgXcQ: HTTP 429', 'warn'),
                   ('resolve.py: subtitles: network', 'warn'),
                   ('resolve.py: dQw4w9WgXcQ with cookies: ERROR: [youtube] dQw4w9WgXcQ: Sign in to confirm you are not a bot', 'error'),
                   ('resolve.py: video cookies: new ones from the relay', 'info'),
                   ('resolve.py: video cookies: no newer ones', 'info'),
                   ('resolve.py: video cookies: signedout', 'warn'),
                   ('resolve.py: video cookies: network', 'warn'),
                   ('resolve.py: video cookies: 404: no cookies here', 'warn'),
                   ('resolve.py: video cookies: 403: not this account', 'warn'),
                   ('[https @ 0x55d0c8] HTTP error 403 Forbidden', 'error'),
                   ('[mov,mp4,m4a,3gp,3g2,mj2 @ 0x55d0c8] moov atom not found', 'error'),
                   ('https://rr3.googlevideo.com/videoplayback?sig=X: Server returned 403 Forbidden (access denied)', 'error'),
                   ('Error in the pull function.', 'error'),
                   ('Conversion failed!', 'error'),
                   ('Traceback (most recent call last):', 'error'),
                   ('ModuleNotFoundError: No module named yt_dlp', 'error'),
                   ('ytplay: exec /opt/x/ffmpeg: No such file or directory', 'error'),
                   ('ytaudio: the sound device did not answer in time', 'error'),
                   ('WARNING: [youtube] something it can live with', 'warn'),
                   ('logship: the server said 503', 'warn'),
                   ('logship: the server refused 413', 'warn'),
                   ("logship: today's limit is used up", 'warn'),
                   ('logship: waiting for internet', 'info'),
                   ('    at new Error (/opt/app/youtube.js:3:4)', 'info'),
                   ('    at Controller.handleError (/opt/app/controller.js:3:4)', 'info'),
                   ('no time, and nothing the matter', 'info')):
    t, level, words = logship.parse(line, 7.0)
    check(t == 7.0 and level == want and words == line, f'{want}, with no time of its own: {line}', level)
_, level, _ = logship.parse('2026-11-03T10:00:00.250Z info an error it knows about', 0)
check(level == 'info', 'the app says its own level, whatever the words', level)
_, level, _ = logship.parse('2026-11-03T10:00:00.250Z crash all went well until now', 0)
check(level == 'crash', 'in both directions', level)

d = tempfile.mkdtemp()
put('ytplay.log', '2026-11-03 11:00:00 ytplay: resolve failed: Video unavailable\nresolve.py: dQw4w9WgXcQ: ERROR: Video unavailable\n2026-11-03 11:00:01 ytplay: state playing, sound off, at 1.000\n')
put('ytaudio.log', '2026-11-03 11:00:02 ytaudio: open failed: smartx:carplay: Device or resource busy\n')
put('app.log', '2026-11-03T10:00:03.000Z crash Error: boom\n    at new Error (x.js:1:2)\n')
out, _, _ = logship.gather(d, {}, ID)
check([(x['s'], x['l']) for x in out] == [('player', 'error'), ('player', 'error'), ('player', 'info'), ('audio', 'warn'), ('app', 'crash'), ('app', 'info')], 'each level goes with its line', out)
check('dQw4w9WgXcQ' not in json.dumps(out), 'and the line is still cleaned', out)
shutil.rmtree(d)

# ---- rounds, with a stand-in for the send
d = tempfile.mkdtemp()
put('ytplay.log', '2026-11-03 11:00:00 ytplay: play dQw4w9WgXcQ from 0\n')
put('ytaudio.log', '2026-11-03 11:00:01 ytaudio: try smartx:media\n')
put('app.log', '2026-11-03T10:00:02.000Z info started\n')
put('tokens.json', '{"refresh_token":"SECRET"}\n')
put('cookies.txt', '.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tSECRET\n')
sent = []
answer = (logship.SENT, '')


def fake_deliver(body):
    sent.append(json.loads(gzip.decompress(body)))
    return answer


real_deliver = logship.deliver
logship.deliver = fake_deliver


def status():
    with open(os.path.join(d, 'logship.status'), encoding='utf-8') as f:
        return f.read().strip()


s = logship.Shipper(d, ID, '0.1.2')
wait = s.one_round()
check(len(sent) == 1 and sorted(x['s'] for x in sent[0]['lines']) == ['app', 'audio', 'player'], 'a round sends all three logs', sent)
check(sent[0]['install'] == ID and sent[0]['tool'] == '0.1.2' and sent[0]['v'] == 1, 'with which car and which tool', {k: sent[0][k] for k in ('install', 'tool')})
check('SECRET' not in json.dumps(sent) and 'dQw4w9WgXcQ' not in json.dumps(sent), 'and only what is clean', sent)
check(status() == '3 all sent' and wait == logship.SEND_EVERY_S, 'the status says so', status())
sent.clear()
s.one_round()
check(sent == [], 'nothing new: nothing sent')

put('ytplay.log', 'one more\n')
answer = (logship.LATER, 'waiting for internet')
waits = [s.one_round() for _ in range(9)]
check(status() == '3 waiting for internet', 'no internet: the status says so', status())
check(waits[0] == logship.SEND_EVERY_S * 2 and waits == sorted(waits) and waits[-1] == logship.RETRY_MAX_S, 'and it tries less and less often', waits)
check(len(sent) == 9 and all(x['lines'][0]['m'] == 'one more' for x in sent), 'the same line each time, not lost', len(sent))
answer = (logship.SENT, '')
sent.clear()
s.one_round()
check(len(sent) == 1 and status() == '4 all sent', 'and it goes once there is internet', status())
sent.clear()
s.one_round()
check(sent == [], 'and only then')

# a restart of the unit
put('app.log', '2026-11-03T10:00:03.000Z info after the restart\n')
s2 = logship.Shipper(d, ID, '0.1.2')
s2.one_round()
check(len(sent) == 1 and len(sent[0]['lines']) == 1 and sent[0]['lines'][0]['m'] == 'after the restart', 'after a restart it goes on from where it was', sent)
sent.clear()

# a batch the server will never take must not hold up the rest
put('ytplay.log', 'poison\n')
answer = (logship.REFUSED, 'the server refused 413')
s2.one_round()
check(status() == '5 the server refused 413', 'a refused batch is said, and not counted', status())
answer = (logship.SENT, '')
sent.clear()
put('ytplay.log', 'after it\n')
s2.one_round()
check(len(sent) == 1 and sent[0]['lines'][0]['m'] == 'after it', 'and the next goes on without it', sent)
sent.clear()

# the day's limit
s2.state['bytes'] = logship.DAY_MAX_BYTES
put('ytplay.log', 'too much today\n')
s2.one_round()
check(sent == [] and status().endswith("today's limit is used up"), 'over the day\'s limit: nothing goes, and it says so', status())
s2.state['day'] = '2000-01-01'
s2.one_round()
check(len(sent) == 1 and s2.state['bytes'] < logship.DAY_MAX_BYTES, 'and the next day it goes on', s2.state['bytes'])
sent.clear()

# a large backlog goes in pieces, quickly
put('ytplay.log', 'a line of a backlog\n' * 8000)
wait = s2.one_round()
check(len(sent) == 1 and wait == logship.BACKLOG_EVERY_S and status().endswith('sending'), 'a backlog goes in pieces, sooner', (wait, status()))
check(len(sent[0]['lines']) < 8000, 'each a size the relay takes', len(sent[0]['lines']))
got = len(sent[0]['lines'])
while wait == logship.BACKLOG_EVERY_S:
    wait = s2.one_round()
check(sum(len(x['lines']) for x in sent) == 8000, 'and all of it arrives', got)
sent.clear()

# a damaged state file
with open(os.path.join(d, 'logship.json'), 'w', encoding='utf-8') as f:
    f.write('{not json')
s3 = logship.Shipper(d, ID, '0.1.2')
check(s3.state['marks'] == {}, 'a damaged state file is a fresh start')
with open(os.path.join(d, 'logship.json'), 'w', encoding='utf-8') as f:
    f.write('[1,2]')
check(logship.Shipper(d, ID, '0.1.2').state['marks'] == {}, 'and so is one of the wrong shape')
logship.deliver = real_deliver
shutil.rmtree(d)

# ---- what a server can answer
codes = []


class Handler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(length)
        codes.append((self.headers.get('Content-Encoding'), json.loads(gzip.decompress(body))))
        self.send_response(int(self.path.strip('/')))
        self.end_headers()
        self.wfile.write(b'{}')

    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}'
body = gzip.compress(b'{"hello":1}')
for code, outcome, words in ((202, logship.SENT, ''), (200, logship.SENT, ''), (400, logship.REFUSED, 'the server refused 400'),
                             (413, logship.REFUSED, 'the server refused 413'), (429, logship.LATER, 'the server said 429'),
                             (500, logship.LATER, 'the server said 500'), (503, logship.LATER, 'the server said 503')):
    logship.URL = f'{base}/{code}'
    a = logship.deliver(body)
    check(a == (outcome, words), f'the server says {code}: {outcome}', a)
check(codes[0][0] == 'gzip' and codes[0][1] == {'hello': 1}, 'it says the body is gzip')
srv.shutdown()
srv.server_close()
logship.URL = base + '/200'     # nobody there now
a = logship.deliver(body)
check(a == (logship.LATER, 'waiting for internet'), 'nobody there: later', a)
logship.URL = 'http://127.0.0.1:9/200'
a = logship.deliver(body)
check(a[0] == logship.LATER, 'nothing listening: later', a)

check(logship.url_is_fine('https://x.vercel.app/api/ingest') and logship.url_is_fine('http://127.0.0.1:8090/x') and logship.url_is_fine('http://localhost/x'), 'https, or this machine in a test')
check(not logship.url_is_fine('http://example.com/x') and not logship.url_is_fine('ftp://example.com'), 'logs never leave in the clear')

# ---- started the way the player starts it
d = tempfile.mkdtemp()
r = subprocess.run([sys.executable, os.path.join(HERE, '..', 'src', 'logship.py'), '--dir', d, '--install', ID, '--tool', '1'],
                   env=dict(os.environ, YTPLAY_LOGS_URL='http://example.com/x', PYTHONDONTWRITEBYTECODE='1'), capture_output=True, text=True, timeout=20, check=False)
check(r.returncode == 2 and 'has to be https' in r.stderr, 'an address in the clear: it says so and stops', r.stderr)
# a parent that goes away takes it with it
script = f'''
import os, subprocess, sys, time
p = subprocess.Popen([sys.executable, {os.path.join(HERE, '..', 'src', 'logship.py')!r}, '--dir', {d!r}, '--install', {ID!r}, '--tool', '1'],
                     env=dict(os.environ, YTPLAY_LOGS_URL='http://127.0.0.1:9/x', YTPLAY_LOGS_EVERY_S='0.1'))
print(p.pid, flush=True)
time.sleep(0.5)
os._exit(0)
'''
r = subprocess.run([sys.executable, '-c', script], capture_output=True, text=True, timeout=20, check=False, env=dict(os.environ, PYTHONDONTWRITEBYTECODE='1'))
pid = int(r.stdout.split()[0])
end = time.time() + logship.CHECK_PARENT_S + 8
alive = True
while alive and time.time() < end:
    try:
        os.kill(pid, 0)
        time.sleep(0.2)
    except OSError:
        alive = False
check(not alive, 'a player that died takes it with it')
shutil.rmtree(d)

print(f'{"FAILED" if fails else "all ok"} ({count})')
sys.exit(1 if fails else 0)
