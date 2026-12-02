# TubeHaus server integration (experimental)

Upstream: https://github.com/biolend83/tubehaus. Its documented Invidious-compatible search endpoint is `/api/v1/search` and its video metadata endpoint is `/api/v1/videos/<id>?local=true`. The upstream server is self-hosted; no universal public instance is configured. This independent MGU adapter does not change upstream TubeHaus or claim affiliation.

The current MGU player needs a small H.264 Baseline MPEG-TS clip and corresponding PCM WAV audio. It cannot consume arbitrary upstream MP4/DASH/SABR streams yet. The companion implements its own `/mgu/video/<id>` and `/mgu/media/<id>/...` endpoints for explicitly authorized local files, not unrestricted YouTube downloading. It returns 404 for content not prepared by the operator.

## Deploy beside your own TubeHaus server

Requirements: Python 3, FFmpeg with libx264, and an HTTPS reverse proxy. The companion listens only on 127.0.0.1:8090. Do not expose it directly on the internet. Use the same access controls as the TubeHaus instance; do not make a private media library public.

Prepare a local media file you are entitled to use, associated with its eleven-character catalog ID (the ID must match the search result):
```sh
python3 server/prepare_media.py /path/to/authorized.mp4 abcdefghijk --root ./mgu-library --seconds 10 --authorized
python3 server/mgu_bridge.py --root ./mgu-library
```

With a reverse proxy on the same host, route `/mgu/` to http://127.0.0.1:8090 (preserve the prefix), all existing TubeHaus paths to your existing TubeHaus stack. For example, inside an already secured nginx HTTPS server:
```nginx
location /mgu/ {
    proxy_pass http://127.0.0.1:8090;
}
```
Keep the existing authentication/access controls; the experimental MGU client does not yet support interactive login/cookie authentication. Use only a restricted network or an instance that can legitimately allow the MGU access without sharing private data.

In TubeHaus MGU, open Settings and enter the HTTPS address of your own server. Search uses the upstream `/api/v1/search`; selecting Play or Audio resolves a prepared clip through the same-origin companion. No arbitrary URL redirects or credentials in the app config. The selected ID and exact same-origin media paths are validated.

Limits: clips of at most 10 seconds, 320x176 at 10 fps, paired PCM WAV. Full video playback and arbitrary TubeHaus stream transcoding are not implemented. Real video remains disabled unless the platform supplies independently validated stationary-vehicle authorization. No video in motion or safety-gate change. Native audio depends on firmware power state and route availability. iDrive grab is optional, uses the installed App Kit interface, releases on focus loss; no inputgate modification.

First test: use a licensed local clip whose ID matches a known search result. This validates the network and decoding path; hardware playback is not certified.
