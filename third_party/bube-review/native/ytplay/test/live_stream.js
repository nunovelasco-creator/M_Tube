'use strict';
/**
 * A live stream as YouTube serves one, over https on this machine, for the player to resolve to. As seen on real streams with the pinned yt-dlp:
 * the picture's playlist is H.264 in MPEG-TS with no sound in it. The sound's is raw AAC in files named .ts, each with its time in an ID3 tag, and
 * the same segment number holds the same time in both. Each playlist holds the last few segments, and a new one comes as time passes.
 */
const cp = require('child_process');
const fs = require('fs');
const https = require('https');
const path = require('path');

const SEGMENT_S = 2;
const WINDOW = 6;       /* more than ffmpeg starts back from the end: three */
const TIMESCALE = 90000;
const WIDTH = 320;
const HEIGHT = 180;

/* The tag YouTube puts at the head of a sound segment: HLS's way to give raw AAC a time. */
function id3Stamp(seconds) {
    const owner = Buffer.from('com.apple.streaming.transportStreamTimestamp\0', 'latin1');
    const when = Buffer.alloc(8);
    when.writeBigUInt64BE(BigInt(Math.round(seconds * TIMESCALE)));
    const frame = Buffer.alloc(10);
    frame.write('PRIV', 0, 'latin1');
    frame.writeUInt32BE(owner.length + when.length, 4);
    const size = frame.length + owner.length + when.length;
    const head = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, size & 0x7f]);     /* less than 128 bytes: no other byte of its size is used */
    return Buffer.concat([head, frame, owner, when]);
}

/* Starts serving. { env, requests(what), stop() }: env is what fake_resolver.py needs to answer with it, sound and all. */
async function liveStream(dir, ffmpeg, seconds) {
    fs.mkdirSync(dir, { recursive: true });
    const run = (args) => cp.execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'inherit' });
    const enc = /\blibx264\b/.test(cp.execSync(`"${ffmpeg}" -hide_banner -encoders`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString()) ? 'libx264' : 'mpeg4';
    run(['-f', 'lavfi', '-i', `testsrc2=size=${WIDTH}x${HEIGHT}:rate=30:duration=${seconds}`, '-c:v', enc, '-pix_fmt', 'yuv420p', '-g', String(30 * SEGMENT_S), '-keyint_min', String(30 * SEGMENT_S),
        '-an', '-f', 'segment', '-segment_time', String(SEGMENT_S), '-segment_format', 'mpegts', path.join(dir, 'v%03d.ts')]);
    run(['-f', 'lavfi', '-i', `sine=frequency=1000:sample_rate=44100:duration=${seconds}`, '-c:a', 'aac', '-f', 'segment', '-segment_time', String(SEGMENT_S), '-segment_format', 'adts', path.join(dir, 'a%03d.ts')]);

    const key = path.join(dir, 'key.pem');
    const crt = path.join(dir, 'crt.pem');
    cp.execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });

    const count = fs.readdirSync(dir).filter((n) => /^a\d+\.ts$/.test(n)).length;
    const began = Date.now();
    const asked = {};
    const newest = () => Math.min(count - 1, WINDOW - 1 + Math.floor((Date.now() - began) / 1000 / SEGMENT_S));
    const playlist = (kind) => {
        const last = newest();
        const first = Math.max(0, last - WINDOW + 1);
        const lines = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${SEGMENT_S}`, `#EXT-X-MEDIA-SEQUENCE:${first}`];
        for (let n = first; n <= last; n++) lines.push(`#EXTINF:${SEGMENT_S}.0,`, `/${kind}/sq/${n}/file/seg.ts`);
        return `${lines.join('\n')}\n`;
    };
    const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (req, res) => {
        const m = /^\/([av])\/(?:index\.m3u8|sq\/(\d+)\/file\/seg\.ts)$/.exec(req.url);
        if (!m) {
            res.writeHead(404);
            res.end();
            return;
        }
        asked[m[1]] = (asked[m[1]] || 0) + 1;
        if (m[2] === undefined) {
            res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
            res.end(playlist(m[1]));
            return;
        }
        const n = Number(m[2]);
        const file = path.join(dir, `${m[1]}${String(n).padStart(3, '0')}.ts`);
        if (n > newest() || !fs.existsSync(file)) {
            res.writeHead(404);
            res.end();
            return;
        }
        const data = fs.readFileSync(file);
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(m[1] === 'a' ? Buffer.concat([id3Stamp(n * SEGMENT_S), data]) : data);
    });
    await new Promise((res) => server.listen(0, '127.0.0.1', res));
    server.unref();     /* a test that fails must still end */
    const base =`https://127.0.0.1:${server.address().port}`;
    return {
        env: { FAKE_LIVE: '1', FAKE_STREAM: `${base}/v/index.m3u8`, FAKE_AUDIO: `${base}/a/index.m3u8`, FAKE_W: String(WIDTH), FAKE_H: String(HEIGHT) },
        requests: (kind) => asked[kind] || 0,
        stop: () => new Promise((res) => {
            server.close(res);
            if (server.closeAllConnections) server.closeAllConnections();
        }),
    };
}

module.exports = { liveStream };
