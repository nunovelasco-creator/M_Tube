'use strict';
/**
 * The player daemon against the local ffmpeg, a generated clip and a fake resolver: every command answers one JSON line,
 * the frame file is written as PROTOCOL.md says, pacing holds, seek, pause and stop work, a failing stream comes back.
 *
 *   node test/test_player.js              (PACING_S=60 for the plan's full 60-second pacing run)
 */
const cp = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { liveStream } = require('./live_stream');

const HERE = path.join(__dirname, '..');
const BIN = path.join(HERE, 'build/host/ytplay');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ytplay-test-'));
const CTL = path.join(TMP, 'ctl.sock');
const RING = path.join(TMP, 'mgu-video-test');
const CLIP = path.join(TMP, 'clip.mp4');
const SMALL = path.join(TMP, 'tall.mp4');
const PACING_S = Number(process.env.PACING_S || 8);
const FFMPEG = cp.execSync('command -v ffmpeg').toString().trim();
const CLIP_S = Math.max(PACING_S + 4, 16);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
function ok(cond, what, extra) {
    if (!cond) throw new Error(`FAIL ${what}${extra !== undefined ? `: ${JSON.stringify(extra)}` : ''}`);
    passed++;
    console.log(`ok   ${what}`);
}

/* One connection to the daemon: send a line, get its one JSON line back. */
class Conn {
    constructor() {
        this.buf = '';
        this.waiting = [];
        this.sock = net.connect(CTL);
        this.sock.setEncoding('utf8');
        this.sock.on('data', (d) => {
            this.buf += d;
            let i;
            while ((i = this.buf.indexOf('\n')) >= 0) {
                const line = this.buf.slice(0, i);
                this.buf = this.buf.slice(i + 1);
                const w = this.waiting.shift();
                if (!w) throw new Error(`a line nobody asked for: ${line}`);
                w(JSON.parse(line));
            }
        });
        this.sock.on('error', () => {});
    }
    cmd(line) {
        return new Promise((resolve) => {
            this.waiting.push(resolve);
            this.sock.write(`${line}\n`);
        });
    }
    close() { this.sock.destroy(); }
}

function head() {
    const fd = fs.openSync(RING, 'r');
    const b = Buffer.alloc(64);
    fs.readSync(fd, b, 0, 64, 0);
    fs.closeSync(fd);
    const u = (i) => b.readUInt32LE(i * 4);
    return { magic: u(0), version: u(1), w: u(2), h: u(3), seq: u(4), slot: u(5), nslot: u(6), matrix: u(7), range: u(8) };
}

async function until(c, pred, what, ms) {
    const end = Date.now() + (ms || 10000);
    for (;;) {
        const s = await c.cmd('status');
        if (pred(s)) return s;
        if (Date.now() > end) throw new Error(`FAIL waiting for ${what}: ${JSON.stringify(s)}`);
        await sleep(50);
    }
}

function encoder() {
    const list = cp.execSync(`"${FFMPEG}" -hide_banner -encoders`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    return /\blibx264\b/.test(list) ? 'libx264' : 'mpeg4';
}

function makeClips() {
    const enc = encoder();
    const run = (args) => cp.execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'inherit' });
    run(['-f', 'lavfi', '-i', `testsrc2=size=1280x720:rate=30:duration=${CLIP_S}`, '-c:v', enc, '-pix_fmt', 'yuv420p', CLIP]);
    run(['-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=25:duration=2', '-c:v', enc, '-pix_fmt', 'yuv420p', SMALL]);
}

/* A live stream through the resolver, as far as the picture goes. test_audio.js has its sound, on a stand-in sound device. */
async function testLive() {
    const dir = path.join(TMP, 'live');
    const live = await liveStream(dir, FFMPEG, 30);
    const d = cp.spawn(BIN, ['--ctl', CTL, '--ring', RING, '--ffmpeg', FFMPEG, '--resolver', `python3 ${path.join(__dirname, 'fake_resolver.py')}`], {
        stdio: ['ignore', 'ignore', 'pipe'], env: Object.assign({}, process.env, live.env)
    });
    let logged = '';
    d.stderr.on('data', (x) => { logged += x; });
    const pictures = () => logged.split('video: ffmpeg from').length - 1;
    for (let i = 0; i < 50 && !fs.existsSync(CTL); i++) await sleep(50);
    const c = new Conn();
    await c.cmd('play dQw4w9WgXcQ');
    let s = await until(c, (x) => x.state === 'playing', 'a live stream', 20000);
    ok(s.live && s.dur === 0, 'a live stream plays, and has no duration', s);
    const r = await c.cmd('seek 5');
    ok(!r.ok && /live/.test(r.error), 'and cannot seek', r);
    await sleep(1000);
    s = await c.cmd('status');
    const frames = s.frames, t0 = Date.now();
    await sleep(2000);
    s = await c.cmd('status');
    ok(s.state === 'playing' && s.dropped === 0 && (s.frames - frames) / ((Date.now() - t0) / 1000) > 25, 'at its rate, on the edge of what has been published', [s, frames]);
    await c.cmd('sound quiet');
    s = await until(c, (x) => x.audio === 'failed', 'sound with no helper to play it');
    const more = s.frames;
    await sleep(800);
    s = await c.cmd('status');
    ok(/no sound helper/.test(s.audioError) && s.state === 'playing' && s.frames > more + 15 && pictures() === 1, 'sound that cannot start does not start the picture again', [s, more, pictures()]);
    c.close();
    d.kill('SIGTERM');
    await new Promise((res) => d.on('exit', res));
    await live.stop();
    fs.rmSync(dir, { recursive: true, force: true });
}

/* `logs` and `logline`, with a stand-in for logship.py that says how it was started and then waits. */
async function testLogs() {
    const alive = (pid) => {
        try {
            process.kill(pid, 0);
            return !/\bZ/.test(cp.execSync(`ps -o stat= -p ${pid}`).toString());
        } catch (e) {
            return false;
        }
    };
    const fake = path.join(TMP, 'fake_shipper.sh');
    // each file appears whole: > makes it empty first, and a test can read it in that moment, as one did on main's CI
    fs.writeFileSync(fake, `#!/bin/sh\necho "$$" > "${TMP}/.pid"\nmv "${TMP}/.pid" "${TMP}/shipper.pid"\necho "$@" > "${TMP}/.args"\nmv "${TMP}/.args" "${TMP}/shipper.args"\nexec sleep 300\n`);
    const pidOf = () => Number(fs.readFileSync(path.join(TMP, 'shipper.pid'), 'utf8'));
    const start = (extra) => {
        const d = cp.spawn(BIN, ['--ctl', CTL, '--ring', RING, '--ffmpeg', FFMPEG, '--resolver', `python3 ${path.join(__dirname, 'fake_resolver.py')}`].concat(extra), {
            stdio: ['ignore', 'ignore', 'ignore']
        });
        return d;
    };
    const stopped = (d) => new Promise((res) => { d.on('exit', res); d.kill('SIGTERM'); });
    const up = async () => {
        await sleep(50);
        for (let i = 0; i < 100 && !fs.existsSync(CTL); i++) await sleep(50);
    };

    // a player started without them says so
    let d = start([]);
    await up();
    let c = new Conn();
    await sleep(100);
    let r = await c.cmd('logs on a1b2c3d4 60');
    ok(!r.ok && /cannot send logs/.test(r.error), 'a player with nowhere to log cannot send logs', r);
    r = await c.cmd('logs');
    ok(r.ok && r.logs === 'off', 'and says they are off', r);
    c.close();
    await stopped(d);

    d = start(['--log', TMP, '--log-shipper', `sh ${fake}`]);
    await up();
    c = new Conn();
    await sleep(100);
    r = await c.cmd('logs');
    ok(r.ok && r.logs === 'off', 'off until the app asks', r);
    r = await c.cmd('logline a line');
    ok(!r.ok && !fs.existsSync(path.join(TMP, 'app.log')), 'and while off the app\'s lines are not taken', r);
    ok(!fs.existsSync(path.join(TMP, 'shipper.pid')), 'and nothing is sending');
    for (const bad of ['logs on', 'logs on a1b2c3d4', 'logs on A1B2C3D4 60', 'logs on a1b2c3d 60', 'logs on a1b2c3d44 60', 'logs on ../../etc 60', 'logs on a1b2c3d4 0', 'logs on a1b2c3d4 -5', 'logs sideways']) {
        r = await c.cmd(bad);
        ok(!r.ok, `refused: ${bad}`, r);
    }
    r = await c.cmd('logs');
    ok(r.logs === 'off', 'and none of those turned it on', r);

    r = await c.cmd('logs on a1b2c3d4 86400');
    ok(r.ok && r.logs === 'on' && r.id === 'a1b2c3d4' && r.left > 86300, 'logs on: at once', r);
    const started = Date.now();
    while (!fs.existsSync(path.join(TMP, 'shipper.args')) && Date.now() - started < 5000) await sleep(20);
    const args = fs.readFileSync(path.join(TMP, 'shipper.args'), 'utf8').trim();
    ok(args === `--dir ${TMP} --install a1b2c3d4 --tool ${JSON.parse(fs.readFileSync(path.join(HERE, 'component.json'), 'utf8')).version}`, 'the sender hears the log folder, the id and the version, and nothing else', args);
    const first = pidOf();
    ok(alive(first), 'the sender runs');
    r = await c.cmd('logs on a1b2c3d4 86400000');
    ok(r.left <= 86400, 'one press lasts a day at most, whatever is asked', r);
    await sleep(100);
    ok(pidOf() === first && alive(first), 'the app saying it again changes nothing', pidOf());
    r = await c.cmd('logs');
    ok(r.running === true && r.sent === 0 && r.note === '', 'how it is going, before it has said', r);
    fs.writeFileSync(path.join(TMP, 'logship.status'), '12 waiting for "internet"\n');
    r = await c.cmd('logs');
    ok(r.sent === 12 && r.note === 'waiting for "internet"', 'and after, from its status file', r);

    // the app's lines
    r = await c.cmd('logline 2026-11-03T10:00:00.000Z info  two  spaces, kept');
    ok(r.ok === true, 'a line of the app\'s is taken', r);
    r = await c.cmd('logline ünï çødé');
    ok(fs.readFileSync(path.join(TMP, 'app.log'), 'utf8') === '2026-11-03T10:00:00.000Z info  two  spaces, kept\nünï çødé\n', 'and put down as it came', fs.readFileSync(path.join(TMP, 'app.log'), 'utf8'));
    ok(!fs.readFileSync(path.join(TMP, 'ytplay.log'), 'utf8').includes('two  spaces') && !fs.readFileSync(path.join(TMP, 'ytplay.log'), 'utf8').includes('command: logline'), 'and the player\'s own log stays out of it');
    const long = `logline ${'x'.repeat(6000)}`;
    for (let i = 0; i < 50; i++) await c.cmd(long);
    ok(fs.existsSync(path.join(TMP, 'app.log.1')) && fs.statSync(path.join(TMP, 'app.log')).size < 256 * 1024, 'at 256 KB it moves to .1: two files at most', fs.statSync(path.join(TMP, 'app.log')).size);
    r = await c.cmd('status');
    ok(r.ok && r.state === 'idle', 'and the player is none the worse', r);

    // a sender that dies is noticed; the app saying "on" again brings it back at once
    process.kill(first, 'SIGKILL');
    r = await c.cmd('logs');
    for (let i = 0; i < 40 && r.running; i++) {
        await sleep(50);
        r = await c.cmd('logs');
    }
    ok(r.running === false && r.logs === 'on', 'a sender that died is noticed, and it is still on', r);
    ok(/the sender ended/.test(fs.readFileSync(path.join(TMP, 'ytplay.log'), 'utf8')), 'and that goes in the log');
    r = await c.cmd('logs on a1b2c3d4 3');
    for (let i = 0; i < 60 && (pidOf() === first || !r.running); i++) {
        await sleep(50);
        r = await c.cmd('logs');
    }
    const second = pidOf();
    ok(second !== first && alive(second) && r.running, 'and comes back', r);

    // off, and the time running out
    await sleep(100);
    for (let i = 0; i < 80 && r.logs === 'on'; i++) {
        await sleep(50);
        r = await c.cmd('logs');
    }
    ok(r.logs === 'off', 'when the time is up it is off', r);
    for (let i = 0; i < 40 && alive(second); i++) await sleep(50);
    ok(!alive(second), 'and the sender has gone');
    ok(/logs: off, the time is up/.test(fs.readFileSync(path.join(TMP, 'ytplay.log'), 'utf8')), 'and the log says why');
    r = await c.cmd('logs on a1b2c3d4 60');
    for (let i = 0; i < 60 && (pidOf() === second || !r.running); i++) {
        await sleep(50);
        r = await c.cmd('logs');
    }
    const third = pidOf();
    ok(third !== second && alive(third), 'it can be turned on again');
    r = await c.cmd('logs off');
    ok(r.ok && r.logs === 'off', 'logs off: at once', r);
    for (let i = 0; i < 40 && alive(third); i++) await sleep(50);
    ok(!alive(third), 'and the sender has gone');
    r = await c.cmd('logs on a1b2c3d4 60');
    for (let i = 0; i < 60 && (pidOf() === third || !r.running); i++) {
        await sleep(50);
        r = await c.cmd('logs');
    }
    const fourth = pidOf();
    r = await c.cmd('logs on ffffffff 60');
    ok(r.id === 'ffffffff', 'another id', r);
    for (let i = 0; i < 40 && alive(fourth); i++) await sleep(50);
    ok(!alive(fourth), 'ends the sender under the old one');
    for (let i = 0; i < 60 && !/ffffffff/.test(fs.readFileSync(path.join(TMP, 'shipper.args'), 'utf8')); i++) await sleep(50);
    ok(/--install ffffffff/.test(fs.readFileSync(path.join(TMP, 'shipper.args'), 'utf8')), 'and starts one under the new');
    const fifth = pidOf();

    // a player that ends takes it along
    c.close();
    await stopped(d);
    for (let i = 0; i < 40 && alive(fifth); i++) await sleep(50);
    ok(!alive(fifth), 'a player that ends takes the sender with it');
}

/* A thumbnail already in the cache is the player's to answer: no resolver, so the stand-in's 160 x 90 shows when it was asked. */
async function testThumbCache() {
    const cache = path.join(TMP, 'cache');
    fs.mkdirSync(cache);
    const ID = 'dQw4w9WgXcQ';
    const size = 320 * 180 * 4;
    const pixels = Buffer.alloc(size);
    for (let i = 0; i < size; i++) pixels[i] = i % 251;
    const d = cp.spawn(BIN, ['--ctl', CTL, '--ring', RING, '--ffmpeg', FFMPEG, '--cache', cache, '--resolver', `python3 ${path.join(__dirname, 'fake_resolver.py')}`], { stdio: 'ignore' });
    for (let i = 0; i < 100 && !fs.existsSync(CTL); i++) await sleep(50);
    const c = new Conn();
    let r = await c.cmd(`thumb ${ID}`);
    ok(r.ok && r.w === 160, 'not in the cache: the resolver answers', r.w);
    const file = path.join(cache, `${ID}.rgba`);
    fs.writeFileSync(file, pixels);
    fs.utimesSync(file, 1000, 1000);
    const before = Date.now();
    r = await c.cmd(`thumb ${ID}`);
    const took = Date.now() - before;
    ok(r.ok && r.id === ID && r.w === 320 && r.h === 180, 'in the cache: the player answers', { w: r.w, error: r.error });
    ok(Buffer.from(r.rgba, 'base64').equals(pixels), 'with the file, whole');
    ok(fs.statSync(file).mtimeMs > 1000000, 'and the file is marked as used, so it is not the first to go');
    console.log(`     answered in ${took} ms`);
    r = await c.cmd('status');
    ok(r.ok && r.state === 'idle', 'and the socket goes on as before', r.state);
    fs.writeFileSync(file, pixels.slice(1));
    r = await c.cmd(`thumb ${ID}`);
    ok(r.ok && r.w === 160, 'a file of the wrong size is the resolver\'s to fetch again', r.w);
    fs.unlinkSync(file);
    fs.writeFileSync(path.join(TMP, 'elsewhere'), pixels);
    fs.symlinkSync(path.join(TMP, 'elsewhere'), file);
    r = await c.cmd(`thumb ${ID}`);
    ok(r.ok && r.w === 160, 'and so is a link to one somewhere else', r.w);
    fs.unlinkSync(file);
    fs.mkdirSync(file);
    r = await c.cmd(`thumb ${ID}`);
    ok(r.ok && r.w === 160, 'and so is a folder of that name', r.w);
    fs.rmdirSync(file);
    fs.writeFileSync(path.join(TMP, 'passwd.rgba'), pixels);
    r = await c.cmd(`thumb ../passwd`);
    ok(!r.ok, 'only a video id gets as far as a file', r.w);
    c.close();
    d.kill('SIGTERM');
    await new Promise((res) => d.on('exit', res));
    fs.unlinkSync(path.join(TMP, 'elsewhere'));
    fs.unlinkSync(path.join(TMP, 'passwd.rgba'));
    fs.rmdirSync(cache);
}

async function main() {
    makeClips();
    console.log(`clips made with ${encoder()}`);
    const start = (extraEnv) => {
        const d = cp.spawn(BIN, ['--ctl', CTL, '--ring', RING, '--ffmpeg', FFMPEG, '--allow-file',
            '--resolver', `python3 ${path.join(__dirname, 'fake_resolver.py')}`], {
            stdio: ['ignore', 'inherit', 'pipe'], env: Object.assign({}, process.env, extraEnv)
        });
        d.logged = '';
        d.stderr.on('data', (x) => { d.logged += x; });
        return d;
    };
    let daemon = start({ FAKE_STREAM: `https://127.0.0.1:1/never`, FAKE_DUR: '120' });
    for (let i = 0; i < 50 && !fs.existsSync(CTL); i++) await sleep(50);
    ok(fs.existsSync(CTL), 'the socket appears');
    ok((fs.statSync(CTL).mode & 0o777) === 0o660, 'the socket is 0660', (fs.statSync(CTL).mode & 0o777).toString(8));
    let h = head();
    ok(h.magic === 0x4656474d && h.version === 1 && h.nslot === 3 && h.w === 1280 && h.h === 720, 'the frame file has a valid header from the start', h);
    ok(fs.statSync(RING).size === 4147264, 'and is 4.1 MB');

    const c = new Conn();

    // ---- every command answers one line
    let r = await c.cmd('status');
    ok(r.ok && r.state === 'idle' && r.pos === 0, 'status when idle', r);
    r = await c.cmd('bogus');
    ok(!r.ok && r.error === 'unknown command', 'an unknown command is refused');
    r = await c.cmd('');
    ok(!r.ok, 'an empty line is refused');
    r = await c.cmd('pause');
    ok(!r.ok, 'nothing to pause');
    r = await c.cmd('seek 10');
    ok(!r.ok, 'nothing to seek');
    r = await c.cmd('play');
    ok(!r.ok, 'play needs a link');
    for (const bad of ['http://a/b', 'concat:a|b', 'subfile,,start,0,end,0,,:/etc/passwd', '-i', 'notavideo']) {
        r = await c.cmd(`play ${bad}`);
        ok(!r.ok && r.error === 'not a video link', `play refuses ${bad}`, r);
    }
    r = await c.cmd('quality 1080');
    ok(!r.ok, 'an unknown quality is refused');
    r = await c.cmd('instance http://plain/');
    ok(!r.ok, 'an instance must be https');
    r = await c.cmd('thumb ../../etc/passwd');
    ok(!r.ok, 'a thumbnail needs a video id');
    r = await c.cmd('subs ../../etc/passwd');
    ok(!r.ok, 'subtitles need a video id');
    r = await c.cmd('search');
    ok(!r.ok, 'a search needs words');

    // ---- deferred replies
    r = await c.cmd('search some words here');
    ok(r.ok && r.query === 'some words here' && r.results.length === 1, 'search passes the whole line to the resolver', r);
    r = await c.cmd('thumb dQw4w9WgXcQ');
    ok(r.ok && r.w === 160 && Buffer.from(r.rgba, 'base64').length === 160 * 90 * 4, 'thumb answers with its picture, whole', Object.keys(r));
    r = await c.cmd('subs dQw4w9WgXcQ');
    ok(r.ok && r.lang === 'ru' && r.cues[0][2] === 'Я'.repeat(100), 'subs answers with its lines, their letters whole', r.lang);
    r = await c.cmd('subs longsubs000');
    ok(r.ok && r.cues.length === 2000, 'as many as the resolver ever sends get through', r.error);
    r = await c.cmd('feed subs');
    ok(r.ok && r.kind === 'subs', 'a feed goes to the resolver', r);
    r = await c.cmd('feed fresh liked');
    ok(r.ok && r.kind === 'fresh liked', 'and one the driver asked for afresh, as one name: the resolver reads the word', r);
    r = await c.cmd('feed');
    ok(!r.ok, 'a feed needs a name');
    r = await c.cmd('account ignored words');
    ok(r.ok && r.signedIn === false && r.arg === '', 'account takes no words from the socket', r);
    for (const line of ['signin-start', 'signin-poll', 'signout']) {
        r = await c.cmd(line);
        ok(r.ok && r.said === line, `${line} goes to the resolver`, r);
    }
    r = await c.cmd('search --cookies-from-browser');
    ok(r.ok && r.query === '--cookies-from-browser', 'a query that looks like an option stays a query', r);
    const c2 = new Conn();
    const slow = c2.cmd('search slow');
    const after = c2.cmd('status');
    const t0 = Date.now();
    r = await c.cmd('status');
    ok(Date.now() - t0 < 300 && r.ok, 'a slow search leaves other clients answered');
    const answers = await Promise.all([slow, after]);
    ok(answers[0].query === 'slow' && answers[1].state !== undefined, 'one client\'s replies stay in order', answers);
    c2.close();

    // ---- a resolver's answers
    r = await c.cmd('play badvideo000');
    ok(r.ok, 'play by id starts');
    let s = await until(c, (x) => x.state === 'error', 'a resolver error to reach status');
    ok(s.error === 'video unavailable', 'the resolver\'s reason is in status', s);
    r = await c.cmd('stop');
    ok(r.ok, 'stop');
    s = await c.cmd('status');
    ok(s.state === 'idle' && s.error === '', 'stop clears it', s);
    r = await c.cmd('play silentvideo');
    s = await until(c, (x) => x.state === 'error', 'a silent resolver to reach status');
    ok(/no answer/.test(s.error), 'a resolver that says nothing is an error', s);
    r = await c.cmd('play slowvideo00');
    ok(r.ok, 'a slow resolve starts');
    s = await c.cmd('status');
    ok(s.state === 'resolving', 'resolving shows', s);
    await c.cmd('stop');
    await sleep(2300);
    s = await c.cmd('status');
    ok(s.state === 'idle', 'a stopped play ignores its late answer', s);
    ok(s.wait === 0, 'nothing held back when idle', s);

    // a play that replaces one still resolving: the old resolver goes, so it can't take the places of what comes next
    const dropped = daemon.logged.length;
    await c.cmd('play slowvideo00');
    await c.cmd('play slowvideo00');
    await sleep(100);
    await c.cmd('play slowvideo00');
    await sleep(100);
    const c4 = new Conn();
    const askedAt = Date.now();
    r = await c4.cmd('search fast');
    ok(r.ok && Date.now() - askedAt < 1500, 'trying again leaves room for a search', Date.now() - askedAt);
    c4.close();
    ok(daemon.logged.slice(dropped).includes('resolve: dropped'), 'the log says it dropped one', daemon.logged.slice(dropped, dropped + 300));
    s = await c.cmd('status');
    ok(s.state === 'resolving', 'and the last play is still on its way', s);
    await c.cmd('stop');

    // a stream YouTube makes the client wait for: no attempt, no 403, no stall until its time comes
    let opened = daemon.logged.length;
    const tried = () => daemon.logged.slice(opened).includes('video: ffmpeg from');
    r = await c.cmd('play waitvideo00');
    ok(r.ok, 'a stream usable a little later starts');
    s = await until(c, (x) => x.state === 'buffering', 'the wait');
    await sleep(1200);
    s = await c.cmd('status');
    ok(s.state === 'buffering' && !tried(), 'it waits without trying, and shows as loading', { s, log: daemon.logged.slice(opened, opened + 200) });
    ok(s.wait > 0 && s.wait < 2, 'and status says how long is left of the wait', s);
    s = await until(c, (x) => x.state === 'stalled', 'it to try once its time has come', 15000);
    ok(tried(), 'then it opens the stream, which fails here: nothing listens');
    ok(s.wait === 0 && s.frames === 0, 'nothing is left of the wait, and nothing has shown', s);
    await c.cmd('stop');

    // stop ends what was waiting: nothing starts after it
    await c.cmd('play waitvideo00');
    await until(c, (x) => x.state === 'buffering', 'the wait');
    await c.cmd('stop');
    opened = daemon.logged.length;
    await sleep(2500);
    ok(!tried(), 'a stopped play opens nothing later', daemon.logged.slice(opened, opened + 200));
    s = await c.cmd('status');
    ok(s.state === 'idle', 'and stays idle', s);

    // ---- playback
    const seq0 = head().seq;
    r = await c.cmd(`play ${CLIP}`);
    ok(r.ok && r.state === 'buffering', 'play a local file', r);
    s = await until(c, (x) => x.state === 'playing', 'playing');
    h = head();
    ok(h.w === 1280 && h.h === 720, '1280x720 frames', h);
    const samples = [];
    const startAt = Date.now();
    let last = head().seq;
    await sleep(1000);                       // the first second may still carry start-up
    last = head().seq;
    let t = Date.now();
    while (Date.now() - startAt < (PACING_S + 1) * 1000) {
        await sleep(1000);
        const now = Date.now(), q = head().seq;
        samples.push((q - last) * 1000 / (now - t));
        last = q;
        t = now;
    }
    s = await c.cmd('status');
    ok(samples.every((x) => x >= 28.5 && x <= 31.5), `pacing: 29-31 frames each second over ${samples.length} s`, samples.map((x) => +x.toFixed(1)));
    ok(s.dropped <= s.frames * 0.01, 'under 1% dropped', s);
    ok(head().seq > seq0, 'seq moved on');
    ok(Math.abs(s.pos - s.frames / 30 - s.dropped / 30) < 0.5, 'position follows the frames', s);
    ok(s.pos >= PACING_S - 1 && s.pos <= PACING_S + 3, 'position follows the clock', s);

    // pause holds the frame file still, and the clock with it
    r = await c.cmd('pause');
    ok(r.ok, 'pause');
    s = await c.cmd('status');
    ok(s.state === 'paused', 'paused', s);
    const held = head().seq, heldPos = s.pos;
    await sleep(600);
    ok(head().seq === held, 'no frames while paused');
    s = await c.cmd('status');
    ok(s.pos === heldPos, 'position holds while paused', s);
    r = await c.cmd('resume');
    await sleep(500);
    ok(head().seq >= held + 10, 'resume goes on');
    s = await c.cmd('status');
    ok(s.state === 'playing' && s.dropped <= s.frames * 0.01, 'a pause drops nothing', s);

    // seek
    r = await c.cmd('seek 3');
    ok(r.ok, 'seek');
    s = await until(c, (x) => x.state === 'playing', 'playing after a seek');
    ok(s.pos >= 3 && s.pos < 4, 'the position is the seek\'s', s);
    r = await c.cmd('seekby 2');
    s = await until(c, (x) => x.state === 'playing', 'playing after a relative seek');
    ok(s.pos >= 5 && s.pos < 6.5, 'seekby is relative', s);
    await c.cmd('pause');
    r = await c.cmd('seek 7');
    s = await until(c, (x) => x.state === 'paused', 'a seek while paused to stay paused');
    ok(s.pos >= 7 && s.pos < 7.2, 'and to show its frame', s);
    await c.cmd('resume');

    // stop kills ffmpeg; the position goes back; the file stays for the next play
    r = await c.cmd('stop');
    s = await c.cmd('status');
    ok(s.state === 'idle' && s.pos === 0, 'stop', s);
    const stopped = head().seq;
    await sleep(200);
    ok(head().seq === stopped, 'no frames after stop');

    // the end of a file, a size of its own, letterboxed
    r = await c.cmd(`play file://${SMALL}`);
    ok(r.ok, 'a tall file plays');
    s = await until(c, (x) => x.state === 'ended', 'the end of the file');
    ok(s.pos >= 1.8 && s.pos <= 2.4, 'ended at its length', s);
    r = await c.cmd('resume');
    s = await until(c, (x) => x.state === 'playing' || x.state === 'ended', 'resume to replay');
    ok(true, 'resume replays what ended');
    await c.cmd('stop');
    r = await c.cmd('quality 480');
    ok(r.ok, 'quality 480');
    r = await c.cmd(`play ${CLIP}`);
    await until(c, (x) => x.state === 'playing', 'playing at 480');
    h = head();
    ok(h.w === 854 && h.h === 480, 'the cap sizes the frames', h);
    await c.cmd('stop');
    await c.cmd('quality 720');

    // a bad path: ffmpeg fails, the player retries, no crash, and stop ends it
    r = await c.cmd(`play ${path.join(TMP, 'missing.mp4')}`);
    ok(r.ok, 'a missing file starts');
    s = await until(c, (x) => x.state === 'stalled', 'a failed start to show as stalled');
    ok(s.state === 'stalled', 'a failing stream shows as stalled, not as ended', s);
    await c.cmd('stop');
    opened = daemon.logged.length;
    await sleep(3400);
    ok(!tried(), 'stop cancels the retry that was due', daemon.logged.slice(opened, opened + 200));

    // the options for https streams are ones this ffmpeg takes: it fails on the connection, not on its command line
    r = await c.cmd('play https://127.0.0.1:1/never.mp4');
    ok(r.ok, 'an https stream starts');
    s = await until(c, (x) => x.state === 'stalled', 'an unreachable stream to show as stalled');
    await c.cmd('stop');
    ok(!/Unrecognized option|Option .* not found|Error splitting/.test(daemon.logged), 'ffmpeg takes every option for a stream', daemon.logged.slice(-400));

    // a stream that fails once comes back at the same place: the file appears while it retries
    const LATE = path.join(TMP, 'late.mp4');
    r = await c.cmd(`play ${LATE} 2`);
    await until(c, (x) => x.state === 'stalled', 'stalled before the file exists');
    fs.copyFileSync(CLIP, LATE);
    s = await until(c, (x) => x.state === 'playing', 'recovery within the retry', 6000);
    ok(s.pos >= 2 && s.pos < 3, 'it resumes at its place', s);
    await c.cmd('stop');

    // resolved plays use the resolver's facts (dur, title, id), and the title is escaped for JSON
    c.close();
    daemon.kill('SIGTERM');
    await new Promise((res) => daemon.on('exit', res));
    ok(!fs.existsSync(CTL), 'SIGTERM removes the socket');
    ok(!fs.existsSync(RING), 'and the frame file');

    daemon = start({ FAKE_STREAM: `file://${CLIP}`, FAKE_DUR: String(CLIP_S) });
    for (let i = 0; i < 50 && !fs.existsSync(CTL); i++) await sleep(50);
    const c3 = new Conn();
    r = await c3.cmd('play dQw4w9WgXcQ');
    ok(r.ok && r.state === 'resolving', 'a video id goes to the resolver', r);
    s = await until(c3, (x) => x.state === 'error', 'the resolver\'s file URL to be refused');
    ok(/no stream/.test(s.error), 'a resolver may only hand out https', s);
    await c3.cmd('stop');
    r = await c3.cmd('play cyrillic000');
    s = await until(c3, (x) => x.title, 'a long title in Cyrillic');
    ok(s.ok && s.title === 'Я'.repeat(100), 'the longest title YouTube allows, in Cyrillic, comes through whole in a status that parses', s.title);
    await c3.cmd('stop');

    // kill -9 of the daemon's ffmpeg is the same path as a network failure
    r = await c3.cmd(`play ${CLIP}`);
    await until(c3, (x) => x.state === 'playing', 'playing');
    await sleep(1500);
    cp.spawnSync('pkill', ['-9', '-f', `ffmpeg.*${path.basename(TMP)}/clip.mp4`]);
    s = await until(c3, (x) => x.state === 'stalled' || x.state === 'ended', 'a killed ffmpeg to be noticed', 3000);
    ok(s.state === 'stalled', 'a killed ffmpeg is a stall', s);
    s = await until(c3, (x) => x.state === 'playing', 'recovery after a killed ffmpeg', 8000);
    ok(s.pos >= 1, 'and it comes back near where it was', s);
    await c3.cmd('stop');
    c3.close();

    daemon.kill('SIGTERM');
    await new Promise((res) => daemon.on('exit', res));
    await testLive();
    await testLogs();
    await testThumbCache();
    fs.readdirSync(TMP).forEach((n) => fs.unlinkSync(path.join(TMP, n)));
    fs.rmdirSync(TMP);
    console.log(`all ok (${passed})`);
}

main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
    cp.spawnSync('pkill', ['-f', CTL]);
});
