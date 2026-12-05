#!/usr/bin/env python3
"""
resolve.py against a stand-in yt_dlp module, a local stand-in for a Piped and an Invidious server, and the local ffmpeg.
yt-dlp itself and YouTube are not touched here: the plan's 20-video check runs on the car (docs/CAR_TEST.md).
"""
import base64
import http.server
import io
import json
import os
import re
import shutil
import ssl
import stat
import subprocess
import sys
import tempfile
import threading
import time
import types
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'src'))
import resolve  # noqa: E402

resolve.VISITOR_URL = 'http://127.0.0.1:9/sw.js_data'     # nothing answers, so a video goes the long way unless a test says otherwise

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


def answer(*argv):
    out = io.StringIO()
    old = sys.stdout
    sys.stdout = out
    try:
        code = resolve.main(list(argv))
    finally:
        sys.stdout = old
    assert code == 0
    text = out.getvalue()
    assert text.endswith('\n') and text.count('\n') == 1, text
    return json.loads(text)


# ---- ids and links
for good in ['dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?t=3',
             'https://m.youtube.com/watch?list=x&v=dQw4w9WgXcQ', 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
             'https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ']:
    check(resolve.video_id(good) == 'dQw4w9WgXcQ', f'id in {good}')
for bad in ['', 'short', 'http://youtu.be/dQw4w9WgXcQ', 'https://evil.example/watch?v=dQw4w9WgXcQ',
            'https://www.youtube.com/watch?v=../../etc', 'https://youtu.be/', 'https://www.youtube.com/playlist?list=x',
            '--exec=rm', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ']:
    check(resolve.video_id(bad) is None, f'no id in {bad!r}')

# ---- which stream
H = 'https://v/'
F = lambda height, fps=30, vcodec='avc1.4d401f', protocol='https', tbr=1000: {  # noqa: E731
    'url': f'{H}{height}-{fps}-{vcodec}-{tbr}', 'height': height, 'width': height * 16 // 9, 'fps': fps,
    'vcodec': vcodec, 'acodec': 'none', 'protocol': protocol, 'tbr': tbr}
pick = lambda fmts, cap=720, live=False: (resolve.pick_video(fmts, cap, live) or {}).get('url')  # noqa: E731
check(pick([F(360), F(720), F(1080)]) == H + '720-30-avc1.4d401f-1000', 'the tallest at the cap')
check(pick([F(360), F(1080)]) == H + '360-30-avc1.4d401f-1000', 'never over the cap')
check(pick([F(720, vcodec='vp9'), F(480)]) == H + '480-30-avc1.4d401f-1000', 'VP9 is left out')
check(pick([F(720, vcodec='av01.0.05M.08')]) is None, 'no H.264 at all: nothing')
check(pick([F(720, 60), F(720, 30)]) == H + '720-30-avc1.4d401f-1000', '30 fps over 60 at one height')
check(pick([F(720, 60), F(480, 30)]) == H + '480-30-avc1.4d401f-1000', '480p30 over 720p60: the Atom decodes in software')
check(pick([F(720, 60), F(240, 30)]) == H + '720-60-avc1.4d401f-1000', 'but 60 fps over a tiny 30 fps')
check(pick([F(720, tbr=500), F(720, tbr=2000)]) == H + '720-30-avc1.4d401f-2000', 'the higher bitrate of equals')
check(pick([F(480)], cap=480) == H + '480-30-avc1.4d401f-1000', 'the cap in Settings holds')
check(pick([F(720, protocol='http_dash_segments')]) is None, 'dash segments are not one file')
check(pick([F(720, protocol='m3u8_native')]) is None, 'a manifest only for a live stream')
check(pick([F(720, protocol='m3u8_native')], live=True) == H + '720-30-avc1.4d401f-1000', 'and then it is what plays')
check(pick([{'url': 'http://v/', 'height': 720, 'vcodec': 'avc1', 'protocol': 'https'}]) is None, 'https only')
check(resolve.pick_audio([{'url': 'https://a/1', 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'abr': 48},
                          {'url': 'https://a/2', 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'abr': 128},
                          {'url': 'https://a/3', 'vcodec': 'none', 'acodec': 'opus', 'abr': 160}])['url'] == 'https://a/2',
      'the best AAC track')

# ---- reasons
for msg, reason in [('ERROR: [youtube] x: Private video. Sign in if you', 'private'),
                    ('Sign in to confirm your age. This video may be', 'age'),
                    ("Sign in to confirm you're not a bot", 'blocked'),
                    ('HTTP Error 429: Too Many Requests', 'blocked'),
                    ('The uploader has not made this video available in your country', 'region'),
                    ('This live event will begin in 3 hours', 'notstarted'),
                    ('Video unavailable', 'unavailable'),
                    ('Unable to download API page: <urlopen error [Errno 101] Network is unreachable>', 'network'),
                    ('[Errno -3] Temporary failure in name resolution', 'network'),
                    ('nsig extraction failed: some JS thing', 'extractor')]:
    check(resolve.classify(msg) == reason, f'{reason}: {msg[:40]}', resolve.classify(msg))

# ---- through a stand-in yt_dlp
seen = {}


class FakeYDL:
    answers = {}

    def __init__(self, opts):
        seen['opts'] = opts

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def extract_info(self, url, download=True):
        seen['url'] = url
        seen['download'] = download
        a = FakeYDL.answers[url]
        if isinstance(a, Exception):
            raise a
        return a


sys.modules['yt_dlp'] = types.SimpleNamespace(YoutubeDL=FakeYDL)
W = 'https://www.youtube.com/watch?v='
FakeYDL.answers = {
    W + 'dQw4w9WgXcQ': {'title': 'A "title"', 'channel': 'Chan', 'duration': 212, 'is_live': False,
                        'formats': [dict(F(720), http_headers={'User-Agent': 'UA/1'}, available_at=1793000000), F(360),
                                    {'url': 'https://a/1', 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'abr': 128, 'protocol': 'https'}]},
    W + 'liveliveliv': {'title': 'L', 'is_live': True, 'duration': None, 'formats': [F(720, protocol='m3u8_native')]},
    W + 'vp9only0000': {'title': 'V', 'formats': [F(720, vcodec='vp9')]},
    W + 'privatevide': Exception('ERROR: [youtube] privatevide: Private video.'),
    W + 'botcheck000': Exception("ERROR: [youtube] botcheck000: Sign in to confirm you're not a bot."),
    'ytsearch20:cat videos': {'entries': [{'id': 'aaaaaaaaaaa', 'title': 'Cats', 'channel': 'C', 'duration': 61},
                                          {'id': 'not-an-id', 'title': 'A channel'}, None,
                                          {'id': 'bbbbbbbbbbb', 'title': None, 'uploader': 'U'}]},
}
a = answer('--cap', '720', '--qjs', '/opt/qjs', 'url', '--', 'https://youtu.be/dQw4w9WgXcQ')
check(a['ok'] and a['url'] == H + '720-30-avc1.4d401f-1000', 'url: the stream', a)
check(a['ua'] == 'UA/1' and a['width'] == 1280 and a['height'] == 720 and a['fps'] == 30 and a['duration'] == 212, 'url: its facts', a)
check(a['audio_url'] == 'https://a/1' and not a['live'] and a['title'] == 'A "title"' and a['channel'] == 'Chan', 'url: the rest', a)
check(a['available_at'] == 1793000000, 'url: when YouTube will answer for that stream', a)
check(seen['download'] is False and seen['opts']['skip_download'], 'yt-dlp downloads nothing')
check(seen['opts']['js_runtimes'] == {'quickjs': {'path': '/opt/qjs'}}, 'yt-dlp is pointed at our runtime', seen['opts'].get('js_runtimes'))
answer('--node', '/opt/node', 'url', '--', 'dQw4w9WgXcQ')
check(seen['opts']['js_runtimes'] == {'node': {'path': '/opt/node'}}, 'or at a recent Node, off the car', seen['opts'].get('js_runtimes'))
a = answer('--cap', '480', 'url', '--', 'dQw4w9WgXcQ')
check(a['url'] == H + '360-30-avc1.4d401f-1000', 'the cap reaches the pick', a)
a = answer('url', '--', 'liveliveliv')
check(a['ok'] and a['live'] and a['duration'] == 0, 'a live stream has no duration', a)
check(a['audio_url'] == '', 'a live stream with no sound to be found says none', a)

# A live stream as the pinned yt-dlp lists one from YouTube's usual clients: H.264 with no sound in it, whatever the master playlist's CODECS says, and
# sound with no codec, bitrate or even an acodec key. The high one is ranked over the low one by the pictures it goes with.
LIVE_HLS = lambda itag, **more: dict({'format_id': itag, 'url': f'https://m/{itag}.m3u8', 'protocol': 'm3u8_native'}, **more)  # noqa: E731
LIVE_PICTURE = lambda itag, height, acodec='none': LIVE_HLS(  # noqa: E731
    itag, height=height, width=height * 16 // 9, fps=30, vcodec='avc1.4D401F', acodec=acodec, tbr=height * 3)
LIVE_SOUND = lambda itag, pref, **more: LIVE_HLS(  # noqa: E731
    itag, vcodec='none', ext='mp4', source_preference=pref, abr=None, tbr=None, **more)
LOW, HIGH = LIVE_SOUND('233', 0, format_note='Default, low'), LIVE_SOUND('234', 1, format_note='Default, high')


def live_answer(formats, **more):
    FakeYDL.answers[W + 'livesound00'] = dict({'title': 'L', 'is_live': True, 'duration': None, 'formats': formats}, **more)
    return answer('url', '--', 'livesound00')


picture = LIVE_PICTURE('232', 720)
a = live_answer([LOW, HIGH, LIVE_PICTURE('231', 480), picture])
check(a['live'] and a['url'] == picture['url'] and a['audio_url'] == HIGH['url'], "a live stream's sound is its own playlist, not the picture's", a)
a = live_answer([HIGH, LOW, picture])
check(a['audio_url'] == HIGH['url'], 'the high one, whichever comes first', a)
a = live_answer([LOW, picture])
check(a['audio_url'] == LOW['url'], 'the low one if that is all there is', a)
mixed = LIVE_PICTURE('95', 720, acodec='mp4a.40.2')
a = live_answer([LIVE_PICTURE('94', 480, acodec='mp4a.40.2'), mixed])
check(a['url'] == mixed['url'] and a['audio_url'] == mixed['url'], 'sound and picture together, as other clients offer: the same playlist', a)
a = live_answer([mixed, HIGH])
check(a['url'] == mixed['url'] and a['audio_url'] == HIGH['url'], 'a playlist of only sound over fetching the picture twice', a)
for other, what in ((LIVE_SOUND('600', 1, acodec='opus'), 'a codec the car has no decoder for'),
                    (dict(HIGH, protocol='http_dash_segments'), 'a manifest ffmpeg here cannot read'),
                    (dict(HIGH, url='http://m/234.m3u8'), 'plain http'),
                    (LIVE_HLS('999'), 'a playlist that says nothing about what it holds')):
    a = live_answer([other, picture])
    check(a['ok'] and a['url'] == picture['url'] and a['audio_url'] == '', f'no sound from {what}', a)
a = live_answer([LIVE_SOUND('233', 0, language='de', language_preference=-1), LIVE_SOUND('234', 1, language='de', language_preference=-1),
                 dict(LIVE_SOUND('234', 1, language='en', language_preference=10), url='https://m/own.m3u8'), picture])
check(a['audio_url'] == 'https://m/own.m3u8', 'the language it is said in, over a dub of better quality', a)
vod = dict(F(720), acodec='none')
for formats, heard, what in (([vod, dict(LOW), {'url': 'https://a/1', 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'abr': 128, 'protocol': 'https'}], 'https://a/1', 'its AAC file'),
                             ([vod, dict(LOW)], '', 'nothing')):
    FakeYDL.answers[W + 'notlive0000'] = {'title': 'V', 'is_live': False, 'formats': formats}
    a = answer('url', '--', 'notlive0000')
    check(a['audio_url'] == heard, f'an ordinary video is not given what a live stream is: {what}', a)
for vid, reason in [('vp9only0000', 'nocodec'), ('privatevide', 'private')]:
    a = answer('url', '--', vid)
    check(not a['ok'] and a['reason'] == reason and a['error'] == resolve.WORDS[reason], f'url: {reason}', a)
a = answer('url', '--', 'https://evil.example/x')
check(not a['ok'] and a['reason'] == 'badlink', 'url: not a link of ours', a)
err, stderr = io.StringIO(), sys.stderr
sys.stderr = err
a = answer('url', '--', 'botcheck000')
sys.stderr = stderr
check(not a['ok'] and a['reason'] == 'blocked' and a['error'] == resolve.WORDS['blocked'], 'url: a refusal has the short words on the screen', a)
check("botcheck000: ERROR: [youtube] botcheck000: Sign in to confirm you're not a bot." in err.getvalue(), "and yt-dlp's own in the log", err.getvalue())
a = answer('search', '--', 'cat', 'videos')
check(a['ok'] and a['query'] == 'cat videos' and [r['id'] for r in a['results']] == ['aaaaaaaaaaa', 'bbbbbbbbbbb'], 'search: the videos', a)
check(a['results'][1]['channel'] == 'U' and a['results'][1]['title'] == '', 'search: blanks are blank', a)
check(seen['opts']['extract_flat'] == 'in_playlist', 'search does not open each video')
del FakeYDL.answers['ytsearch20:cat videos']
a = answer('search', '--', 'cat', 'videos')
check(not a['ok'], 'without a cache, the next search asks again', a)

sys.modules['yt_dlp'] = None
a = answer('url', '--', 'dQw4w9WgXcQ')
check(not a['ok'] and a['reason'] == 'broken', 'a yt-dlp that cannot load says so, and does not blame YouTube', a)
sys.modules['yt_dlp'] = types.SimpleNamespace(YoutubeDL=FakeYDL)

# ---- a stand-in Piped and Invidious


class Server(http.server.BaseHTTPRequestHandler):
    jpeg = b''
    tracks = {}
    track_gets = 0

    def log_message(self, *a):
        pass

    def _send(self, code, body, kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = self.path
        if p.startswith('/inv/api/v1/videos/'):
            return self._send(200, json.dumps({
                'title': 'Inv', 'author': 'IA', 'lengthSeconds': 99, 'liveNow': False,
                'adaptiveFormats': [
                    {'url': 'https://i/720', 'type': 'video/mp4; codecs="avc1.4d401f"', 'resolution': '720p', 'size': '1280x720', 'fps': 30, 'bitrate': '2000000'},
                    {'url': 'https://i/720vp', 'type': 'video/webm; codecs="vp9"', 'resolution': '720p', 'size': '1280x720', 'fps': 30},
                    {'url': 'https://i/a', 'type': 'audio/mp4; codecs="mp4a.40.2"', 'bitrate': '128000'}],
                'formatStreams': [{'url': 'https://i/360', 'type': 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', 'resolution': '360p', 'fps': 30}]
            }).encode())
        if p.startswith('/inv/api/v1/search'):
            return self._send(200, json.dumps([{'type': 'channel', 'authorId': 'x'},
                                               {'type': 'video', 'videoId': 'ccccccccccc', 'title': 'I', 'author': 'A', 'lengthSeconds': 5}]).encode())
        if p.startswith('/pip/streams/'):
            return self._send(200, json.dumps({
                'title': 'Pip', 'uploader': 'PU', 'duration': 77, 'livestream': False,
                'videoStreams': [{'url': 'https://p/720', 'codec': 'avc1.640028', 'height': 720, 'width': 1280, 'fps': 30},
                                 {'url': 'https://p/720v', 'codec': 'vp9', 'height': 720, 'width': 1280, 'fps': 30}],
                'audioStreams': [{'url': 'https://p/a', 'codec': 'mp4a.40.2', 'bitrate': 128000}]}).encode())
        if p.startswith('/pip/search'):
            return self._send(200, json.dumps({'items': [{'url': '/channel/x'}, {'url': '/watch?v=ddddddddddd', 'title': 'P', 'uploaderName': 'U', 'duration': 7}]}).encode())
        if p.endswith('/mqdefault.jpg') and '/good' in p:
            return self._send(200, Server.jpeg, 'image/jpeg')
        if p.startswith('/track/'):
            Server.track_gets += 1
            if p.endswith('/busy'):
                return self._send(429, b'{}')
            return self._send(200, Server.tracks.get(p, b''), 'text/plain') if p in Server.tracks else self._send(404, b'{}')
        return self._send(404, b'{}')


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Server)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}'

a = answer('--instance', BASE + '/inv', 'url', '--', 'dQw4w9WgXcQ')
check(a['ok'] and a['url'] == 'https://i/720' and a['title'] == 'Inv' and a['duration'] == 99 and a['width'] == 1280, 'Invidious: the stream', a)
check(a['audio_url'] == 'https://i/a', 'Invidious: the audio', a)
a = answer('--instance', BASE + '/inv', '--cap', '480', 'url', '--', 'dQw4w9WgXcQ')
check(a['url'] == 'https://i/360', 'Invidious: a progressive stream', a)
a = answer('--instance', BASE + '/pip', 'url', '--', 'dQw4w9WgXcQ')
check(a['ok'] and a['url'] == 'https://p/720' and a['title'] == 'Pip' and a['duration'] == 77, 'Piped: found by trying', a)
a = answer('--instance', BASE + '/inv', 'search', '--', 'x y')
check([r['id'] for r in a['results']] == ['ccccccccccc'] and a['results'][0]['channel'] == 'A', 'Invidious: search', a)
a = answer('--instance', BASE + '/pip', 'search', '--', 'x y')
check([r['id'] for r in a['results']] == ['ddddddddddd'] and a['results'][0]['channel'] == 'U', 'Piped: search', a)
a = answer('--instance', BASE + '/none', 'url', '--', 'dQw4w9WgXcQ')
check(not a['ok'] and a['reason'] == 'instance', 'a server that answers neither way', a)
a = answer('--instance', 'http://127.0.0.1:1', 'url', '--', 'dQw4w9WgXcQ')
check(not a['ok'] and a['reason'] in ('network', 'instance'), 'a server that is not there', a)

# ---- the cache and thumbnails
cache = tempfile.mkdtemp(prefix='resolve-test-')
FakeYDL.answers['ytsearch20:dogs'] = {'entries': [{'id': 'aaaaaaaaaaa', 'title': 'Dogs'}]}
a = answer('--cache', cache, 'search', '--', 'dogs')
check(a['ok'], 'a search with a cache')
del FakeYDL.answers['ytsearch20:dogs']
b = answer('--cache', cache, 'search', '--', 'dogs')
check(b == a, 'the same words again answer from the cache', b)

for i in range(4):
    with open(os.path.join(cache, f'old{i}.bin'), 'wb') as f:
        f.write(b'x' * 1000)
    os.utime(os.path.join(cache, f'old{i}.bin'), (1000 + i, 1000 + i))
resolve.prune_cache(cache, max_bytes=2500)
check(not os.path.exists(os.path.join(cache, 'old0.bin')) and os.path.exists(os.path.join(cache, 'old3.bin')), 'the oldest files go first')
total = sum(os.path.getsize(os.path.join(r, n)) for r, _, ns in os.walk(cache) for n in ns)
check(total <= 2500, 'until the folder fits', total)

prune = tempfile.mkdtemp(prefix='resolve-prune-')
os.makedirs(os.path.join(prune, 'ytdlp', 'youtube-sigfuncs'))
for name, at in (('ytdlp/youtube-sigfuncs/player.json', 1000), ('old.rgba', 2000), ('new.rgba', 3000)):
    with open(os.path.join(prune, name), 'wb') as f:
        f.write(b'x' * 1000)
    os.utime(os.path.join(prune, name), (at, at))
resolve.prune_cache(prune, max_bytes=2000)
check(os.path.exists(os.path.join(prune, 'ytdlp/youtube-sigfuncs/player.json')) and not os.path.exists(os.path.join(prune, 'old.rgba')), 'yt-dlp\'s oldest file outlives a thumbnail')
resolve.prune_cache(prune, max_bytes=500)
check(not os.path.exists(os.path.join(prune, 'ytdlp/youtube-sigfuncs/player.json')) and not os.path.exists(os.path.join(prune, 'new.rgba')), 'but the folder still fits, whatever it takes')
shutil.rmtree(prune)

ffmpeg = shutil.which('ffmpeg')
if ffmpeg:
    jpg = os.path.join(cache, 'in.jpg')
    subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:duration=0.1',
                    '-frames:v', '1', '-update', '1', jpg], check=True)
    with open(jpg, 'rb') as f:
        Server.jpeg = f.read()
    os.unlink(jpg)
    resolve.THUMB_BASE = BASE + '/'
    vid = 'good0000000'
    a = answer('--cache', cache, '--ffmpeg', ffmpeg, 'thumb', '--', vid)
    check(a['ok'] and a['w'] == 320 and a['h'] == 180, 'thumb: decoded', {k: a[k] for k in a if k != 'rgba'})
    data = base64.b64decode(a['rgba'])
    check(len(data) == 320 * 180 * 4, 'thumb: raw RGBA of its size')
    check(all(data[i] == 255 for i in range(3, 400, 4)), 'thumb: opaque')
    check(len(json.dumps(a)) < 400 * 1024, 'thumb: fits what the player passes on')
    Server.jpeg = b''
    again = answer('--cache', cache, '--ffmpeg', ffmpeg, 'thumb', '--', vid)
    check(again == a, 'thumb: from the cache the second time', again)
    a = answer('--cache', cache, '--ffmpeg', ffmpeg, 'thumb', '--', 'missing0000')
    check(not a['ok'] and a['reason'] == 'unavailable', 'thumb: a 404', a)
    a = answer('--cache', cache, '--ffmpeg', ffmpeg, 'thumb', '--', 'good0000001')
    check(not a['ok'] and a['reason'] == 'unavailable', 'thumb: an image ffmpeg cannot read', a)
a = answer('--cache', cache, '--ffmpeg', 'x', 'thumb', '--', '../../etc/a')
check(not a['ok'] and a['reason'] == 'badlink', 'thumb: an id only', a)

# ---- subtitles
T = lambda name: [{'ext': 'srv1', 'url': f'https://s/{name}.srv1'}, {'ext': 'vtt', 'url': f'https://s/{name}.vtt'}, {'ext': 'json3', 'url': f'https://s/{name}.json3'}]  # noqa: E731
which = lambda *args: (resolve.pick_subs(*args) or {}).get('url')  # noqa: E731
check(which({'en': T('en'), 'ru': T('ru')}, {'ru-orig': T('auto'), 'en': T('tr')}) == 'https://s/ru.json3', 'subtitles: what someone wrote, in the video\'s own language')
check(which({'en-GB': T('gb')}, {'en-orig': T('auto')}) == 'https://s/gb.json3', 'subtitles: a variety of that language will do')
check(which({'de': T('de')}, {'ru-orig': T('auto'), 'de': T('tr')}) == 'https://s/auto.json3', 'subtitles: YouTube\'s guess in its language over someone\'s in another')
check(which({'de': T('de')}, {}) == 'https://s/de.json3', 'subtitles: with no guess, what there is')
check(which({'de': T('de'), 'fr': T('fr')}, {}, 'fr') == 'https://s/fr.json3', 'subtitles: the language yt-dlp says the video is in')
check(which({}, {'en-orig': T('dub'), 'ru-orig': T('auto')}, 'ru') == 'https://s/auto.json3', 'subtitles: with dubs, the guess in what the video is said in')
check(which({'de': T('de')}, {'en-orig': T('dub')}, 'ru') == 'https://s/de.json3' and which({}, {'en-orig': T('dub')}, 'ru') == 'https://s/dub.json3', 'subtitles: with none in its language, what there is')
dubbed = {'formats': [{'language': 'en-US', 'language_preference': 5, 'acodec': 'mp4a'}, {'language': 'ru', 'language_preference': 10, 'acodec': 'mp4a'},
                      {'language': 'de', 'language_preference': -1, 'acodec': 'opus'}, {'language': 'fr', 'language_preference': 20, 'acodec': 'none'}]}
check(resolve.spoken_language(dubbed) == 'ru', 'a video with dubs is said in its original audio track')
check(resolve.spoken_language(dict(dubbed, language='uk')) == 'uk' and resolve.spoken_language({'formats': [{'acodec': 'mp4a'}]}) is None and resolve.spoken_language({}) is None, 'yt-dlp\'s word goes first, and it may not know')
check(which({}, {'de': T('tr')}) is None, 'subtitles: never a translation nobody asked for')
check(which({}, {'ja-orig': T('auto')}) is None and which({'zh-Hans': T('zh')}, {}) is None, 'subtitles: none in letters the font does not have')
check(which({'en': T('en')}, {'ja-orig': T('auto')}) == 'https://s/en.json3', 'subtitles: rather another language it can draw')
check(which({'live_chat': [{'ext': 'json3', 'url': 'https://s/chat'}]}, {}) is None, 'subtitles: a live chat is not subtitles')
check(which({'en': [{'ext': 'json3', 'url': 'http://s/en'}]}, {}) is None and which({'en': [{'ext': 'srv1', 'url': 'https://s/en'}]}, {}) is None, 'subtitles: https, and a format this can read')
check(which({'en': T('en')[:2]}, {}) == 'https://s/en.vtt', 'subtitles: WebVTT if that is all')

inv = {'captions': [{'label': 'Ukrainian (auto-generated)', 'language_code': 'uk', 'url': '/api/v1/captions/x?label=guess'},
                    {'label': 'English', 'languageCode': 'en', 'url': '/api/v1/captions/x?label=en'},
                    {'label': 'Ukrainian', 'language_code': 'uk', 'url': '/api/v1/captions/x?label=uk'}]}
check(resolve.pick_subs(*resolve.invidious_subs(inv, 'https://i')) == {'lang': 'uk', 'url': 'https://i/api/v1/captions/x?label=uk', 'ext': 'vtt'}, 'subtitles: Invidious, what someone wrote')
check(resolve.pick_subs(*resolve.invidious_subs({'captions': inv['captions'][:1]}, 'https://i'))['lang'] == 'uk-orig', 'subtitles: Invidious, or its guess')
pip = {'subtitles': [{'url': 'https://p/a', 'mimeType': 'application/ttml+xml', 'code': 'en'}, {'url': 'https://p/b', 'mimeType': 'text/vtt', 'code': 'uk', 'autoGenerated': True}]}
check(resolve.pick_subs(*resolve.piped_subs(pip)) == {'lang': 'uk-orig', 'url': 'https://p/b', 'ext': 'vtt'}, 'subtitles: Piped, WebVTT only')

json3 = json.dumps({'wireMagic': 'pb3', 'events': [
    {'tStartMs': 0, 'dDurationMs': 9000, 'id': 1, 'wpWinPosId': 1},                         # a window: no words
    {'tStartMs': 100, 'dDurationMs': 4000, 'wWinId': 1, 'segs': [{'utf8': 'Перший', 'acAsrConf': 0}, {'utf8': ' рядок', 'tOffsetMs': 300}]},
    {'tStartMs': 2000, 'dDurationMs': 10, 'wWinId': 1, 'aAppend': 1, 'segs': [{'utf8': '\n'}]},
    {'tStartMs': 2100, 'dDurationMs': 4000, 'segs': [{'utf8': 'Другий\nрядок "так"'}]},     # takes over from the first
    {'tStartMs': 9000, 'dDurationMs': 500, 'segs': [{'utf8': 'Той самий'}]},
    {'tStartMs': 9500, 'dDurationMs': 500, 'segs': [{'utf8': 'Той самий'}]},                # said over again: one line
]}, ensure_ascii=False).encode()
check(resolve.tidy_cues(resolve.parse_json3(json3)) == [[100, 2100, 'Перший рядок'], [2100, 6100, 'Другий рядок "так"'], [9000, 10000, 'Той самий']], 'subtitles: YouTube\'s format, in order and none overlapping', resolve.tidy_cues(resolve.parse_json3(json3)))
vtt = 'WEBVTT\nKind: captions\n\n1\n00:00:01.500 --> 00:00:03.000 align:start\n<c>Ґанок</c> &amp;\nїжак\n\n01:00:00.000 --> 01:00:01.000\nДалі\n\n00:05.000 --> 00:06.000\n\n'.replace('\n', '\r\n').encode()
check(resolve.tidy_cues(resolve.parse_vtt(vtt)) == [[1500, 3000, 'Ґанок & їжак'], [3600000, 3601000, 'Далі']], 'subtitles: WebVTT', resolve.tidy_cues(resolve.parse_vtt(vtt)))
long = resolve.tidy_cues([[i * 1000, i * 1000 + 900, 'Я' * 100] for i in range(5000)])
check(2000 < len(long) < 5000 and len(json.dumps({'ok': True, 'id': 'x' * 11, 'lang': 'ru', 'cues': long}, ensure_ascii=False).encode()) < 512 * 1024, 'subtitles: only what the player will pass on', len(long))

subs_vid = 'subsvideo00'
SUBS = ('--cache', cache, 'subs', '--', subs_vid)


def subs_track(track):
    resolve._save_subs(subs_vid, types.SimpleNamespace(cache=cache), track)
    if os.path.exists(os.path.join(cache, 'subs', subs_vid + '.cues')):
        os.unlink(os.path.join(cache, 'subs', subs_vid + '.cues'))



Server.tracks['/track/good'] = json3
a = answer('--cache', cache, 'subs', '--', 'neverfound0')
check(a == {'ok': True, 'id': 'neverfound0', 'lang': '', 'cues': []}, 'subs: a video not found yet has none', a)
a = answer('--cache', cache, 'subs', '--', '../../etc/a')
check(not a['ok'] and a['reason'] == 'badlink', 'subs: an id only', a)
subs_track(None)
a = answer(*SUBS)
check(a['ok'] and a['cues'] == [], 'subs: a video with no track has none', a)
subs_track({'lang': 'uk', 'url': BASE + '/track/good', 'ext': 'json3'})
a = answer(*SUBS)
check(a['ok'] and a['lang'] == 'uk' and a['cues'][0] == [100, 2100, 'Перший рядок'], 'subs: fetched, and in order', a)
gets = Server.track_gets
b = answer(*SUBS)
check(b == a and Server.track_gets == gets, 'subs: from the cache the second time', b)
for path_, reason, what in (('/track/busy', 'blocked', 'too many requests'), ('/track/gone', 'nosubs', 'a 404')):
    subs_track({'lang': 'uk', 'url': BASE + path_, 'ext': 'json3'})
    a = answer(*SUBS)
    check(not a['ok'] and a['reason'] == reason, f'subs: {what}', a)
Server.tracks['/track/empty'] = b''
Server.tracks['/track/junk'] = b'not json'
Server.tracks['/track/odd'] = json.dumps({'events': 'no'}).encode()
for name in ('empty', 'junk', 'odd'):
    subs_track({'lang': 'uk', 'url': f'{BASE}/track/{name}', 'ext': 'json3'})
    a = answer(*SUBS)
    check(not a['ok'] and a['reason'] == 'nosubs', f'subs: {name} is refused, not a crash', a)
subs_track({'lang': 'uk', 'url': 'http://127.0.0.1:1/track', 'ext': 'json3'})
a = answer(*SUBS)
check(not a['ok'] and a['reason'] == 'network', 'subs: no connection', a)

# through the real entry: a resolve.py started with no locale, as on a head unit
subs_track({'lang': 'uk', 'url': BASE + '/track/good', 'ext': 'json3'})
p = subprocess.run([sys.executable, os.path.join(HERE, '..', 'src', 'resolve.py'), *SUBS], stdout=subprocess.PIPE, check=True,
                   env={'LC_ALL': 'C', 'PYTHONUTF8': '0', 'PYTHONCOERCECLOCALE': '0'})
check('Перший рядок'.encode() in p.stdout and json.loads(p.stdout.decode())['ok'], 'subs: letters as they are, in UTF-8, whatever the locale', p.stdout[:200])

# resolving leaves the track for subs, and a live stream none
FakeYDL.answers[W + 'subsvideo00'] = {'title': 'С', 'duration': 9, 'formats': [F(720)], 'language': 'uk',
                                      'subtitles': {'uk': [{'ext': 'json3', 'url': 'https://s/uk'}]}, 'automatic_captions': {}}
a = answer('--cache', cache, 'url', '--', subs_vid)
check(a['ok'] and resolve._read_cached(os.path.join(cache, 'subs', subs_vid + '.track'))['url'] == 'https://s/uk' and 'https://s/uk' not in json.dumps(a), 'url: leaves the track for subs, and does not say it', a)
FakeYDL.answers[W + 'subsvideo00'] = dict(FakeYDL.answers[W + 'subsvideo00'], is_live=True, formats=[F(720, protocol='m3u8_native')])
a = answer('--cache', cache, 'url', '--', subs_vid)
check(a['ok'] and not resolve._read_cached(os.path.join(cache, 'subs', subs_vid + '.track')), 'url: a live stream has none', a)
del FakeYDL.answers[W + 'subsvideo00']
a = answer('--cache', '/dev/null/no', 'url', '--', 'dQw4w9WgXcQ')
check(a['ok'], 'url: a cache that cannot be written still plays', a)

srv.shutdown()
shutil.rmtree(cache)

# ---- signing in and the account's lists, against a stand-in Google


class Google(http.server.BaseHTTPRequestHandler):
    token_answers = []
    access_seen = []
    revoked = []
    calls = []
    start_refused = None
    cookie_calls = []
    cookie_answers = []

    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        length = int(self.headers.get('Content-Length') or 0)
        form = dict(p.split('=', 1) for p in self.rfile.read(length).decode().split('&') if '=' in p)
        if self.path == '/relay/start':
            Google.calls.append(('device', form))
            if Google.start_refused:
                return self._send(*Google.start_refused)
            return self._send(200, {'device_code': 'DEVICE-SECRET', 'user_code': 'GQVQ-JKEC', 'verification_url': 'https://www.google.com/device', 'expires_in': 1800, 'interval': 5})
        if self.path == '/relay/cookies':
            Google.cookie_calls.append(self.headers.get('Authorization'))
            return self._send(*Google.cookie_answers.pop(0))
        if self.path == '/relay/token':
            Google.calls.append(('token', form))
            code, body = Google.token_answers.pop(0)
            return self._send(code, body)
        if self.path == '/oauth/revoke':
            Google.revoked.append(form.get('token'))
            return self._send(200, {})
        return self._send(404, {})

    def do_GET(self):
        url = self.path.split('?')[0]
        q = dict(p.split('=', 1) for p in self.path.split('?', 1)[1].split('&')) if '?' in self.path else {}
        Google.access_seen.append(self.headers.get('Authorization'))
        Google.calls.append((url, q))
        if self.headers.get('Authorization') == 'Bearer EXPIRED':
            return self._send(401, {})
        v = lambda i, title, dur='PT1M5S', pub='2026-10-30T10:00:00Z': {'id': i, 'snippet': {'title': title, 'channelTitle': 'Chan', 'publishedAt': pub, 'thumbnails': {}}, 'contentDetails': {'duration': dur}}  # noqa: E731
        if url == '/api/channels':
            return self._send(200, {'items': [{'snippet': {'title': 'Pasha S', 'country': 'US'}, 'contentDetails': {}}]})
        if url == '/api/subscriptions':
            return self._send(200, {'items': [{'snippet': {'resourceId': {'channelId': 'UCaaaaaaaaaaaaaaaaaaaaaa'}}}, {'snippet': {'resourceId': {'channelId': 'UCbbbbbbbbbbbbbbbbbbbbbb'}}}, {'snippet': {'resourceId': {'channelId': 'UCnouploadsnouploads0000'}}}]})
        if url == '/api/playlistItems':
            pid = q.get('playlistId')
            if pid == 'UUaaaaaaaaaaaaaaaaaaaaaa':
                return self._send(200, {'items': [{'contentDetails': {'videoId': 'oldvideo000', 'videoPublishedAt': '2026-01-01T00:00:00Z'}}]})
            if pid == 'UUbbbbbbbbbbbbbbbbbbbbbb':
                return self._send(200, {'items': [{'contentDetails': {'videoId': 'newvideo000', 'videoPublishedAt': '2026-10-30T00:00:00Z'}}]})
            if pid == 'PLgood':
                return self._send(200, {'items': [{'contentDetails': {'videoId': 'newvideo000'}}, {'contentDetails': {'videoId': 'deletedvid0'}}, {'contentDetails': {'videoId': 'oldvideo000'}}]})
            return self._send(404, {})
        if url == '/api/videos':
            if q.get('chart') == 'mostPopular':
                Google.region = q.get('regionCode')
                return self._send(200, {'items': [v('popular0000', 'Popular'), v('newvideo000', 'Both new and popular')]})
            if q.get('myRating') == 'like':
                return self._send(200, {'items': [v('likedvideo0', 'Liked', 'PT1H2M3S')]})
            ids = urllib.parse.unquote(q.get('id', '')).split(',')
            known = {'oldvideo000': v('oldvideo000', 'Old upload'), 'newvideo000': v('newvideo000', 'New upload', 'PT10M')}
            return self._send(200, {'items': [known[i] for i in ids if i in known]})
        if url == '/api/playlists':
            return self._send(200, {'items': [{'id': 'PLgood', 'snippet': {'title': 'Road trips', 'thumbnails': {'medium': {'url': 'https://i.ytimg.com/vi/newvideo000/mqdefault.jpg'}}}, 'contentDetails': {'itemCount': 3}}]})
        return self._send(404, {})


gsrv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Google)
threading.Thread(target=gsrv.serve_forever, daemon=True).start()
GBASE = f'http://127.0.0.1:{gsrv.server_address[1]}'
resolve.SIGNIN_RELAY = GBASE + '/relay'
resolve.OAUTH_BASE = GBASE + '/oauth'
resolve.API_BASE = GBASE + '/api'
home = tempfile.mkdtemp(prefix='resolve-account-')
state = os.path.join(home, 'state')
ACC = ('--state', state)

a = answer('account')
check(a == {'ok': True, 'signedIn': False, 'configured': False}, 'account: nowhere to keep a sign-in, so none is offered', a)
a = answer(*ACC, 'account')
check(a == {'ok': True, 'signedIn': False, 'configured': True}, 'account: nobody signed in, and no client needed here', a)
a = answer(*ACC, 'feed', '--', 'home')
check(not a['ok'] and a['reason'] == 'signedout', 'signed out: no feed', a)

Google.start_refused = (503, {'error': 'try later'})
a = answer(*ACC, 'signin-start')
check(not a['ok'] and a['reason'] == 'network', 'sign-in: the relay out of order is a connection problem', a)
Google.start_refused = (400, {'error': 'invalid_client'})
a = answer(*ACC, 'signin-start')
check(not a['ok'] and a['reason'] == 'signin' and a['error'] == resolve.WORDS['signin'], 'sign-in: Google refusing says so', a)
Google.start_refused = None

a = answer(*ACC, 'signin-start')
check(a['ok'] and a['code'] == 'GQVQ-JKEC' and a['url'] == 'https://www.google.com/device' and a['interval'] == 5, 'sign-in: the code and where to enter it', a)
check('DEVICE-SECRET' not in json.dumps(a), 'the device code stays here: only the person\'s code leaves')
kind, form = Google.calls[-1]
check(kind == 'device' and form == {}, 'the car sends no client and chooses no scope', form)
check(stat.S_IMODE(os.stat(os.path.join(state, 'device.json')).st_mode) == 0o600, 'the device code is the player\'s alone')

Google.token_answers = [(428, {'error': 'authorization_pending'})]
a = answer(*ACC, 'signin-poll')
check(a == {'ok': True, 'status': 'pending'}, 'poll: still waiting for the phone', a)
kind, form = Google.calls[-1]
check(kind == 'token' and form.get('device_code') == 'DEVICE-SECRET' and not any(k.startswith('client') for k in form), 'poll: the device code, and no client', form)
Google.token_answers = [(403, {'error': 'slow_down'})]
a = answer(*ACC, 'signin-poll')
check(a['status'] == 'pending' and a['interval'] == 10, 'poll: told to slow down', a)
Google.token_answers = [(429, {'error': 'slow_down'})]
a = answer(*ACC, 'signin-poll')
check(a['status'] == 'pending' and a['interval'] == 10, 'poll: the relay telling it to slow down is the same', a)
Google.token_answers = [(503, {'error': 'try later'})]
a = answer(*ACC, 'signin-poll')
check(a == {'ok': True, 'status': 'pending'} and os.path.exists(os.path.join(state, 'device.json')), 'poll: a moment of trouble at the relay keeps the code', a)
with open(os.path.join(state, 'device.json')) as f:
    device = json.load(f)
with open(os.path.join(state, 'device.json'), 'w') as f:
    json.dump(dict(device, expires_at=1), f)
Google.token_answers = [(503, {'error': 'try later'})]
a = answer(*ACC, 'signin-poll')
check(a == {'ok': True, 'status': 'expired'}, 'poll: but not after the code has run out', a)
answer(*ACC, 'signin-start')
Google.token_answers = [(200, {'access_token': 'ACCESS-SECRET', 'refresh_token': 'REFRESH-SECRET', 'expires_in': 3600})]
a = answer(*ACC, 'signin-poll')
check(a == {'ok': True, 'status': 'done', 'name': 'Pasha S'}, 'poll: approved, with the name', a)
check('SECRET' not in json.dumps(a), 'no token leaves')
check(stat.S_IMODE(os.stat(os.path.join(state, 'token.json')).st_mode) == 0o600, 'the tokens are the player\'s alone')
check(not os.path.exists(os.path.join(state, 'device.json')), 'the used device code goes')
a = answer(*ACC, 'account')
check(a == {'ok': True, 'signedIn': True, 'configured': True, 'name': 'Pasha S'}, 'account: signed in, without asking YouTube again', a)

a = answer(*ACC, 'feed', '--', 'subs')
check(a['ok'] and [r['id'] for r in a['rows']] == ['newvideo000', 'oldvideo000'], 'subscriptions: newest upload first, a channel without uploads skipped', a)
check(a['rows'][0]['duration'] == 600 and a['rows'][0]['channel'] == 'Chan' and a['rows'][0]['published'] > 0, 'with their facts', a['rows'][0])
n = len(Google.calls)
b = answer(*ACC, 'feed', '--', 'subs')
check(b == a and len(Google.calls) == n, 'the same list again costs no calls')
check(abs(a['at'] - time.time()) < 60, 'it says when it was fetched', a['at'])
a = answer(*ACC, 'feed', '--', 'home')
check(a['ok'] and [r['id'] for r in a['rows']] == ['newvideo000', 'popular0000', 'oldvideo000'],
      'home: subscriptions and popular in turn, so it does not start as Subscriptions does, each video once', a)
check([u for u, q in Google.calls[n:]] == ['/api/videos'] and Google.calls[-1][1].get('chart') == 'mostPopular',
      'its subscriptions are the list Subscriptions keeps: only what is popular is fetched', Google.calls[n:])
check(Google.region == 'US', 'popular is for the person\'s country', Google.region)
a = answer(*ACC, 'feed', '--', 'liked')
check(a['rows'][0]['id'] == 'likedvideo0' and a['rows'][0]['duration'] == 3723, 'liked videos', a)
a = answer(*ACC, 'feed', '--', 'playlists')
check(a['rows'] == [{'playlist': 'PLgood', 'title': 'Road trips', 'count': 3, 'thumb': 'newvideo000'}], 'playlists', a)
a = answer(*ACC, 'feed', '--', 'playlist:PLgood')
check([r['id'] for r in a['rows']] == ['newvideo000', 'oldvideo000'], 'a playlist in its order, deleted videos left out', a)
for bad in ('nonsense', 'playlist:../../x', 'playlist:'):
    a = answer(*ACC, 'feed', '--', bad)
    check(not a['ok'] and a['reason'] == 'badfeed', f'feed refuses {bad!r}', a)
a = answer(*ACC, 'feed', '--', 'playlist:PLmissing')
check(not a['ok'] and a['reason'] == 'badfeed', 'a playlist that is gone', a)

# an access token that ran out is renewed, and the refresh token kept
tok_path = os.path.join(state, 'token.json')
with open(tok_path) as f:
    tok = json.load(f)
tok['expires_at'] = 0
with open(tok_path, 'w') as f:
    json.dump(tok, f)
shutil.rmtree(os.path.join(state, 'feeds'))
Google.token_answers = [(200, {'access_token': 'ACCESS-2', 'expires_in': 3600})]
a = answer(*ACC, 'feed', '--', 'liked')
check(a['ok'] and Google.access_seen[-1] == 'Bearer ACCESS-2', 'a token that ran out is renewed', Google.access_seen[-1])
kind, form = [c for c in Google.calls if c[0] == 'token'][-1]
check(form.get('grant_type') == 'refresh_token' and not any(k.startswith('client') for k in form), 'through the relay, with no client', form)
with open(tok_path) as f:
    check(json.load(f)['refresh_token'] == 'REFRESH-SECRET', 'and the refresh token is kept')
# refused by YouTube though not expired here: renewed once
with open(tok_path) as f:
    tok = json.load(f)
tok['access_token'] = 'EXPIRED'
with open(tok_path, 'w') as f:
    json.dump(tok, f)
shutil.rmtree(os.path.join(state, 'feeds'))
Google.token_answers = [(200, {'access_token': 'ACCESS-3', 'expires_in': 3600})]
a = answer(*ACC, 'feed', '--', 'liked')
check(a['ok'] and Google.access_seen[-1] == 'Bearer ACCESS-3', 'a 401 renews the token and tries again', Google.access_seen[-2:])

a = answer(*ACC, 'signout')
check(a == {'ok': True}, 'sign out')
check(Google.revoked[-1] == 'REFRESH-SECRET', 'it revokes the token at Google')
check(not os.path.exists(tok_path) and not os.listdir(os.path.join(state, 'feeds')), 'and leaves nothing here')
a = answer(*ACC, 'account')
check(a['signedIn'] is False, 'signed out', a)

# a refresh token Google no longer honours (a client in Testing: 7 days) signs out cleanly
Google.token_answers = [(200, {'access_token': 'A', 'refresh_token': 'R', 'expires_in': 3600})]
answer(*ACC, 'signin-start')
answer(*ACC, 'signin-poll')
with open(tok_path) as f:
    tok = json.load(f)
tok['expires_at'] = 0
with open(tok_path, 'w') as f:
    json.dump(tok, f)
Google.token_answers = [(400, {'error': 'invalid_grant'})]
a = answer(*ACC, 'feed', '--', 'home')
check(not a['ok'] and a['reason'] == 'signedout' and not os.path.exists(tok_path), 'a dead sign-in signs out, and asks to sign in again', a)

for error, status in (('access_denied', 'denied'), ('expired_token', 'expired')):
    answer(*ACC, 'signin-start')
    Google.token_answers = [(403, {'error': error})]
    a = answer(*ACC, 'signin-poll')
    check(a == {'ok': True, 'status': status}, f'poll: {status}', a)
    a = answer(*ACC, 'signin-poll')
    check(a['status'] == 'expired', 'and a finished code is not asked about again', a)

# ---- the video cookies: fetched when YouTube refuses a video as a bot, for the signed-in account the relay allows


def jar(value):
    """A cookie file with one cookie, as a browser extension exports it."""
    return f'# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t1893456000\tSID\t{value}\n'


class BotCheckedYDL(FakeYDL):
    """Refuses as a bot unless given a cookie file holding the value `good` says. `tried` is the value it held each time, `read` all of the file."""
    good = 'COOKIES-1'
    tried = []
    read = ''

    def extract_info(self, url, download=True):
        path = seen['opts'].get('cookiefile')
        held = None
        if path:
            with open(path) as f:
                BotCheckedYDL.read = f.read()
            held = BotCheckedYDL.read.rstrip('\n').split('\t')[-1]
        BotCheckedYDL.tried.append(held)
        if held == BotCheckedYDL.good:
            return {'title': 'T', 'channel': 'C', 'duration': 9, 'formats': [F(720)]}
        if url.endswith('privatevide'):
            raise Exception('ERROR: [youtube] privatevide: Private video.')
        raise Exception("ERROR: [youtube] x: Sign in to confirm you're not a bot.")


def stderr_of(*argv):
    err, old = io.StringIO(), sys.stderr
    sys.stderr = err
    try:
        return answer(*argv), err.getvalue()
    finally:
        sys.stderr = old


sys.modules['yt_dlp'] = types.SimpleNamespace(YoutubeDL=BotCheckedYDL)
cookie_file = os.path.join(state, 'cookies.txt')
VID = ('--cap', '720', *ACC, 'url', '--', 'dQw4w9WgXcQ')
a, err = stderr_of(*VID)
check(not a['ok'] and a['reason'] == 'blocked' and not Google.cookie_calls and not os.path.exists(cookie_file), 'signed out: refused, and no cookies to ask for', a)
check('signedout' in err, 'and the log says why', err)


def signed_in():
    with open(tok_path, 'w') as f:
        json.dump({'access_token': 'ACCESS-C', 'refresh_token': 'REFRESH-C', 'expires_at': time.time() + 3600}, f)


signed_in()
BotCheckedYDL.tried = []
Google.cookie_answers = [(200, {'cookies': jar('COOKIES-1')})]
a, err = stderr_of(*VID)
check(a['ok'] and a['height'] == 720, 'refused as a bot: it fetches the cookies and the video plays', a)
check(Google.cookie_calls == ['Bearer ACCESS-C'], 'it proves who it is with its Google token', Google.cookie_calls)
check(BotCheckedYDL.tried == [None, 'COOKIES-1'], 'first without, then with them', BotCheckedYDL.tried)
check(stat.S_IMODE(os.stat(cookie_file).st_mode) == 0o600, "the cookies are the player's alone")
check('COOKIES-1' not in json.dumps(a) and 'COOKIES-1' not in err, 'no cookie is in the answer or the log', err)

BotCheckedYDL.tried = []
a = answer(*VID)
check(a['ok'] and BotCheckedYDL.tried == ['COOKIES-1'] and len(Google.cookie_calls) == 1, 'the next video uses them straight away', BotCheckedYDL.tried)

BotCheckedYDL.good = 'COOKIES-2'
BotCheckedYDL.tried = []
Google.cookie_answers = [(200, {'cookies': jar('COOKIES-1')})]
a, err = stderr_of(*VID)
check(not a['ok'] and a['reason'] == 'blocked' and BotCheckedYDL.tried == ['COOKIES-1'], 'they stopped working and the relay has nothing newer: refused, without asking YouTube again', BotCheckedYDL.tried)
Google.cookie_answers = [(200, {'cookies': jar('COOKIES-2')})]
BotCheckedYDL.tried = []
a = answer(*VID)
check(a['ok'] and BotCheckedYDL.tried == ['COOKIES-1', 'COOKIES-2'], 'new ones on the relay: the car picks them up by itself', BotCheckedYDL.tried)

BotCheckedYDL.good = 'COOKIES-3'
for code, body, what in ((403, {'error': 'not this account'}, 'another account'), (404, {'error': 'no cookies here'}, 'none set'), (503, {'error': 'try later'}, 'the relay down')):
    Google.cookie_answers = [(code, body)]
    a = answer(*VID)
    check(not a['ok'] and a['reason'] == 'blocked', f'cookies not given, {what}: still the refusal', a)

Google.cookie_answers = [(401, {'error': 'not signed in'}), (200, {'cookies': jar('COOKIES-3')})]
Google.token_answers = [(200, {'access_token': 'ACCESS-D', 'expires_in': 3600})]
Google.cookie_calls = []
a = answer(*VID)
check(a['ok'] and Google.cookie_calls == ['Bearer ACCESS-C', 'Bearer ACCESS-D'], 'a token the relay refuses is renewed once', Google.cookie_calls)

Google.cookie_calls = []
BotCheckedYDL.tried = []
BotCheckedYDL.good = 'NEVER'
a = answer('--cap', '720', *ACC, 'url', '--', 'privatevide')
check(not a['ok'] and a['reason'] == 'private' and not Google.cookie_calls, 'any other refusal asks for nothing', a)


def sign_in_expired():
    signed_in()
    with open(tok_path) as f:
        tok = json.load(f)
    tok['expires_at'] = 0
    with open(tok_path, 'w') as f:
        json.dump(tok, f)
    Google.token_answers = [(400, {'error': 'invalid_grant'})]


sign_in_expired()
a = answer(*ACC, 'feed', '--', 'home')
check(not a['ok'] and a['reason'] == 'signedout' and not os.path.exists(tok_path), 'a sign-in that expires signs out', a)
check(os.path.exists(cookie_file), 'but leaves the cookies')
BotCheckedYDL.good = 'COOKIES-3'
BotCheckedYDL.tried = []
a = answer(*VID)
check(a['ok'] and BotCheckedYDL.tried == ['COOKIES-3'] and not Google.cookie_calls, 'so video still plays, with nothing to ask for', BotCheckedYDL.tried)

BotCheckedYDL.good = 'COOKIES-4'
a, err = stderr_of(*VID)
check(not a['ok'] and a['reason'] == 'blocked' and 'signedout' in err and not Google.cookie_calls, 'they stop working after that: refused, and the log says why', err)
sign_in_expired()
a = answer(*VID)
check(not a['ok'] and a['reason'] == 'blocked' and os.path.exists(cookie_file) and not os.path.exists(tok_path), 'the same when it is the fetch that finds the sign-in dead', a)

signed_in()
Google.cookie_answers = [(200, {'cookies': jar('COOKIES-4')})]
a = answer(*VID)
check(a['ok'] and Google.cookie_calls == ['Bearer ACCESS-C'], 'a new sign-in gets the newer ones', Google.cookie_calls)

# ---- a line yt-dlp can't read: it prints it in the player's log, value and all, or quotes it as it refuses the whole file. test_real_cookies.py has
# what the real one does with these
FAKE = 'FAKE-COOKIE-VALUE'
HEADER = '# Netscape HTTP Cookie File\n'
GOOD_LINE = '.youtube.com\tTRUE\t/\tTRUE\t1893456000\tYSC\tGOOD-1\n'
BAD_LINES = {
    'too few fields': f'.youtube.com\tTRUE\t/\tTRUE\tSID\t{FAKE}\n',
    'too many fields': f'.youtube.com\tTRUE\t/\tTRUE\t1\tSID\t{FAKE}\tmore\n',
    'a date for an expiry': f'.youtube.com\tTRUE\t/\tTRUE\t2030-01-01\tSID\t{FAKE}\n',
    'a negative expiry': f'.youtube.com\tTRUE\t/\tTRUE\t-1\tSID\t{FAKE}\n',
    'an expiry with a digit that is no digit': f'.youtube.com\tTRUE\t/\tTRUE\t\u00b2\tSID\t{FAKE}\n',
    'an expiry too long to be a number': f'.youtube.com\tTRUE\t/\tTRUE\t{"1" * 400}\tSID\t{FAKE}\n',
    'a flag that disagrees with the dot': f'.youtube.com\tFALSE\t/\tTRUE\t1\tSID\t{FAKE}\n',
    'TRUE with no dot': f'youtube.com\tTRUE\t/\tTRUE\t1\tSID\t{FAKE}\n',
    'HttpOnly, too few fields': f'#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\tSID\t{FAKE}\n',
    'an indented comment': f'  # SID {FAKE}\n',
    'a line of JSON': '[{"name":"SID","value":"%s"}]\n' % FAKE,
}
for what, line in BAD_LINES.items():
    readable, bad = resolve._readable_cookies(HEADER + GOOD_LINE + line)
    check(readable == HEADER + GOOD_LINE and bad == 1, f'left out: {what}', (readable, bad))
readable, bad = resolve._readable_cookies(HEADER + f'.youtube.com\tTRUE\t/\tTRUE\r1\tSID\t{FAKE}\n')
check(readable == '' and bad == 2, 'a lone CR ends a line for yt-dlp too: both halves are left out', (readable, bad))

FINE = ('.youtube.com\tTRUE\t/\tTRUE\t1893456000\tYSC\tv1\n', 'www.youtube.com\tFALSE\t/\tFALSE\t0\tHOST\tv2\n', '.youtube.com\tTRUE\t/\tTRUE\t\tSESSION\tv3\n',
        '#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t1\tLOGIN_INFO\tv4\n', f'.youtube.com\tTRUE\t/\tTRUE\t{"9" * 18}\tFAR\tv5\n', '.youtube.com\tTRUE\t/\tTRUE\t1\tEMPTY\t\n')
readable, bad = resolve._readable_cookies(HEADER + ''.join(FINE))
check(readable == HEADER + ''.join(FINE) and not bad, 'what yt-dlp can read stays as it was', readable)
readable, bad = resolve._readable_cookies(HEADER.replace('\n', '\r\n') + '# a comment\r\n\r\n' + GOOD_LINE.replace('\n', '\r\n'))
check(readable == HEADER + GOOD_LINE and not bad, "a file with Windows' line ends is fine", readable)
check(resolve._readable_cookies(GOOD_LINE.rstrip('\n')) == (HEADER + GOOD_LINE, 0), 'with no header it gets one, or yt-dlp would refuse it all')
check(resolve._readable_cookies(HEADER + '# only a comment\n') == ('', 0), 'nothing to keep')


def fresh_cookies(*removed):
    for name in removed or ('cookies.txt', 'cookies.json'):
        if os.path.exists(os.path.join(state, name)):
            os.unlink(os.path.join(state, name))
    BotCheckedYDL.tried = []
    Google.cookie_calls = []


def on_the_car(text, mode='w'):
    fresh_cookies()
    with open(cookie_file, mode, **({} if 'b' in mode else {'encoding': 'utf-8', 'newline': ''})) as f:
        f.write(text)
    os.chmod(cookie_file, 0o600)


BotCheckedYDL.good = 'GOOD-1'
for what, line in BAD_LINES.items():
    fresh_cookies()
    with_bad = HEADER + GOOD_LINE + line
    Google.cookie_answers = [(200, {'cookies': with_bad})]
    a, err = stderr_of(*VID)
    check(a['ok'] and BotCheckedYDL.read == HEADER + GOOD_LINE, f'from the relay, {what}: yt-dlp never sees it, and the video plays', BotCheckedYDL.read)
    check(FAKE not in err and FAKE not in json.dumps(a), 'no value in the answer or the log', err)
    check('left out: 1' in err and 'new ones from the relay' in err, 'and the log says how many, and not what', err)
    with open(cookie_file, encoding='utf-8') as f:
        kept = f.read()
    check(FAKE not in kept and stat.S_IMODE(os.stat(cookie_file).st_mode) == 0o600, 'nor is it on the car, and the file is still the player\'s alone')

BotCheckedYDL.good = 'NOT-THESE'
BotCheckedYDL.tried = []
Google.cookie_answers = [(200, {'cookies': with_bad})]
a, err = stderr_of(*VID)
check('no newer ones' in err and 'left out' not in err and BotCheckedYDL.tried == ['GOOD-1'], 'the same file again is known by what the relay sent, not by what was kept', err)

BotCheckedYDL.good = 'GOOD-1'
fresh_cookies()
Google.cookie_answers = [(200, {'cookies': GOOD_LINE})]
a, err = stderr_of(*VID)
check(a['ok'] and BotCheckedYDL.read == HEADER + GOOD_LINE and 'left out' not in err, 'the relay has a file with no header: the car adds it, and video plays', BotCheckedYDL.read)

fresh_cookies()
Google.cookie_answers = [(200, {'cookies': HEADER + f'.youtube.com\tTRUE\t/\tTRUE\tSID\t{FAKE}\n'})]
a, err = stderr_of(*VID)
check(not a['ok'] and a['reason'] == 'blocked' and not os.path.exists(cookie_file), 'the relay has nothing yt-dlp can read: no file, and the refusal stands', a)
check(FAKE not in err and 'none that yt-dlp can read' in err, 'and the log says so', err)
check(not os.path.exists(os.path.join(state, 'cookies.json')), 'it is not remembered as the newest')
Google.cookie_answers = [(200, {'cookies': jar('GOOD-1')})]
BotCheckedYDL.tried = []
a = answer(*VID)
check(a['ok'] and BotCheckedYDL.tried == [None, 'GOOD-1'], 'so a better file there is picked up', BotCheckedYDL.tried)

# already on the car, from an older player, half written, or written back by yt-dlp: _fetch_cookies never sees these, and the relay has "no newer ones"
for what, line in BAD_LINES.items():
    on_the_car(HEADER + GOOD_LINE + line)
    a, err = stderr_of(*VID)
    check(a['ok'] and BotCheckedYDL.read == HEADER + GOOD_LINE and FAKE not in err, f'already on the car, {what}: yt-dlp never sees it', (BotCheckedYDL.read, err))
    check('left out: 1' in err and not Google.cookie_calls and stat.S_IMODE(os.stat(cookie_file).st_mode) == 0o600, 'nothing is asked of the relay, and the file is still the player\'s alone', err)
    a, err = stderr_of(*VID)
    check('left out' not in err, 'and it is said once', err)

on_the_car(HEADER + GOOD_LINE + '.youtube.com\tTRUE\t/\tTRUE\t1893')
a, err = stderr_of(*VID)
check(a['ok'] and BotCheckedYDL.read == HEADER + GOOD_LINE, 'half a line, from a resolver stopped as yt-dlp wrote the file', BotCheckedYDL.read)
on_the_car(GOOD_LINE)
a, err = stderr_of(*VID)
check(a['ok'] and BotCheckedYDL.read == HEADER + GOOD_LINE and 'left out' not in err, 'no header on the car: it gets one', BotCheckedYDL.read)

SAVED = HEADER + '# This file is generated by yt-dlp.  Do not edit.\n\n' + GOOD_LINE
on_the_car(SAVED)
inode = os.stat(cookie_file).st_ino
a, err = stderr_of(*VID)
check(a['ok'] and BotCheckedYDL.read == SAVED and os.stat(cookie_file).st_ino == inode and 'left out' not in err, 'a file yt-dlp wrote is left alone', err)

for what, text, mode in (('nothing but bad lines', HEADER + BAD_LINES['too few fields'], 'w'), ('no cookies at all, from a write that stopped', '', 'w'), ('bytes that are not text', b'\xff\xfe' + FAKE.encode() + b'\n', 'wb')):
    on_the_car(text, mode)
    with open(os.path.join(state, 'cookies.json'), 'w') as f:
        json.dump({'sha256': 'what the relay sent'}, f)
    Google.cookie_answers = [(200, {'cookies': jar('GOOD-1')})]
    a, err = stderr_of(*VID)
    check(a['ok'] and BotCheckedYDL.tried == [None, 'GOOD-1'] and FAKE not in err, f'{what}: it goes, and the relay is asked again', (BotCheckedYDL.tried, err))

a = answer(*ACC, 'signout')
check(not os.path.exists(cookie_file) and not os.path.exists(os.path.join(state, 'cookies.json')), 'signing out takes the cookies off the car')
sys.modules['yt_dlp'] = types.SimpleNamespace(YoutubeDL=FakeYDL)

# ---- the API's calls share one connection: on a slow link a handshake for each was most of a list's wait


class Kept(Google):
    """The API's host as it really answers: HTTP/1.1, the connection kept, also after a refusal. The relay stays on the plain stand-in."""
    protocol_version = 'HTTP/1.1'
    connections = 0
    gets = 0
    chunked = True      # as the real host does
    drop_each = False   # closes after each answer, without having said it would
    script = []         # what the next calls get, before the usual answers: (status, answer), None for the usual, 'vanish' or 'hang'
    many = 0            # subscriptions to that many channels, each with its own uploads, whatever order their calls come in
    refuse_uploads = {}     # what a call for a channel's uploads gets instead: {channel number: (status, answer)}, or {'token': ...} for a token
    lock = threading.Lock()
    at_once = 0
    most_at_once = 0

    def setup(self):
        with Kept.lock:
            Kept.connections += 1
        super().setup()

    def _many(self):
        """The answers of an account with Kept.many subscriptions: channel c's upload u was published c days and u hours after New Year."""
        url = self.path.split('?')[0]
        q = urllib.parse.parse_qs(self.path.split('?', 1)[1]) if '?' in self.path else {}
        q = {k: v[0] for k, v in q.items()}
        Google.calls.append((url, q))
        Google.access_seen.append(self.headers.get('Authorization'))
        if url == '/api/subscriptions':
            return self._send(200, {'items': [{'snippet': {'resourceId': {'channelId': f'UC{c:022d}'}}} for c in range(Kept.many)]})
        if url == '/api/playlistItems':
            c = int(q['playlistId'][2:])
            refused = Kept.refuse_uploads.get(c) or Kept.refuse_uploads.get(self.headers.get('Authorization'))
            if refused:
                return self._send(*refused)
            return self._send(200, {'items': [{'contentDetails': {'videoId': f'v{c:02d}u{u:07d}', 'videoPublishedAt': many_published(c, u)}}
                                              for u in range(resolve.UPLOADS_PER_CHANNEL)]})
        if url == '/api/videos' and 'id' in q:
            return self._send(200, {'items': [{'id': i, 'snippet': {'title': i, 'channelTitle': 'Chan', 'publishedAt': '2026-01-01T00:00:00Z'},
                                               'contentDetails': {'duration': 'PT1M'}} for i in q['id'].split(',')]})
        return self._send(200, {'items': []})

    def _send(self, code, obj):
        if not Kept.chunked:
            return super()._send(code, obj)
        body = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Transfer-Encoding', 'chunked')
        self.end_headers()
        self.wfile.write(b'%x\r\n%s\r\n0\r\n\r\n' % (len(body), body))

    def do_GET(self):
        with Kept.lock:
            Kept.gets += 1
        if not Kept.many:
            return self._get()
        with Kept.lock:
            Kept.at_once += 1
            Kept.most_at_once = max(Kept.most_at_once, Kept.at_once)
        try:
            time.sleep(0.02)    # long enough for calls at once to meet here
            return self._many()
        finally:
            with Kept.lock:
                Kept.at_once -= 1

    def _get(self):
        step = Kept.script.pop(0) if Kept.script else None
        if step == 'vanish':
            self.close_connection = True
            return
        if step == 'hang':
            time.sleep(1)
            self.close_connection = True
            return
        if step:
            return self._send(*step)
        super().do_GET()
        if Kept.drop_each:
            self.close_connection = True


def many_published(c, u):
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(1767225600 + c * 86400 + u * 3600))


def kept_start(chunked=True, drop_each=False, script=(), many=0, refuse_uploads=None):
    """Signed in, nothing in the feed cache, and the host's counts at zero."""
    signed_in()
    shutil.rmtree(os.path.join(state, 'feeds'), ignore_errors=True)
    Kept.connections, Kept.gets, Kept.chunked, Kept.drop_each, Kept.script = 0, 0, chunked, drop_each, list(script)
    Kept.many, Kept.refuse_uploads, Kept.most_at_once = many, dict(refuse_uploads or {}), 0


def feeds_kept():
    folder = os.path.join(state, 'feeds')
    return {n: os.path.join(folder, n) for n in os.listdir(folder)}


def restamp(at):
    """Every kept list, as if saved at `at`."""
    for path in feeds_kept().values():
        with open(path) as f:
            kept = json.load(f)
        with open(path, 'w') as f:
            json.dump(dict(kept, at=at), f)


HOME_IDS = ['newvideo000', 'popular0000', 'oldvideo000']
HOME_CALLS = 6      # the subscriptions, their 3 channels' uploads (one has none: a 404), the videos, what is popular
ksrv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Kept)
ksrv.handle_error = lambda *a: None     # hanging up on it is part of these tests
threading.Thread(target=ksrv.serve_forever, daemon=True).start()
resolve.API_BASE = f'http://127.0.0.1:{ksrv.server_address[1]}/api'
AT_ONCE = resolve.SUB_AT_ONCE
resolve.SUB_AT_ONCE = 1     # one call at a time, until the calls at once below: each of these scripts what the next call gets

for chunked, how in ((True, 'in chunks'), (False, 'with a length')):
    kept_start(chunked=chunked)
    a = answer(*ACC, 'feed', '--', 'home')
    check(a['ok'] and [r['id'] for r in a['rows']] == HOME_IDS, f'home over a kept connection, answers {how}: the same rows', a)
    check(Kept.gets == HOME_CALLS and Kept.connections == 1, f'{HOME_CALLS} calls on one connection, past the 404 of a channel with no uploads, {how}', (Kept.gets, Kept.connections))

# what a list won't show isn't fetched: on a slow link the answers' bytes are the other half of the wait
kept_start()
answer(*ACC, 'feed', '--', 'home')
asked = next(q for u, q in reversed(Google.calls) if u == '/api/subscriptions')
check(asked.get('maxResults') == str(resolve.SUB_CHANNELS), 'only the subscriptions whose uploads it will read', asked)


def videos_asked_for():
    q = next(q for u, q in reversed(Google.calls) if u == '/api/videos' and 'id' in q)
    return urllib.parse.unquote(q['id']).split(',')


def uploads_asked_for():
    return [q['playlistId'] for u, q in Google.calls if u == '/api/playlistItems']


NEWEST = [f'v{c:02d}u{u:07d}' for c in range(resolve.SUB_CHANNELS - 1, -1, -1) for u in range(resolve.UPLOADS_PER_CHANNEL - 1, -1, -1)][:resolve.FEED_ROWS]
kept_start(many=resolve.SUB_CHANNELS)
del Google.calls[:]
a = answer(*ACC, 'feed', '--', 'subs')
check(len(uploads_asked_for()) == resolve.SUB_CHANNELS, f'subscriptions: the uploads of all {resolve.SUB_CHANNELS} channels, not 12', len(uploads_asked_for()))
check([r['id'] for r in a['rows']] == NEWEST and videos_asked_for() == NEWEST, 'and the newest 24 of them, whichever channel they are from', [r['id'] for r in a['rows']])
n = len(Google.calls)
b = answer(*ACC, 'feed', '--', 'home')
check([r['id'] for r in b['rows']] == NEWEST and len(Google.calls) == n + 1, 'home after it: the same list, kept, and only what is popular is asked for',
      Google.calls[n:])

kept_start()
a = answer(*ACC, 'feed', '--', 'home')
Kept.connections, Kept.gets = 0, 0
b = answer(*ACC, 'feed', '--', 'home')
check(b == a and Kept.connections == 0 and Kept.gets == 0, 'the ten-minute cache still costs no calls, and no connection', (Kept.gets, Kept.connections))
restamp(time.time() - resolve.FEED_TTL_S - 1)
b = answer(*ACC, 'feed', '--', 'home')
check(b['rows'] == a['rows'] and b['at'] > a['at'] and Kept.gets == HOME_CALLS and Kept.connections == 1, 'and after ten minutes it asks again', (Kept.gets, Kept.connections))

# the unit's clock went back: a list saved at a time still to come was kept until the clock got there, which was days of the same cards
Kept.gets = 0
restamp(time.time() + 3 * 86400)
b, err = stderr_of(*ACC, 'feed', '--', 'home')
check(b['rows'] == a['rows'] and Kept.gets == HOME_CALLS, 'a list saved ahead of this clock is old: it is asked for again', Kept.gets)
check('ahead of this clock' in err and '3.0 days' in err, 'and the log says by how much', err)
Kept.gets = 0
b = answer(*ACC, 'feed', '--', 'home')
check(Kept.gets == 0, 'saved again now, it is kept as usual', Kept.gets)

# the driver asked: nothing kept is used, and what is fetched is kept in its place
Kept.gets = 0
b, err = stderr_of(*ACC, 'feed', '--', 'fresh home')
check(b['ok'] and b['rows'] == a['rows'] and Kept.gets == HOME_CALLS, 'fresh: fetched now, though it was kept', Kept.gets)
check('subs fetched fresh in' in err and 'popular fetched fresh in' in err, 'both of its parts', err)
Kept.gets = 0
b, err = stderr_of(*ACC, 'feed', '--', 'fresh liked')
check(b['ok'] and b['rows'][0]['id'] == 'likedvideo0' and Kept.gets == 1, 'fresh, for another list', Kept.gets)
c, err = stderr_of(*ACC, 'feed', '--', 'liked')
check(c['rows'] == b['rows'] and c['at'] == b['at'] and Kept.gets == 1, 'and that is what is kept now', (Kept.gets, err))
check(re.search(r'^resolve\.py: feed liked: 1 row, first likedvideo0, kept \d+ s$', err, re.M), 'the log: which list, how many rows, the first, and from where', err)
a = answer(*ACC, 'feed', '--', 'fresh nonsense')
check(not a['ok'] and a['reason'] == 'badfeed', 'fresh is no way round a list that does not exist', a)

# what each tab gets is its own: a car showed the same cards on all of them
lists = {name: [r.get('id') or r.get('playlist') for r in answer(*ACC, 'feed', '--', name)['rows']] for name in ('home', 'subs', 'liked', 'playlists')}
check(len({json.dumps(v) for v in lists.values()}) == 4, 'every tab its own list', lists)

# a kept list that is not what this file writes: fetched again, not an error
for bad in ({'at': 'yesterday', 'rows': []}, {'rows': [{'id': 'x'}]}, {'at': time.time(), 'rows': 'x'}, ['a list']):
    for path in feeds_kept().values():
        with open(path, 'w') as f:
            json.dump(bad, f)
    Kept.gets = 0
    a = answer(*ACC, 'feed', '--', 'liked')
    check(a['ok'] and a['rows'][0]['id'] == 'likedvideo0' and Kept.gets == 1, f'a kept list like {json.dumps(bad)[:30]} is fetched again', a)

kept_start(script=[(401, {'error': 'token gone'})])
Google.token_answers = [(200, {'access_token': 'ACCESS-K', 'expires_in': 3600})]
a = answer(*ACC, 'feed', '--', 'liked')
check(a['ok'] and Google.access_seen[-1] == 'Bearer ACCESS-K', 'a 401 renews the token and tries again', Google.access_seen[-2:])
check(Kept.gets == 2 and Kept.connections == 1, 'on the same connection', (Kept.gets, Kept.connections))
kept_start(script=[(401, {}), (401, {})])
Google.token_answers = [(200, {'access_token': 'ACCESS-K', 'expires_in': 3600})]
a = answer(*ACC, 'feed', '--', 'liked')
check(not a['ok'] and a['reason'] == 'extractor' and Kept.gets == 2, 'a second 401 is the end of it, with the reason it had', (a, Kept.gets))

for chunked, how in ((True, 'in chunks'), (False, 'with a length')):
    for step, reason, what in (((403, {'error': {}}), 'quota', 'a 403'), ((404, {}), 'badfeed', 'a 404'), ((500, {}), 'extractor', 'a 500'), ((429, {}), 'extractor', 'a 429'),
                               ((302, {}), 'extractor', 'a redirect, which the API has no use for')):
        kept_start(chunked=chunked, script=[step])
        a = answer(*ACC, 'feed', '--', 'liked')
        check(not a['ok'] and a['reason'] == reason and Kept.gets == 1, f'{what} {how} is {reason}, as it was', a)
kept_start(script=[(200, b'not json')])
a = answer(*ACC, 'feed', '--', 'liked')
check(not a['ok'] and a['reason'] == 'network', 'an answer that makes no sense is a connection problem, as it was', a)
kept_start(script=[None, None, None, None, None, (403, {})])
a = answer(*ACC, 'feed', '--', 'home')
check(a['ok'] and [r['id'] for r in a['rows']] == ['newvideo000', 'oldvideo000'] and Kept.connections == 1, 'popular refused: home still has the subscriptions', a)

kept_start(drop_each=True)
a = answer(*ACC, 'feed', '--', 'home')
check(a['ok'] and [r['id'] for r in a['rows']] == HOME_IDS, 'a host that closes after each answer without saying so: the same rows', a)
check(Kept.connections > 1, 'over new connections', (Kept.gets, Kept.connections))
kept_start(script=[None, 'vanish'])
a = answer(*ACC, 'feed', '--', 'home')
check(a['ok'] and [r['id'] for r in a['rows']] == HOME_IDS and Kept.connections == 2, 'a used connection that goes: one new one, and the rest on that', (a, Kept.connections))
kept_start(script=[None, 'vanish', 'vanish', 'vanish', 'vanish'])
a = answer(*ACC, 'feed', '--', 'home')
check(not a['ok'] and a['reason'] == 'network' and Kept.gets == 3 and len(Kept.script) == 2, 'the new one goes too: refused, with no third try', (a, Kept.gets))

kept_start(script=['vanish', 'vanish'])
a = answer(*ACC, 'feed', '--', 'liked')
check(not a['ok'] and a['reason'] == 'network' and Kept.gets == 1, 'a new connection that fails is the network: nothing to try again', (a, Kept.gets))
resolve.HTTP_TIMEOUT_S = 0.3
kept_start(script=[None, 'hang'])
a = answer(*ACC, 'feed', '--', 'home')
check(not a['ok'] and a['reason'] == 'network' and Kept.gets == 2 and Kept.connections == 1, 'a used connection that is only slow: refused, since the link is why', (a, Kept.gets, Kept.connections))
resolve.HTTP_TIMEOUT_S = 10

for chunked, how in ((True, 'in chunks'), (False, 'with a length')):
    kept_start(chunked=chunked, script=[(200, {'items': 'x' * (4 * 1024 * 1024)})])
    run_args = types.SimpleNamespace(state=state, api=None)
    try:
        resolve._api(run_args, 'videos', myRating='like')
        check(False, f'an answer over the limit {how} is refused')
    except resolve.Refused as e:
        check(e.reason == 'network' and all(c.sock is None for c in run_args.api.values()), f'an answer over the limit {how} is refused, and its connection not kept', e.reason)
    check(resolve._api(run_args, 'videos', myRating='like')['items'][0]['id'] == 'likedvideo0' and Kept.connections == 2, f'and its rest is not read as the next answer {how}', Kept.connections)

# the channels' uploads, a few at a time: 50 calls one after another would be most of the player's 40 s on a slow link
resolve.SUB_AT_ONCE = AT_ONCE
for chunked, how in ((True, 'in chunks'), (False, 'with a length')):
    kept_start(chunked=chunked, many=resolve.SUB_CHANNELS)
    del Google.calls[:]
    a = answer(*ACC, 'feed', '--', 'subs')
    check(a['ok'] and [r['id'] for r in a['rows']] == NEWEST, f'at once, answers {how}: the same rows, in the same order', a)
    check(1 < Kept.most_at_once <= resolve.SUB_AT_ONCE, f'no more than {resolve.SUB_AT_ONCE} calls at a time, {how}', Kept.most_at_once)
    check(Kept.connections == resolve.SUB_AT_ONCE and Kept.gets == resolve.SUB_CHANNELS + 2,
          f'a connection each, kept for the calls that follow, {how}', (Kept.connections, Kept.gets))
    check(sorted(uploads_asked_for()) == sorted(f'UU{c:022d}' for c in range(resolve.SUB_CHANNELS)), f'every channel once, {how}')

kept_start(many=resolve.SUB_CHANNELS, refuse_uploads={17: (403, {'error': {}})})
a, err = stderr_of(*ACC, 'feed', '--', 'subs')
check(not a['ok'] and a['reason'] == 'quota', 'one channel refused for the quota: the list is refused, with that reason', a)
check(Kept.gets < 1 + resolve.SUB_CHANNELS, 'and nothing more is started once it was', Kept.gets)
check('resolve.py: feed subs: refused, quota, after' in err, 'the log says so', err)
kept_start(many=resolve.SUB_CHANNELS, refuse_uploads={3: (404, {})})
a = answer(*ACC, 'feed', '--', 'subs')
check(a['ok'] and not any(r['id'].startswith('v03u') for r in a['rows']) and len(a['rows']) == resolve.FEED_ROWS, 'a channel with no uploads is left out, as before', a['rows'][:2])

# a token that runs out with calls at once: renewed once, not by each of them
kept_start(many=resolve.SUB_CHANNELS, refuse_uploads={'Bearer ACCESS-C': (401, {})})
Google.token_answers = [(200, {'access_token': 'ACCESS-AT-ONCE', 'expires_in': 3600})]
renewals = len([c for c in Google.calls if c[0] == 'token'])
a = answer(*ACC, 'feed', '--', 'subs')
check(a['ok'] and [r['id'] for r in a['rows']] == NEWEST, 'every call refused at once with the old token: the list still comes', a)
check(len([c for c in Google.calls if c[0] == 'token']) == renewals + 1 and not Google.token_answers, 'and the token was renewed once', Google.token_answers)
kept_start()

resolve.API_BASE = 'http://127.0.0.1:9/api'
kept_start()
a = answer(*ACC, 'feed', '--', 'liked')
check(not a['ok'] and a['reason'] == 'network' and Kept.connections == 0, 'nothing answering is the network', a)


class CountingProxy(http.server.BaseHTTPRequestHandler):
    seen = []

    def log_message(self, *a):
        pass

    def do_CONNECT(self):
        CountingProxy.seen.append(self.path)
        self.send_error(502)


psrv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), CountingProxy)
threading.Thread(target=psrv.serve_forever, daemon=True).start()
old_env = {k: os.environ.pop(k, None) for k in ('https_proxy', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY', 'all_proxy', 'ALL_PROXY')}
resolve.API_BASE = 'https://api.example.test/youtube/v3'
for proxy, how in ((f'http://127.0.0.1:{psrv.server_address[1]}', 'a proxy'), (f'127.0.0.1:{psrv.server_address[1]}', 'a proxy with no scheme')):
    os.environ['https_proxy'] = proxy
    CountingProxy.seen = []
    kept_start()
    a = answer(*ACC, 'feed', '--', 'liked')
    check(CountingProxy.seen == ['api.example.test:443'] and a['reason'] == 'network', f'{how} in the environment carries the API, as urllib would', (CountingProxy.seen, a))
os.environ['no_proxy'] = 'api.example.test'
check(resolve._api_connection().host == 'api.example.test', 'unless no_proxy says otherwise')
del os.environ['no_proxy']
conn = resolve._api_connection()
check(conn._context.verify_mode == ssl.CERT_REQUIRED and conn._context.check_hostname, 'the certificate and the name are still checked')
del os.environ['https_proxy']
for k, v in old_env.items():
    if v is not None:
        os.environ[k] = v
psrv.shutdown()
ksrv.shutdown()
resolve.API_BASE = GBASE + '/api'
os.unlink(tok_path)

# ---- the quick way: one client, no player, no QuickJS. The long way for whatever it can't do


class WayYDL(FakeYDL):
    """Answers by which way asks. An answer may be a function, given what yt-dlp was told."""
    calls = []
    quick = None
    long = None

    def __init__(self, opts):
        super().__init__(opts)
        self.opts = opts
        WayYDL.calls.append(opts)

    def extract_info(self, url, download=True):
        a = WayYDL.quick if 'extractor_args' in self.opts else WayYDL.long
        if callable(a):
            a = a(self.opts)
        if isinstance(a, Exception):
            raise a
        return a


def S(height, fps=30, **more):
    return dict(F(height, fps), **more)


AAC = {'url': 'https://a/1', 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'abr': 128, 'protocol': 'https'}
way = tempfile.mkdtemp(prefix='resolve-way-')
way_state = os.path.join(way, 'state')
way_cache = os.path.join(way, 'cache')
os.makedirs(way_state)
WAY = ('--cap', '720', '--cache', way_cache, '--state', way_state)
sys.modules['yt_dlp'] = types.SimpleNamespace(YoutubeDL=WayYDL)
real_visitor = resolve._visitor_data
resolve._visitor_data = lambda: 'VISITOR'
BOT = Exception("ERROR: [youtube] x: Sign in to confirm you're not a bot.")


def go(*argv):
    WayYDL.calls = []
    return stderr_of(*(argv or WAY), 'url', '--', 'dQw4w9WgXcQ')


WayYDL.quick = {'title': 'Q', 'duration': 9, 'formats': [S(720), S(480), AAC], 'subtitles': {'en': [{'ext': 'json3', 'url': 'https://s/en'}]}}
WayYDL.long = Exception('the long way was asked')
a, err = go()
check(a['ok'] and a['height'] == 720 and a['audio_url'] == 'https://a/1' and len(WayYDL.calls) == 1, 'a video the client has: nothing more is asked', a)
args_of = WayYDL.calls[0]['extractor_args']['youtube']
check(args_of['player_client'] == ['visionos'], 'it asks the client that needs no player', args_of)
check({'webpage', 'js', 'initial_data', 'configs'} <= set(args_of['player_skip']), 'and for none of the large things', args_of)
check(args_of['visitor_data'] == ['VISITOR'] and args_of['skip'] == ['hls'], 'with its visitor data, and no manifest it will not play', args_of)
check(WayYDL.calls[0]['extractor_retries'] == 0, 'one try: there is another way', WayYDL.calls[0])
check(os.path.exists(os.path.join(way_cache, 'subs', 'dQw4w9WgXcQ.track')), 'its subtitle track is kept as ever')
found = [line for line in err.splitlines() if ' found ' in line]
check(len(found) == 1 and 'the quick way' in found[0] and 'starting Python' in found[0], 'the log says how, and how long', err)

with open(os.path.join(way_state, 'cookies.txt'), 'w') as f:
    f.write(jar('COOKIES'))
a, err = go()
check(a['ok'] and 'cookiefile' not in WayYDL.calls[0], 'it never carries the cookies: the client takes none, and yt-dlp would pass over it', WayYDL.calls[0])

LONG = {'title': 'L', 'channel': 'C', 'duration': 9, 'formats': [S(720, tbr=2000), AAC]}
WayYDL.long = LONG
WayYDL.quick = BOT
a, err = go()
check(a['ok'] and a['title'] == 'L' and len(WayYDL.calls) == 2, 'refused: the long way plays it', a)
check(WayYDL.calls[1].get('cookiefile') and 'extractor_args' not in WayYDL.calls[1], 'with the cookies, and as yt-dlp would by itself', WayYDL.calls[1])
check('not found the quick way' in err and 'the long way, with cookies' in err, 'and the log says so', err)
os.unlink(os.path.join(way_state, 'cookies.txt'))

for quick, what in ((Exception('ERROR: [youtube] x: No video formats found!'), 'a live stream, whose manifest it did not ask for'),
                    (Exception('Sign in to confirm your age.'), 'an age limit'),
                    ({'title': 'Q', 'formats': [S(720, vcodec='vp9')]}, 'no H.264'),
                    ({'title': 'Q', 'formats': []}, 'no streams'),
                    ({'title': 'Q', 'formats': [S(720, 60), S(480, 30), AAC]}, 'filmed at 60 fps: 480p here, where the long way has 720p at 30'),
                    ({'title': 'Q', 'formats': [S(480, 30), S(720, vcodec='vp9'), AAC]}, 'no H.264 as tall as the VP9')):
    WayYDL.quick = quick
    a, err = go()
    check(a['ok'] and a['title'] == 'L' and a['height'] == 720 and len(WayYDL.calls) == 2, f'{what}: the long way', a)

for formats, height, cap, what in (([S(480, 30), AAC], 480, '720', 'as tall as the video gets'),
                                   ([S(640, 30), S(854, 30), S(1280, 30), AAC], 640, '720', 'an upright video: nothing between its 640 and the cap'),
                                   ([S(480, 30), S(720, 60), AAC], 480, '480', 'the 720p60 is over the cap in Settings'),
                                   ([S(360, 30), {'url': 'https://s/', 'height': 720, 'vcodec': 'none', 'acodec': 'none', 'protocol': 'mhtml'}, AAC], 360, '720', 'storyboards are not streams')):
    WayYDL.quick = {'title': 'Q', 'formats': formats}
    WayYDL.long = Exception('the long way was asked')
    a, err = go('--cap', cap, '--cache', way_cache, '--state', way_state)
    check(a['ok'] and a['height'] == height and len(WayYDL.calls) == 1, f'{what}: nothing better to find', a)

# what the long way says is what shows: a client's words are not the last on a video
WayYDL.quick = Exception('This video is unavailable. Error code: 152 - 18')
WayYDL.long = Exception('Sign in to confirm your age.')
a, err = go()
check(not a['ok'] and a['reason'] == 'age', 'both fail: the long way has the reason', a)

resolve._visitor_data = lambda: (_ for _ in ()).throw(OSError('no way there'))
WayYDL.long = LONG
a, err = go()
check(a['ok'] and a['title'] == 'L' and len(WayYDL.calls) == 1 and 'not found the quick way: no way there' in err, 'no visitor data: only the long way', err)
resolve._visitor_data = real_visitor


class Sw(http.server.BaseHTTPRequestHandler):
    body = b''

    def log_message(self, *a):
        pass

    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(Sw.body)


swsrv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Sw)
threading.Thread(target=swsrv.serve_forever, daemon=True).start()
resolve.VISITOR_URL = f'http://127.0.0.1:{swsrv.server_address[1]}/sw.js_data'
Sw.body = (")]}'\n" + json.dumps([[None, None, [[[None] * 13 + ['CgtVISITOR%3D%3D']]]]])).encode()
check(resolve._visitor_data() == 'CgtVISITOR%3D%3D', 'visitor data, in the shape YouTube sends it')
WayYDL.quick = {'title': 'Q', 'formats': [S(720), AAC]}
a, err = go()
check(a['title'] == 'Q' and WayYDL.calls[0]['extractor_args']['youtube']['visitor_data'] == ['CgtVISITOR%3D%3D'], 'and through to yt-dlp', WayYDL.calls[0])
for body, what in ((b'<html>a page</html>', 'a page'), (b"[[1,2]]", 'another shape'), (json.dumps([[None, None, [[[None] * 13 + [None]]]]]).encode(), 'an empty one')):
    Sw.body = body
    a, err = go()
    check(a['ok'] and a['title'] == 'L' and len(WayYDL.calls) == 1, f'{what}: the long way, not an error', a)
swsrv.shutdown()
resolve.VISITOR_URL = 'http://127.0.0.1:9/sw.js_data'

# ---- the long way keeps what it solved
solved_dir = os.path.join(way_cache, 'ytdlp', 'challenge-solver')


class Ejs:
    _ENABLE_PREPROCESSED_PLAYER_CACHE = False


EJS_MODULE = 'yt_dlp.extractor.youtube.jsc._builtin.ejs'
sys.modules[EJS_MODULE] = types.SimpleNamespace(EJSBaseJCP=Ejs)
a, err = go()
check(a['ok'] and Ejs._ENABLE_PREPROCESSED_PLAYER_CACHE, "yt-dlp's keeping of solved players is on", err)
del sys.modules[EJS_MODULE]
a, err = go()
check(a['ok'] and 'no keeping of solved players' in err, 'a yt-dlp where that moved still plays, only slower, and the log says so', err)


def fill_players(*ages):
    shutil.rmtree(solved_dir, ignore_errors=True)
    os.makedirs(solved_dir)
    for i, age in enumerate(ages):
        p = os.path.join(solved_dir, f'player,3Aold{i}.json')
        with open(p, 'w') as f:
            f.write('{}')
        os.utime(p, (time.time() - age, time.time() - age))


def writes_a_player(opts):
    with open(os.path.join(solved_dir, 'player,3Anew.json'), 'w') as f:
        f.write('{}')
    return LONG


fill_players(4000, 3000, 2000, 1000)
with open(os.path.join(solved_dir, 'core.json'), 'w') as f:
    f.write('{}')
WayYDL.quick = BOT
WayYDL.long = writes_a_player
a, err = go()
left = sorted(os.listdir(solved_dir))
check(left == ['core.json', 'player,3Anew.json', 'player,3Aold2.json', 'player,3Aold3.json'], 'the newest three stay, and nothing else of yt-dlp is touched', left)
check('solving a new player' in err, 'the log says when one was solved: that is the slow start', err)
WayYDL.long = LONG
a, err = go()
check('solving a new player' not in err and 'the long way in' in err, 'and when none was', err)


def fails_its_challenge(result):
    def answer_(opts):
        opts['logger'].warning('[youtube] x: n challenge solving failed: Some formats may be missing.')
        return result
    return answer_


fill_players(2000, 1000)
WayYDL.long = lambda opts: fails_its_challenge({'title': 'L', 'formats': []})(opts) if os.listdir(solved_dir) else LONG
a, err = go()
check(a['ok'] and a['title'] == 'L' and a['height'] == 720 and len(WayYDL.calls) == 2, 'a solved player that does not work: solved again, and the video plays', a)
check(not os.listdir(solved_dir) and 'a solved player did not work' in err, 'without it on the disk any more, and the log says so', err)


def raises_after_failing(opts):
    if not os.listdir(solved_dir):
        return LONG
    opts['logger'].warning('[youtube] x: Signature solving failed: Some formats may be missing.')
    return Exception('ERROR: [youtube] x: Requested format is not available')


fill_players(1000)
WayYDL.long = raises_after_failing
a, err = go()
check(a['ok'] and not os.listdir(solved_dir), 'the same when that ends in an error', a)

fill_players()
WayYDL.long = fails_its_challenge({'title': 'L', 'formats': []})
a, err = go()
check(not a['ok'] and a['reason'] == 'nocodec' and len(WayYDL.calls) == 1, 'none on the disk: no second try, and the reason stands', a)
WayYDL.long = LONG
fill_players(1000)
a, err = go()
check(a['ok'] and os.listdir(solved_dir), 'and a video that goes well keeps them', a)
shutil.rmtree(way)
sys.modules['yt_dlp'] = types.SimpleNamespace(YoutubeDL=FakeYDL)

check(resolve.parse_iso_duration('PT1H2M3S') == 3723 and resolve.parse_iso_duration('PT45S') == 45 and resolve.parse_iso_duration('P1DT1S') == 86401, 'durations')
check(resolve.parse_iso_duration('P0D') == 0 and resolve.parse_iso_duration('') == 0 and resolve.parse_iso_duration(None) == 0, 'a live stream, and nonsense, have none')
gsrv.shutdown()
shutil.rmtree(home)

print(f'{"FAILED" if fails else "all ok"} ({count})')
sys.exit(1 if fails else 0)
