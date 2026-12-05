#!/usr/bin/env python3
"""Stands in for resolve.py in test_player.js: FAKE_STREAM is what `url` resolves to. Takes resolve.py's options."""
import base64
import json
import os
import sys
import time


def main():
    args = sys.argv[1:]
    cap = None
    while args and args[0].startswith('--') and args[0] != '--':
        if args[0] == '--cap':
            cap = args[1]
        args = args[2:]
    cmd = args[0]
    arg = args[2] if len(args) > 2 else ''
    if cmd == 'url':
        if arg == 'badvideo000':
            print(json.dumps({'ok': False, 'error': 'video unavailable', 'reason': 'unavailable'}))
            return
        if arg == 'slowvideo00':
            time.sleep(2)
        if arg == 'silentvideo':
            return
        # letters as resolve.py sends them, and as long as YouTube lets a title be
        title = 'Я' * 100 if arg == 'cyrillic000' else 'Test "video"'
        stream = 'https://127.0.0.1:1/none.mp4' if arg == 'cyrillic000' else os.environ['FAKE_STREAM']
        print(json.dumps({'ok': True, 'id': arg, 'title': title, 'url': stream,
                          'width': int(os.environ.get('FAKE_W', 1280)), 'height': int(os.environ.get('FAKE_H', 720)), 'fps': 30, 'duration': float(os.environ.get('FAKE_DUR', 0)),
                          'cap': cap, 'available_at': time.time() + 2 if arg == 'waitvideo00' else 0,
                          'audio_url': os.environ.get('FAKE_AUDIO', ''), 'live': os.environ.get('FAKE_LIVE') == '1'}, ensure_ascii=False))
    elif cmd == 'search':
        if arg == 'slow':
            time.sleep(1)
        print(json.dumps({'ok': True, 'query': arg, 'results': [{'id': 'aaaaaaaaaaa', 'title': 'One', 'channel': 'C', 'duration': 60}]}))
    elif cmd == 'account':
        print(json.dumps({'ok': True, 'signedIn': False, 'configured': True, 'arg': arg}))
    elif cmd == 'feed':
        print(json.dumps({'ok': True, 'kind': arg, 'rows': []}))
    elif cmd in ('signin-start', 'signin-poll', 'signout'):
        print(json.dumps({'ok': True, 'said': cmd, 'arg': arg}))
    elif cmd == 'thumb':
        print(json.dumps({'ok': True, 'id': arg, 'w': 160, 'h': 90, 'rgba': base64.b64encode(b'\x80' * (160 * 90 * 4)).decode()}))
    elif cmd == 'subs':
        # longsubs000: as much as resolve.py ever answers
        cues = [[i * 1000, i * 1000 + 900, 'Я' * 100] for i in range(2000 if arg == 'longsubs000' else 1)]
        print(json.dumps({'ok': True, 'id': arg, 'lang': 'ru', 'cues': cues}, ensure_ascii=False))


sys.stdout.reconfigure(encoding='utf-8')
main()
