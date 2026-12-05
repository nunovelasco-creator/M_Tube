'use strict';
/**
 * Sound, off the car: ytaudio by hand and for the player, then the player daemon with real ffmpeg decoding AAC, all against
 * test/fake_asound.c in place of the unit's libasound. What this shows is that the player does what it should with a device
 * that behaves as Intel's documents say. It says nothing about whether a sound reaches a speaker. test_real_alsa.sh runs ytaudio against
 * a real libasound, in a container.
 */
const cp = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { liveStream } = require('./live_stream');

const HERE = path.join(__dirname, '..');
const BIN = path.join(HERE, 'build/host/ytplay');
const AUDIO = path.join(HERE, 'build/host/ytaudio');
const FAKE = path.join(HERE, 'build/host/libfakeasound.so');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ytaudio-test-'));
const RUN = path.join(TMP, 'run');
const SHM = path.join(TMP, 'shm');
const EMPTY = path.join(TMP, 'empty');
const LOGDIR = path.join(TMP, 'log');
const STATE = path.join(TMP, 'state');
const SAVED = path.join(STATE, 'audio-device');
const ALSA_LOG = path.join(TMP, 'alsa.log');
const PCM = path.join(TMP, 'out.pcm');
const CTL = path.join(TMP, 'ctl.sock');
const RING = path.join(TMP, 'ring');
const CLIP = path.join(TMP, 'clip.mp4');
const SILENT = path.join(TMP, 'silent.mp4');
const FFMPEG = cp.execSync('command -v ffmpeg').toString().trim();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
function ok(cond, what, extra) {
    if (!cond) throw new Error(`FAIL ${what}${extra !== undefined ? `: ${JSON.stringify(extra)}` : ''}`);
    passed++;
    console.log(`ok   ${what}`);
}

const baseEnv = (more) => Object.assign({}, process.env, { YTAUDIO_ALSA_LIB: FAKE, YTAUDIO_RUN: RUN, YTAUDIO_SHM: SHM, YTAUDIO_SAVED: SAVED,
    YTAUDIO_LOG: path.join(TMP, 'ytaudio.log'), FAKE_ALSA_LOG: ALSA_LOG, FAKE_ALSA_PCM: PCM, FAKE_ALSA_LOCKS: RUN }, more);
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const pcmSize = () => (fs.existsSync(PCM) ? fs.statSync(PCM).size : 0);
const lockOf = (name) => path.join(RUN, `smartx_${name}_p.lock`);
const clear = () => {
    [ALSA_LOG, PCM].forEach((f) => { if (fs.existsSync(f)) fs.unlinkSync(f); });
};
const ran = (args, more) => cp.spawnSync(AUDIO, args, { encoding: 'utf8', env: baseEnv(more) });

/* The largest sample in the last `seconds` of what the device was given. */
function peak(seconds) {
    const b = fs.readFileSync(PCM);
    const from = Math.max(0, b.length - Math.floor(seconds * 192000)) & ~3;
    let max = 0;
    for (let i = from; i + 1 < b.length; i += 2) max = Math.max(max, Math.abs(b.readInt16LE(i)));
    return max;
}

function byHand() {
    fs.mkdirSync(RUN);
    fs.mkdirSync(SHM);
    fs.mkdirSync(EMPTY);
    fs.mkdirSync(STATE);
    ['smartx_media_p', 'smartx_media_p.lock', 'smartx_navi_p', 'smartx_phone_dl_p', 'smartx_mic_c'].forEach((f) => fs.writeFileSync(path.join(RUN, f), ''));
    ['smartx_carplay_p_connection', 'avb_stereo_0_p_connection', 'vsomeip.lck', 'mgu-video-yt'].forEach((f) => fs.writeFileSync(path.join(SHM, f), ''));

    let r = ran(['list'], { FAKE_ALSA_HINTS: 'default,null,hw:0,0,pcmMedia_p,pcmIn_c' });
    let lines = r.stdout.trim().split('\n');
    ok(r.status === 0, 'list works');
    ok(lines[0] === 'try    smartx:carplay', 'CarPlay\'s own device comes first', lines);
    ok(lines.includes('try    smartx:media'), 'then what looks like the media path');
    ok(lines.includes('maybe  avb:stereo_0'), 'stereo in a name says nothing: every device on a car has it, or mono', lines);
    ok(lines.includes('try    pcmMedia_p'), 'ALSA\'s configuration is looked at too', lines);
    ok(lines.includes('maybe  smartx:navi') && lines.includes('maybe  default'), 'what is unknown waits to be asked for');
    ok(lines.includes('leave  smartx:phone_dl') && lines.includes('leave  null'), 'calls and non-outputs are left alone');
    ok(!r.stdout.includes('mic') && !r.stdout.includes('vsomeip') && !r.stdout.includes('mgu-video'), 'other files are not devices', lines);
    ok(lines[lines.length - 1] === 'saved: auto', 'nothing saved yet');

    r = ran(['list'], { YTAUDIO_ALSA_LIB: '/nowhere/libasound.so.2' });
    ok(r.status === 0 && r.stdout.includes('no libasound') && r.stdout.includes('try    smartx:media'), 'without libasound the plugin\'s files still show', r.stdout);

    clear();
    r = ran(['tone', '--device', 'smartx:media', '--seconds', '1']);
    let out = JSON.parse(r.stdout.trim());
    ok(r.status === 0 && out.ok && out.frames === 48000, 'a tone of 1 s is 48000 frames', r.stdout + r.stderr);
    ok(pcmSize() === 192000, 'of 16-bit stereo', pcmSize());
    ok(read(ALSA_LOG).trim().split('\n').join() === 'open smartx:media,drain smartx:media,close smartx:media', 'the device is opened and closed again', read(ALSA_LOG));
    const expected = 32767 * Math.pow(10, -30 / 20);
    ok(Math.abs(peak(0.5) - expected) < 40, 'at -30 dB by default', peak(0.5));
    const first = fs.readFileSync(PCM).readInt16LE(8);
    ok(Math.abs(first) < 20, 'fading in, so it does not click', first);
    ok(read(path.join(TMP, 'ytaudio.log')).includes('tone: smartx:media'), 'it is in the log');

    r = ran(['tone', '--device', 'smartx:phone_dl', '--seconds', '1']);
    ok(r.status === 2 && r.stderr.includes('calls or warnings'), 'a phone device is refused', r.stderr);
    clear();
    r = ran(['tone', '--device', 'smartx:phone_dl', '--seconds', '0.1', '--force']);
    ok(r.status === 0 && pcmSize() > 0, 'unless forced');
    r = ran(['tone']);
    ok(r.status === 2, 'a tone needs a device');
    r = ran(['tone', '--device', 'x', '--db', '6']);
    ok(r.status === 2, 'nothing louder than 0 dB');

    clear();
    r = ran(['tone', '--device', 'smartx:media', '--seconds', '1'], { FAKE_ALSA_BUSY: 'smartx:media' });
    out = JSON.parse(r.stdout.trim());
    ok(r.status === 3 && !out.ok && /busy/.test(out.error), 'a busy device says so', r.stdout);
    ok(read(ALSA_LOG).trim() === 'open smartx:media', 'and ALSA\'s converter is not tried on it', read(ALSA_LOG));

    clear();
    r = ran(['tone', '--device', 'pcmFussy', '--seconds', '0.1'], { FAKE_ALSA_FUSSY: 'pcmFussy' });
    ok(r.status === 0 && read(ALSA_LOG).includes("open plug:'pcmFussy'"), 'a device that takes only its own format goes through the converter', read(ALSA_LOG));

    clear();
    r = ran(['tone', '--device', 'smartx:media', '--seconds', '0.1'], { FAKE_ALSA_FUSSY: 'smartx:media' });
    out = JSON.parse(r.stdout.trim());
    ok(r.status === 3 && /its format/.test(out.error) && !read(ALSA_LOG).includes('plug'), 'but not one of Intel\'s, which has refused the converter on a car every time', [r.stdout, read(ALSA_LOG)]);

    r = ran(['tone', '--device', 'smartx:media'], { YTAUDIO_ALSA_LIB: '/nowhere/x' });
    out = JSON.parse(r.stdout.trim());
    ok(r.status === 3 && /no libasound/.test(out.error), 'no libasound says so', r.stdout);

    r = ran(['tone', '--device', 'smartx:media', '--seconds', '1'], { FAKE_ALSA_HANG: 'smartx:media' });
    ok(r.status === 5 && r.stderr.includes('did not answer'), 'a device that hangs does not hold the shell', r.stderr);

    // ---- the lock files, as Intel's plugin treats them
    fs.chmodSync(lockOf('media'), 0o644);
    fs.writeFileSync(lockOf('media'), 'x');
    r = ran(['tone', '--device', 'smartx:media', '--seconds', '0.1']);
    ok(r.status === 0 && fs.existsSync(lockOf('media')), 'a lock file that was there stays there', r.stdout);
    ok((fs.statSync(lockOf('media')).mode & 0o777) === 0o644, 'as it was');
    ok(read(path.join(TMP, 'ytaudio.log')).includes('smartx:media lock file: owner '), 'and the log says whose it is');

    r = ran(['tone', '--device', 'smartx:carplay', '--seconds', '0.1']);
    ok(r.status === 0 && !fs.existsSync(lockOf('carplay')), 'one made here is gone again, or it could lock the car\'s own programs out of their device', r.stdout);

    r = ran(['tone', '--device', 'smartx:carplay', '--seconds', '0.1', '--db', '-40'], { FAKE_ALSA_FUSSY: 'smartx:carplay' });
    ok(r.status === 3 && !fs.existsSync(lockOf('carplay')), 'even when the device then refuses', r.stdout);

    if (process.getuid() !== 0) {
        fs.writeFileSync(lockOf('media_kept'), '');
        fs.chmodSync(lockOf('media_kept'), 0o400);
        r = ran(['tone', '--device', 'smartx:media_kept', '--seconds', '0.1']);
        out = JSON.parse(r.stdout.trim());
        ok(r.status === 3 && /another program/.test(out.error), 'a lock file not ours to open: the plugin\'s -1 is not reported as a lack of permission on the device', r.stdout);
        ok(fs.existsSync(lockOf('media_kept')) && read(path.join(TMP, 'ytaudio.log')).includes('Operation not permitted'), 'the file is left alone, and the log has what the plugin said');
        fs.chmodSync(lockOf('media_kept'), 0o600);
        fs.unlinkSync(lockOf('media_kept'));
    }

    // ---- a device nothing reads
    const began = Date.now();
    r = ran(['tone', '--device', 'smartx:carplay', '--seconds', '1'], { FAKE_ALSA_DEAF: 'smartx:carplay' });
    out = JSON.parse(r.stdout.trim());
    ok(r.status === 3 && /nothing in the car reads it/.test(out.error), 'a device that opens and is never read says so', r.stdout);
    ok(Date.now() - began < 6000, 'in a few seconds', Date.now() - began);
    ok(!fs.existsSync(lockOf('carplay')), 'and lets go of it');

    r = ran(['tone', '--device', 'smartx:carplay', '--seconds', '6'], { FAKE_ALSA_DEAF_AT: '1' });
    out = JSON.parse(r.stdout.trim());
    ok(r.status === 4 && /stopped taking sound/.test(out.error) && out.frames > 0, 'one that stops being read says that', r.stdout);

    clear();
    r = ran(['scan', '--seconds', '0.1'], { FAKE_ALSA_CRASH: 'smartx:media' });
    ok(r.status === 0 && /smartx:media.*crashed/.test(r.stdout), 'a scan says which device crashed', r.stdout);
    ok(r.stdout.includes('"device":"smartx:navi","ok":true') && r.stdout.includes('"device":"smartx:carplay","ok":true'), 'and goes on with the others', r.stdout);
    ok(r.stdout.includes('leaving alone: smartx:phone_dl') && !read(ALSA_LOG).includes('phone'), 'it never touches a phone device', read(ALSA_LOG));
    ok(r.stdout.includes('ytaudio save'), 'and says what to do next');

    r = ran(['save', 'smartx:navi']);
    ok(r.status === 0 && read(SAVED).trim() === 'smartx:navi', 'save keeps the device');
    ok(ran(['list']).stdout.includes('saved: smartx:navi'), 'list shows it');
    ok(ran(['save', 'auto']).status === 0 && ran(['list']).stdout.includes('saved: auto'), 'auto goes back to guessing');
}

/* ytaudio as the player runs it. */
async function helper() {
    clear();
    const h = cp.spawn(AUDIO, ['play', '--device', 'auto', '--db', '-6'], { stdio: ['pipe', 'ignore', 'pipe', 'pipe', 'pipe'], env: baseEnv({}) });
    let said = '';
    let err = '';
    h.stdio[4].setEncoding('utf8');
    h.stdio[4].on('data', (d) => { said += d; });
    h.stderr.on('data', (d) => { err += d; });
    const until = async (what, ms) => {
        const end = Date.now() + (ms || 5000);
        while (!what()) {
            if (Date.now() > end) throw new Error(`FAIL waiting: said ${JSON.stringify(said)}, stderr ${err}`);
            await sleep(20);
        }
    };
    const FRAMES = 96000;
    const tone = Buffer.alloc(FRAMES * 4);
    for (let i = 0; i < FRAMES; i++) {
        tone.writeInt16LE(10000, i * 4);
        tone.writeInt16LE(-10000, i * 4 + 2);
    }
    await sleep(300);
    ok(said === '', 'no word before there are samples', said);
    ok(read(ALSA_LOG) === '', 'and the device is not open');
    h.stdin.write(tone.slice(0, 48000 * 4));
    await until(() => said.includes('ready\n'));
    ok(true, 'it says ready when it has samples');
    await sleep(200);
    ok(read(ALSA_LOG) === '', 'ready holds nothing: the device opens at go');

    h.stdio[3].write('go 4800\n');
    await until(() => said.includes('running smartx:carplay'));
    ok(true, 'go opens the likeliest device');
    await until(() => /pos \d+ [1-9]\d* 0\n/.test(said));
    ok(true, 'it reports how far it got, and what is in the device');
    ok(said.indexOf('trying smartx:carplay') < said.indexOf('running smartx:carplay'), 'after saying what it was trying', said);
    ok((fs.statSync(lockOf('carplay')).mode & 0o777) === 0o666, 'a lock file made here can be opened by anyone while it is there: a kill would leave it behind');
    const second = ran(['tone', '--device', 'smartx:carplay', '--seconds', '0.1']);
    ok(second.status === 3 && /busy: in use by .*pid \d+/.test(JSON.parse(second.stdout.trim()).error), 'a second program is told who has the device', second.stdout);
    ok(fs.existsSync(lockOf('carplay')), 'and that does not take the file from the one that has it');
    await sleep(300);
    const lastPos = () => { const all = said.match(/pos (\d+)/g); return Number(all[all.length - 1].slice(4)); };
    ok(lastPos() >= 4800, 'a skip counts as played', lastPos());
    ok(Math.abs(peak(0.1) - 10000 * Math.pow(10, -6 / 20)) < 80, 'the level is applied', peak(0.1));

    h.stdio[3].write('pause\n');
    await until(() => /drop smartx:carplay\nclose smartx:carplay\n$/.test(read(ALSA_LOG)));
    ok(true, 'pause closes the device, so nothing is held');
    /* the log's line comes from inside the close, and the file goes once that has returned */
    await until(() => !fs.existsSync(lockOf('carplay')));
    ok(true, 'and takes its lock file away');
    const paused = pcmSize();
    await sleep(300);
    ok(pcmSize() === paused, 'and nothing more is written');

    h.stdio[3].write('resume\ngain -20\n');
    await until(() => read(ALSA_LOG).split('open smartx:carplay').length === 3);
    ok(true, 'resume opens it again');
    h.stdin.write(tone.slice(48000 * 4));
    await until(() => pcmSize() > paused + 19200);
    await sleep(200);
    ok(Math.abs(peak(0.05) - 10000 * Math.pow(10, -20 / 20)) < 80, 'gain changes the level while it plays', peak(0.05));

    /* half a frame: the next read goes on from it */
    h.stdin.write(Buffer.from([1, 0]));
    await sleep(50);
    h.stdin.write(Buffer.from([2, 0]));
    h.stdin.end();
    await until(() => said.includes('eof\n'), 8000);
    ok(read(ALSA_LOG).trim().endsWith('drain smartx:carplay\nclose smartx:carplay'), 'at the end it plays out what it has, and closes', read(ALSA_LOG));
    const code = await new Promise((res) => (h.exitCode !== null ? res(h.exitCode) : h.on('exit', res)));
    ok(code === 0, 'and ends');
    ok(pcmSize() % 4 === 0, 'whole frames only', pcmSize());

    /* a device that says busy */
    clear();
    const b = cp.spawn(AUDIO, ['play', '--device', 'smartx:carplay'], { stdio: ['pipe', 'ignore', 'pipe', 'pipe', 'pipe'], env: baseEnv({ FAKE_ALSA_BUSY: 'smartx:carplay' }) });
    let bs = '';
    b.stdio[4].setEncoding('utf8');
    b.stdio[4].on('data', (d) => { bs += d; });
    b.stdin.on('error', () => {});
    b.stdin.write(tone.slice(0, 48000 * 4));
    b.stdio[3].write('go 0\n');
    const bcode = await new Promise((res) => b.on('exit', res));
    await sleep(50);
    ok(bcode === 3 && /err smartx:carplay: .*busy/.test(bs), 'busy is told to the player', bs);

    /* auto, on devices nothing reads */
    const walk = async (more) => {
        clear();
        const w = cp.spawn(AUDIO, ['play', '--device', 'auto'], { stdio: ['pipe', 'ignore', 'pipe', 'pipe', 'pipe'], env: baseEnv(more) });
        let ws = '';
        w.stdio[4].setEncoding('utf8');
        w.stdio[4].on('data', (d) => { ws += d; });
        w.stdin.on('error', () => {});
        w.stdin.write(tone);
        w.stdio[3].write('go 0\n');
        return { w, said: () => ws };
    };
    let k = await walk({ FAKE_ALSA_DEAF: 'smartx:carplay' });
    const end = Date.now() + 8000;
    while (!k.said().includes('running ') && Date.now() < end) await sleep(50);
    ok(/trying smartx:carplay\ntrying smartx:media\n.*running smartx:media/s.test(k.said()), 'a device nothing reads is passed over for the next likely one', k.said());
    ok(/close smartx:carplay\n/.test(read(ALSA_LOG)) && !fs.existsSync(lockOf('carplay')), 'and let go of first', read(ALSA_LOG));
    k.w.stdio[3].end();
    await new Promise((res) => k.w.on('exit', res));
    ok(/close smartx:media\n$/.test(read(ALSA_LOG)), 'when the player goes, it closes the device itself', read(ALSA_LOG));

    k = await walk({ FAKE_ALSA_DEAF: 'smartx:carplay,smartx:media' });
    const kcode = await new Promise((res) => k.w.on('exit', res));
    await sleep(50);
    ok(kcode === 3 && /err smartx:carplay: nothing in the car reads it/.test(k.said()), 'with none read, it gives the reason of the likeliest', k.said());
}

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
                this.waiting.shift()(JSON.parse(line));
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

let running = null;

function helpers() {
    return cp.execSync('ps -A -o command').toString().split('\n').filter((l) => l.startsWith(AUDIO)).length;
}

async function player() {
    const run = (args) => cp.execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y'].concat(args), { stdio: 'inherit' });
    const enc = /\blibx264\b/.test(cp.execSync(`"${FFMPEG}" -hide_banner -encoders`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString()) ? 'libx264' : 'mpeg4';
    run(['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=40', '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=40', '-c:v', enc, '-pix_fmt', 'yuv420p', '-c:a', 'aac', CLIP]);
    run(['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=30', '-c:v', enc, '-pix_fmt', 'yuv420p', SILENT]);

    /* a log already full: the first line moves it aside */
    fs.mkdirSync(LOGDIR);
    fs.writeFileSync(path.join(LOGDIR, 'ytplay.log'), `${'x'.repeat(1024 * 1024 + 10)}\n`);

    let daemon = null;
    let c = null;
    const start = async (more) => {
        clear();
        daemon = running = cp.spawn(BIN, ['--ctl', CTL, '--ring', RING, '--ffmpeg', FFMPEG, '--allow-file', '--audio-helper', AUDIO, '--log', LOGDIR,
            '--resolver', `python3 ${path.join(__dirname, 'fake_resolver.py')}`], { stdio: ['ignore', 'ignore', 'ignore'], env: baseEnv(more) });
        for (let i = 0; i < 100 && !fs.existsSync(CTL); i++) await sleep(30);
        await sleep(50);
        c = new Conn();
    };
    const stop = async () => {
        c.close();
        daemon.kill('SIGTERM');
        await new Promise((res) => (daemon.exitCode !== null ? res() : daemon.on('exit', res)));
        if (fs.existsSync(CTL)) fs.unlinkSync(CTL);
    };
    const until = async (pred, what, ms) => {
        const end = Date.now() + (ms || 10000);
        for (;;) {
            const s = await c.cmd('status');
            if (pred(s)) return s;
            if (Date.now() > end) throw new Error(`FAIL waiting for ${what}: ${JSON.stringify(s)}\n${read(path.join(LOGDIR, 'ytplay.log')).slice(-800)}`);
            await sleep(50);
        }
    };

    await start({});
    ok(fs.statSync(path.join(LOGDIR, 'ytplay.log.1')).size > 1024 * 1024 && fs.statSync(path.join(LOGDIR, 'ytplay.log')).size < 4096, 'a full log moves aside');

    // ---- off, the default
    let s = await c.cmd('status');
    ok(s.sound === 'off' && s.audio === 'off', 'sound is off until asked for', s);
    await c.cmd(`play ${CLIP}`);
    await until((x) => x.state === 'playing', 'the video');
    await sleep(500);
    ok(helpers() === 0, 'and no helper runs');
    ok(read(ALSA_LOG) === '' && pcmSize() === 0, 'and no device is touched');
    await c.cmd('stop');

    // ---- on
    let r = await c.cmd('sound quiet');
    ok(r.ok, 'sound quiet', r);
    r = await c.cmd('sound 12');
    ok(!r.ok, 'a level above 0 dB is refused', r);
    r = await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.state === 'playing', 'the video with sound');
    s = await until((x) => x.audio === 'playing' && x.audioDevice, 'the sound');
    ok(s.sound === 'quiet' && s.audioDevice === 'smartx:carplay', 'it plays on the likeliest device', s);
    const t0 = Date.now(), b0 = pcmSize();
    await sleep(3000);
    const rate = (pcmSize() - b0) / ((Date.now() - t0) / 1000);
    ok(Math.abs(rate - 192000) < 20000, 'real ffmpeg gives it samples at 48 kHz stereo', rate);
    const quiet = peak(0.5);
    /* ffmpeg's sine is at -18 dB, and quiet takes 30 more off */
    ok(quiet > 60 && quiet < 260, 'at the level asked for', quiet);
    s = await c.cmd('status');
    ok(Math.abs(s.audioDrift) < 0.15, 'with the picture', s.audioDrift);
    ok(s.state === 'playing' && s.dropped < s.frames * 0.2, 'and the picture still plays', s);

    r = await c.cmd('sound loud');
    await sleep(800);
    ok(peak(0.3) > quiet * 5, 'a new level takes effect at once', [quiet, peak(0.3)]);
    r = await c.cmd('sound quiet');

    // ---- pause, resume
    await c.cmd('pause');
    s = await until((x) => x.audio === 'paused', 'the sound to pause');
    await sleep(300);
    ok(/close smartx:carplay\n$/.test(read(ALSA_LOG)), 'a pause lets go of the device', read(ALSA_LOG).slice(-100));
    const held = pcmSize();
    await sleep(400);
    ok(pcmSize() === held, 'and writes nothing');
    await c.cmd('resume');
    s = await until((x) => x.audio === 'playing' && x.state === 'playing', 'the sound to come back');
    await sleep(600);
    ok(pcmSize() > held, 'resume goes on');
    await sleep(1500);
    s = await c.cmd('status');
    ok(Math.abs(s.audioDrift) < 0.2, 'still with the picture', s.audioDrift);

    // ---- seek
    r = await c.cmd('seek 20');
    ok(r.ok, 'seek');
    s = await until((x) => x.state === 'playing' && x.audio === 'playing' && x.pos >= 20, 'both, after the seek');
    await sleep(2000);
    s = await c.cmd('status');
    ok(s.pos >= 21 && Math.abs(s.audioDrift) < 0.2, 'both from there, together', s);

    // ---- off and on during a play
    await c.cmd('sound off');
    s = await c.cmd('status');
    ok(s.audio === 'off' && s.state === 'playing', 'off during a play: the picture goes on', s);
    await sleep(300);
    ok(helpers() === 0, 'and the helper is gone');
    ok(/drop smartx:carplay\nclose smartx:carplay\n$/.test(read(ALSA_LOG)), 'having closed the device itself, not been killed holding it', read(ALSA_LOG).slice(-80));
    ok(!fs.existsSync(lockOf('carplay')), 'and taken its lock file with it');
    await c.cmd('sound quiet');
    s = await until((x) => x.audio === 'playing', 'on during a play');
    ok(s.pos > 20, 'on again, from where it is', s.pos);
    await c.cmd('stop');
    s = await until((x) => x.audio === 'off', 'stop to end the sound');
    await sleep(200);
    ok(helpers() === 0, 'stop leaves no helper');

    await c.cmd(`play ${CLIP}`);
    await until((x) => x.audio === 'playing', 'the sound');
    await c.cmd('pause');
    await until((x) => x.audio === 'paused', 'a pause');
    await c.cmd('stop');
    await sleep(200);
    ok(helpers() === 0, 'nor does a stop while paused');

    // ---- a paused start: the sound waits too
    clear();
    await c.cmd(`play ${CLIP} 5`);
    await c.cmd('pause');
    s = await until((x) => x.state === 'paused', 'a paused start');
    await sleep(800);
    s = await c.cmd('status');
    ok(s.audio === 'starting' && read(ALSA_LOG) === '', 'it does not open the device while paused', [s, read(ALSA_LOG)]);
    await c.cmd('stop');
    await stop();

    // ---- what goes wrong costs the sound and not the picture
    await start({ FAKE_ALSA_BUSY: 'smartx:carplay,smartx:media,avb:stereo_0' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'failed', 'every device busy');
    ok(/busy/.test(s.audioError), 'busy devices say so', s);
    s = await until((x) => x.state === 'playing', 'the video');
    ok(s.state === 'playing', 'the picture plays regardless');
    await stop();

    await start({ YTAUDIO_RUN: EMPTY, YTAUDIO_SHM: EMPTY });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'failed', 'no device');
    ok(/ytaudio scan/.test(s.audioError), 'no device says what to do', s);
    await stop();

    await start({ YTAUDIO_RUN: EMPTY, YTAUDIO_SHM: EMPTY, FAKE_ALSA_LOCKS: EMPTY, FAKE_ALSA_HINTS: 'smartx:navi' });
    fs.writeFileSync(SAVED, 'smartx:navi\n');
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'playing' && x.audioDevice, 'a saved device');
    ok(s.audioDevice === 'smartx:navi', 'a saved device is used, whatever its name says', s);
    fs.unlinkSync(SAVED);
    await stop();

    await start({ YTAUDIO_ALSA_LIB: '/nowhere/x' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'failed', 'no libasound');
    ok(/no libasound/.test(s.audioError), 'no libasound says so', s);
    await stop();

    await start({ FAKE_ALSA_CRASH: 'smartx:carplay' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'failed', 'the plugin to crash');
    ok(/crashed|went away/.test(s.audioError), 'a crash in the plugin says so', s);
    const f0 = (await until((x) => x.state === 'playing', 'the video')).frames;
    await sleep(1000);
    s = await c.cmd('status');
    ok(s.state === 'playing' && s.frames > f0 + 10, 'and the picture goes on', s);
    await stop();

    await start({ FAKE_ALSA_HANG: 'smartx:carplay' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'playing', 'the sound to start');
    const h0 = s.frames;
    await sleep(2000);
    s = await c.cmd('status');
    ok(s.state === 'playing' && s.frames > h0 + 30, 'a device that hangs does not hold up the picture', s);
    s = await until((x) => x.audio === 'failed', 'the hang to be noticed', 20000);
    ok(/did not answer/.test(s.audioError), 'and is given up on', s);
    await sleep(200);
    ok(helpers() === 0, 'with the helper gone');
    await stop();

    await start({ FAKE_ALSA_DEAF: 'smartx:carplay,smartx:media' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'failed', 'no device being read', 20000);
    ok(/smartx:carplay: nothing in the car reads it/.test(s.audioError), 'a device nothing reads is an error on the page, not silence', s);
    ok(s.state === 'playing', 'and the picture plays', s);
    await stop();

    await start({ FAKE_ALSA_DEAF_AT: '1' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    s = await until((x) => x.audio === 'failed', 'a device no longer read', 20000);
    ok(/stopped taking sound/.test(s.audioError), 'one that stops being read says that', s);
    await sleep(200);
    ok(helpers() === 0, 'with the helper gone');
    await stop();

    await start({});
    await c.cmd('sound quiet');
    await c.cmd(`play ${SILENT}`);
    s = await until((x) => x.state === 'playing', 'a video without a sound track');
    s = await until((x) => x.audio === 'failed', 'the sound to give up', 20000);
    ok(/would not play/.test(s.audioError) && s.state === 'playing', 'no track: it gives up, and the picture plays', s);
    await stop();

    // ---- the resolver's answer
    await start({ FAKE_STREAM: 'https://127.0.0.1:1/never', FAKE_DUR: '60' });
    await c.cmd('sound quiet');
    await c.cmd('play dQw4w9WgXcQ');
    s = await until((x) => x.audio === 'failed', 'a stream with no track');
    ok(/no sound track/.test(s.audioError), 'a video with no AAC track says so', s);
    await until((x) => x.state === 'stalled', 'the unreachable stream');
    await c.cmd('stop');
    await stop();

    await start({ FAKE_STREAM: 'https://127.0.0.1:1/never', FAKE_AUDIO: 'https://127.0.0.1:1/audio', FAKE_DUR: '60' });
    await c.cmd('sound quiet');
    await c.cmd('play dQw4w9WgXcQ');
    s = await until((x) => x.audio === 'starting', 'a stream with a track');
    await until((x) => x.state === 'stalled', 'the unreachable stream');
    await c.cmd('stop');
    await stop();

    // ---- a device that runs a little fast: the picture follows the sound
    await start({ FAKE_ALSA_SPEED: '1.02' });
    await c.cmd('sound quiet');
    await c.cmd(`play ${CLIP}`);
    await until((x) => x.audio === 'playing' && x.state === 'playing', 'the sound');
    await sleep(6000);
    s = await c.cmd('status');
    ok(Math.abs(s.audioDrift) < 0.06, 'a device 2 % fast stays with the picture', s.audioDrift);
    await stop();

    // ---- a live stream as YouTube serves one: picture and sound in playlists of their own, and neither can be asked for a time
    const live = await liveStream(path.join(TMP, 'live'), FFMPEG, 120);
    const LIVE = live.env;
    const logNow = () => read(path.join(LOGDIR, 'ytplay.log'));
    const pictures = () => logNow().split('video: ffmpeg from').length - 1;
    const bothPlaying = (x) => x.state === 'playing' && x.audio === 'playing' && x.audioDevice;

    await start(LIVE);
    await c.cmd('sound quiet');
    await c.cmd('play dQw4w9WgXcQ');
    s = await until(bothPlaying, 'a live stream with its sound', 20000);
    ok(s.live && s.dur === 0 && s.audioError === '', 'a live stream plays with its sound', s);
    await sleep(1000);
    const liveT0 = Date.now(), liveB0 = pcmSize(), liveFrames = (await c.cmd('status')).frames;
    await sleep(3000);
    const liveSeconds = (Date.now() - liveT0) / 1000;
    const liveRate = (pcmSize() - liveB0) / liveSeconds;
    ok(Math.abs(liveRate - 192000) < 20000, 'raw AAC in files named .ts, 44.1 kHz, comes out at 48 kHz stereo', liveRate);
    ok(peak(0.5) > 60 && peak(0.5) < 260, 'it is the sound, at the level asked for', peak(0.5));
    s = await c.cmd('status');
    ok(s.state === 'playing' && (s.frames - liveFrames) / liveSeconds > 25, 'and the picture keeps its rate beside it', [s, liveFrames, liveSeconds]);
    ok(Math.abs(s.audioDrift) < 0.2, 'and with it', s);
    r = await c.cmd('seek 5');
    ok(!r.ok && /live/.test(r.error), 'it still cannot seek', r);

    let before = pictures();
    await c.cmd('pause');
    await until((x) => x.audio === 'paused', 'a pause of a live stream');
    await sleep(1000);
    await c.cmd('resume');
    await until(bothPlaying, 'a resume of a live stream', 20000);
    await sleep(1500);
    s = await c.cmd('status');
    ok(Math.abs(s.audioDrift) < 0.2 && pictures() === before, 'a pause leaves them together, and starts nothing again', [s, pictures(), before]);

    await c.cmd('sound off');
    await sleep(300);
    s = await c.cmd('status');
    ok(s.audio === 'off' && s.state === 'playing' && pictures() === before, 'sound off leaves a live picture alone', [s, pictures(), before]);
    await c.cmd('sound quiet');
    s = await until(bothPlaying, 'sound on again during a live stream', 20000);
    ok(pictures() === before + 1, 'sound on starts the picture again with it: started alone it would be somewhere else in the stream', [pictures(), before]);
    await sleep(1500);
    s = await c.cmd('status');
    ok(s.state === 'playing' && Math.abs(s.audioDrift) < 0.2, 'and they are together', s);

    before = pictures();
    cp.spawnSync('pkill', ['-9', '-f', `ffmpeg.*${LIVE.FAKE_AUDIO}`]);
    s = await until((x) => pictures() > before && bothPlaying(x), 'the sound of a live stream to come back after its ffmpeg dies', 20000);
    ok(pictures() === before + 1, 'the picture starts again with it', [pictures(), before]);
    await stop();

    let logFrom = logNow().length;
    await start(Object.assign({ FAKE_ALSA_SLOW_OPEN: '1.5' }, LIVE));
    await c.cmd('sound quiet');
    await c.cmd('play dQw4w9WgXcQ');
    await until(bothPlaying, 'a live stream on a device slow to open', 20000);
    await sleep(2500);
    s = await c.cmd('status');
    ok(/sound: [\d.]+ s behind the picture, skipping/.test(logNow().slice(logFrom)) && Math.abs(s.audioDrift) < 0.2, 'a device 1.5 s slow to open costs the sound 1.5 s, not its place beside the picture', [s, logNow().slice(logFrom).slice(-400)]);
    await stop();

    await start(Object.assign({ FAKE_ALSA_SPEED: '1.02' }, LIVE));
    await c.cmd('sound quiet');
    await c.cmd('play dQw4w9WgXcQ');
    await until(bothPlaying, 'a live stream on a device a little fast', 20000);
    await sleep(6000);
    s = await c.cmd('status');
    ok(s.audioDrift !== 0 && Math.abs(s.audioDrift) < 0.06, 'a device 2 % fast stays with a live picture too', s);
    await stop();
    await live.stop();

    // ---- the log
    const log = read(path.join(LOGDIR, 'ytplay.log'));
    const has = (words, what) => ok(log.includes(words), what, words);
    has('version ', 'the log says the version');
    has(`play ${CLIP}`, 'what was played');
    has('sound: level quiet', 'what was asked of the sound');
    has('sound: playing on smartx:carplay', 'which device it used');
    has('sound: the sound device did not answer', 'what went wrong with it');
    has('state playing, sound playing', 'the states it went through');
    has('stats: at ', 'how it was going');
    ok(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d ytplay: /m.test(log), 'with the time');
    ok(log.includes('ytaudio: opening smartx:carplay'), 'ytaudio\'s lines are in it too');
    ok(/ytaudio: open failed: smartx:carplay: Device or resource busy/.test(log), 'with why a device would not open');
    ok(/Stream map|Error|matches no streams|Failed|does not/i.test(log), 'ffmpeg\'s errors are in it too');
    ok(!/search /.test(log), 'searches are not');
}

async function main() {
    byHand();
    await helper();
    await player();
    console.log(`all ok (${passed})`);
}

main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
}).then(() => {
    if (running) running.kill('SIGTERM');   /* or a failed run leaves it playing */
    /* a ytaudio told to leave plays out what it has first, and the stand-in device may write one more file meanwhile */
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    process.exit(process.exitCode || 0);
});
