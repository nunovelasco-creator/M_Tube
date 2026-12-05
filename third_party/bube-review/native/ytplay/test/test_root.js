'use strict';
/**
 * The head unit's binaries as the unit starts them: as root, in a privileged Linux container (make test-target). What only
 * root can do is what this looks at: the drop to uid 3920, the frame file left as root's, the socket's group, the private
 * resolv.conf from the uplink's lease. And the stripped ffmpeg doing real work: H.264 to raw frames, scaling and letterboxing,
 * a JPEG to a thumbnail, its https options, AAC to raw samples for the sound helper.
 */
const cp = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const W = path.join(__dirname, '..');
const BIN = path.join(W, 'build/target/ytplay');
const FFMPEG = path.join(W, 'build/target/ffmpeg');
const CLIP = path.join(W, 'build/test-clip.mp4');
const JPEG = path.join(W, 'build/test-thumb.jpg');
const RUN = '/run/ytplay-test';
const CTL = `${RUN}/ctl.sock`;
const RING = '/dev/shm/mgu-video-yt';
const RESOLV = `${RUN}/resolv.conf`;
const LEASE = '/tmp/lease.json';
const CACHE = '/tmp/ytcache';
const LOGDIR = '/tmp/ytlog';
const SHIPPER = '/tmp/fake-shipper.sh';
const AUDIO = path.join(W, 'build/target/ytaudio');
const FAKE_ALSA = path.join(W, 'build/target/libfakeasound.so');
const PCM = '/tmp/ytsound.pcm';
const SAVED_DEVICE = '/tmp/ytsound-saved';
const SMARTX = '/run/smartx';
const PROBE = '/tmp/probe.sh';
const UID = 3920;

let passed = 0;
function ok(cond, what, extra) {
    if (!cond) throw new Error(`FAIL ${what}${extra !== undefined ? `: ${JSON.stringify(extra)}` : ''}`);
    passed++;
    console.log(`ok   ${what}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function ask(line) {
    return new Promise((resolve, reject) => {
        const s = net.connect(CTL);
        let b = '';
        s.setEncoding('utf8');
        s.on('connect', () => s.write(`${line}\n`));
        s.on('error', reject);
        s.on('data', (d) => {
            b += d;
            if (b.includes('\n')) {
                s.destroy();
                resolve(JSON.parse(b));
            }
        });
    });
}

async function until(pred, what, ms) {
    const end = Date.now() + (ms || 15000);
    for (;;) {
        const s = await ask('status');
        if (pred(s)) return s;
        if (Date.now() > end) throw new Error(`FAIL waiting for ${what}: ${JSON.stringify(s)}`);
        await sleep(100);
    }
}

function head() {
    const b = Buffer.alloc(64);
    const fd = fs.openSync(RING, 'r');
    fs.readSync(fd, b, 0, 64, 0);
    fs.closeSync(fd);
    return { w: b.readUInt32LE(8), h: b.readUInt32LE(12), seq: b.readUInt32LE(16) };
}

const statusOf = (pid) => fs.readFileSync(`/proc/${pid}/status`, 'utf8');
const field = (text, name) => (new RegExp(`^${name}:[ \\t]*(.*)$`, 'm').exec(text) || [])[1];

function childrenNamed(name) {
    return fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)).filter((pid) => {
        try {
            return fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim() === name;
        } catch (e) {
            return false;
        }
    });
}

/* Whether a client of this uid and gid reaches the socket. */
function reachableAs(uid, gid) {
    const script = `const s=require('net').connect('${CTL}');s.on('connect',()=>{console.log('yes');process.exit(0)});s.on('error',(e)=>{console.log(e.code);process.exit(0)})`;
    return cp.spawnSync(process.execPath, ['-e', script], { uid, gid, encoding: 'utf8' }).stdout.trim();
}

async function main() {
    ok(process.getuid() === 0, 'this runs as root');
    if (!fs.existsSync('/lib/ld-linux-x86-64.so.2')) fs.symlinkSync('/lib64/ld-linux-x86-64.so.2', '/lib/ld-linux-x86-64.so.2');
    fs.mkdirSync(RUN, { recursive: true });
    fs.writeFileSync(LEASE, '{"interface":"vethuplink","ip":"10.0.0.2","dns":["9.9.9.9","149.112.112.112"],"router":"10.0.0.1"}');
    fs.writeFileSync(PROBE, '#!/bin/sh\nprintf \'{"ok":true,"uid":%s,"groups":"%s","resolv":"%s"}\\n\' "$(id -u)" "$(id -G)" "$(head -1 /etc/resolv.conf)"\n', { mode: 0o755 });
    fs.writeFileSync(SHIPPER, `#!/bin/sh\nprintf '%s %s\\n' "$(id -u)" "$(head -1 /etc/resolv.conf)" > ${LOGDIR}/shipper-saw\nexec sleep 300\n`, { mode: 0o755 });
    const hostResolv = fs.readFileSync('/etc/resolv.conf', 'utf8');
    const groupGid = Number(cp.execSync('getent group daemon').toString().split(':')[2]);
    const audioGid = Number(cp.execSync('getent group audio').toString().split(':')[2]);
    /* Intel's plugin keeps its files in a group of its own: the player must find it, whatever it is called */
    fs.mkdirSync(SMARTX, { recursive: true });
    fs.chownSync(SMARTX, 0, 4444);
    /* and the car's own programs make lock files only they can write */
    fs.writeFileSync(`${SMARTX}/smartx_media_p.lock`, '', { mode: 0o640 });
    fs.writeFileSync(`${SMARTX}/smartx_phone_dl_p.lock`, '', { mode: 0o640 });
    fs.writeFileSync('/tmp/lock-victim', '', { mode: 0o600 });
    fs.symlinkSync('/tmp/lock-victim', `${SMARTX}/smartx_media_link_p.lock`);

    const log = [];
    const start = (more) => {
        const p = cp.spawn(BIN, ['--uid', String(UID), '--gid', String(UID), '--ffmpeg', FFMPEG, '--resolver', `sh ${PROBE}`, '--ctl', CTL, '--ring', RING,
            '--lease', LEASE, '--resolv', RESOLV, '--cache', CACHE, '--sock-group', 'daemon', '--ca-file', '/etc/hostname', '--allow-file', '--audio-helper', AUDIO, '--log', LOGDIR,
            '--log-shipper', `sh ${SHIPPER}`].concat(more), { stdio: ['ignore', 'ignore', 'pipe'],
            env: Object.assign({}, process.env, { YTAUDIO_ALSA_LIB: FAKE_ALSA, FAKE_ALSA_PCM: PCM, FAKE_ALSA_LOCKS: SMARTX, YTAUDIO_SAVED: SAVED_DEVICE }) });
        p.stderr.on('data', (x) => log.push(String(x)));
        return p;
    };
    const d = start([]);
    for (let i = 0; i < 100 && !fs.existsSync(CTL); i++) await sleep(50);
    await sleep(200);

    // ---- the drop
    const st = statusOf(d.pid);
    ok(field(st, 'Uid').split(/\s+/).every((x) => x === String(UID)), 'every uid of the player is 3920', field(st, 'Uid'));
    ok(field(st, 'Gid').split(/\s+/).every((x) => x === String(UID)), 'and every gid', field(st, 'Gid'));
    ok(field(st, 'Groups').trim().split(/\s+/).map(Number).sort((a, b) => a - b).join() === [audioGid, 4444].sort((a, b) => a - b).join(), 'it keeps the sound\'s groups and no other', field(st, 'Groups'));
    ok(field(st, 'NoNewPrivs') === '1', 'it can gain no privileges');
    ok(field(st, 'CapEff') === '0000000000000000', 'it holds no capability', field(st, 'CapEff'));
    const rootHalf = childrenNamed('ytplay').filter((pid) => Number(pid) !== d.pid);
    ok(rootHalf.length === 1 && field(statusOf(rootHalf[0]), 'Uid').split(/\s+/)[0] === '0', 'one child stays root, for the sound\'s lock files', rootHalf);
    ok(fs.readdirSync(`/proc/${rootHalf[0]}/fd`).length === 4, 'and holds nothing open but its socket', fs.readdirSync(`/proc/${rootHalf[0]}/fd`));

    // ---- the frame file: what the renderer's owner check wants
    const ring = fs.statSync(RING);
    ok(ring.uid === 0, 'the frame file is root\'s, which the renderer accepts', ring.uid);
    ok((ring.mode & 0o777) === 0o644 && ring.isFile(), 'a regular file, 0644');
    ok(ring.size === 4147264, 'of 4.1 MB');

    // ---- the socket
    const sock = fs.statSync(CTL);
    ok(sock.uid === 0 && sock.gid === groupGid && (sock.mode & 0o777) === 0o660, 'the socket is root:<apps\' group>, 0660', { uid: sock.uid, gid: sock.gid });
    ok(reachableAs(4000, groupGid) === 'yes', 'an app in the group reaches it');
    ok(reachableAs(4000, 4000) === 'EACCES', 'anything else does not');

    // ---- the private resolv.conf
    const seen = () => fs.readFileSync(`/proc/${d.pid}/root/etc/resolv.conf`, 'utf8');
    ok(seen() === 'nameserver 9.9.9.9\nnameserver 149.112.112.112\n', 'the player sees the lease\'s servers', seen());
    ok(fs.readFileSync('/etc/resolv.conf', 'utf8') === hostResolv, 'and nothing else on the unit does');
    ok(!log.join('').includes('not bound'), 'the bind worked', log.join(''));
    let r = await ask('search anything');
    ok(r.ok && r.uid === UID, 'the resolver runs as 3920 too', r);
    ok(r.resolv === 'nameserver 9.9.9.9', 'and sees those servers', r);
    fs.writeFileSync(LEASE, '{"dns":["1.0.0.1"]}');
    const end = Date.now() + 8000;
    while (seen() !== 'nameserver 1.0.0.1\n' && Date.now() < end) await sleep(200);
    ok(seen() === 'nameserver 1.0.0.1\n', 'a new lease reaches it, through the same bind', seen());
    fs.unlinkSync(LEASE);
    r = await ask('status');
    ok(r.online === false, 'no lease: status says offline', r);
    fs.writeFileSync(LEASE, '{"dns":["1.0.0.1"]}');
    ok(fs.statSync(CACHE).uid === UID, 'the cache folder is the player\'s');

    // ---- sending the logs: the sender is let out by the same uid, and can write in the log folder
    r = await ask('logs on a1b2c3d4 60');
    ok(r.ok && r.logs === 'on', 'logs on', r);
    const shipperSaw = `${LOGDIR}/shipper-saw`;
    const shipperBy = Date.now() + 5000;
    while (!fs.existsSync(shipperSaw) && Date.now() < shipperBy) await sleep(50);
    ok(fs.existsSync(shipperSaw) && fs.readFileSync(shipperSaw, 'utf8').trim() === `${UID} nameserver 1.0.0.1`, 'the sender runs as 3920, and sees the lease\'s servers', fs.existsSync(shipperSaw) && fs.readFileSync(shipperSaw, 'utf8'));
    r = await ask('logline from the app');
    ok(r.ok && fs.readFileSync(`${LOGDIR}/app.log`, 'utf8') === 'from the app\n' && fs.statSync(`${LOGDIR}/app.log`).uid === UID, 'the app\'s lines reach a file of the player\'s', r);
    r = await ask('logs off');
    ok(r.ok && r.logs === 'off', 'logs off', r);

    // ---- real frames, through the stripped ffmpeg
    r = await ask(`play ${CLIP}`);
    ok(r.ok, 'play a real H.264 file');
    let s = await until((x) => x.state === 'playing' || x.state === 'stalled', 'it to start');
    ok(s.state === 'playing', 'the stripped ffmpeg decodes it', { s, log: log.join('').slice(-400) });
    const ff = childrenNamed('ffmpeg');
    ok(ff.length === 1 && field(statusOf(ff[0]), 'Uid').split(/\s+/)[0] === String(UID), 'ffmpeg runs as 3920');
    let h = head();
    ok(h.w === 1280 && h.h === 720, '1280x720 frames', h);
    const s0 = h.seq;
    await sleep(2000);
    h = head();
    ok(h.seq - s0 >= 20, 'frames reach the file (emulated here, so no pacing test)', h.seq - s0);
    await ask('seek 3');
    s = await until((x) => x.state === 'playing', 'a seek');
    ok(s.pos >= 3, 'seek works on this build', s);
    await ask('stop');
    await ask('quality 480');
    await ask(`play ${CLIP}`);
    await until((x) => x.state === 'playing', 'the letterboxed path');
    h = head();
    ok(h.w === 854 && h.h === 480, 'scale and pad are in the build', h);
    await ask('stop');
    await ask('quality 720');

    // ---- sound: the stripped ffmpeg decoding AAC, ytaudio as 3920 in the sound's groups, a stand-in for the unit's libasound
    fs.writeFileSync(PCM, '');
    fs.chmodSync(PCM, 0o666);
    await ask('sound quiet');
    await ask(`play ${CLIP}`);
    s = await until((x) => x.audio === 'playing' && x.audioDevice === 'smartx:media', 'the sound', 30000);
    ok(s.audioError === '', 'the stripped ffmpeg gives ytaudio samples, and it opens the device it found', s);
    const helper = childrenNamed('ytaudio');
    ok(helper.length === 1 && field(statusOf(helper[0]), 'Uid').split(/\s+/)[0] === String(UID), 'ytaudio runs as 3920');
    ok(field(statusOf(helper[0]), 'Groups').split(/\s+/).includes('4444'), 'in the plugin\'s group, which it could only learn from the plugin\'s folder');
    ok(childrenNamed('ffmpeg').length === 2, 'beside two ffmpegs');
    const lockSt = fs.statSync(`${SMARTX}/smartx_media_p.lock`);
    ok(lockSt.uid === 0 && (lockSt.mode & 0o777) === 0o666, 'the root half let it at the lock file another program made, and left the file its owner\'s', lockSt.mode.toString(8));
    await sleep(2000);
    const pcm = fs.readFileSync(PCM);
    ok(pcm.length > 96000 && pcm.length % 4 === 0, 'whole frames reach the device', pcm.length);
    let loudest = 0;
    for (let i = pcm.length - 9600; i + 1 < pcm.length; i += 2) loudest = Math.max(loudest, Math.abs(pcm.readInt16LE(i)));
    ok(loudest > 50 && loudest < 400, 'the clip\'s tone, at the level asked for', loudest);
    await ask('stop');
    await ask('sound off');
    let logged = fs.readFileSync(`${LOGDIR}/ytplay.log`, 'utf8');
    ok(logged.includes('sound: playing on smartx:media') && logged.includes('kept group 4444'), 'the log says so', logged.slice(-300));
    ok(logged.includes('its lock file, from root: opened up, it was owner 0:0, mode 0640'), 'and what was done to the file', logged.slice(-600));
    ok(fs.existsSync(`${SMARTX}/smartx_media_p.lock`), 'which stays, being another program\'s');

    /* what it must not do, whatever the player asks: a saved device is the way to ask for one by name */
    const refused = async (device, what) => {
        fs.writeFileSync(SAVED_DEVICE, `${device}\n`, { mode: 0o644 });
        await ask('sound quiet');
        await ask(`play ${CLIP}`);
        const f = await until((x) => x.audio === 'failed', what, 30000);
        await ask('stop');
        await ask('sound off');
        fs.unlinkSync(SAVED_DEVICE);
        return f;
    };
    s = await refused('smartx:media_link', 'a link in the sound\'s folder');
    ok(/another program/.test(s.audioError) && (fs.statSync('/tmp/lock-victim').mode & 0o777) === 0o600, 'a link there does not get its target opened up', [s.audioError, fs.statSync('/tmp/lock-victim').mode.toString(8)]);
    s = await refused('smartx:phone_dl', 'a phone device');
    ok(/another program/.test(s.audioError) && (fs.statSync(`${SMARTX}/smartx_phone_dl_p.lock`).mode & 0o777) === 0o640, 'nor does a phone device\'s lock file', s.audioError);
    logged = fs.readFileSync(`${LOGDIR}/ytplay.log`, 'utf8');
    ok(logged.includes('its lock file, from root: refused'), 'the log says it was refused', logged.slice(-600));
    ok(fs.statSync(LOGDIR).uid === UID, 'the log folder is the player\'s');

    // ---- thumbnails, with the arguments resolve.py uses
    const thumb = cp.spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-threads', '1', '-f', 'jpeg_pipe', '-i', 'pipe:0',
        '-vf', 'scale=160:90:flags=fast_bilinear,format=rgba', '-frames:v', '1', '-f', 'rawvideo', 'pipe:1'], { input: fs.readFileSync(JPEG), maxBuffer: 1 << 24 });
    ok(thumb.status === 0 && thumb.stdout.length === 160 * 90 * 4, 'a JPEG becomes a thumbnail', { status: thumb.status, err: String(thumb.stderr).slice(0, 300), len: thumb.stdout.length });

    // ---- the options for a real stream
    const before = fs.statSync(`${LOGDIR}/ytplay.log`).size;
    r = await ask('play https://127.0.0.1:1/never.mp4');
    ok(r.ok, 'an https stream starts');
    await until((x) => x.state === 'stalled', 'it to fail on the connection');
    await ask('stop');
    const said = fs.readFileSync(`${LOGDIR}/ytplay.log`, 'utf8').slice(before);
    ok(!/Unrecognized option|Option .* not found|Error splitting|Protocol not found/.test(said), 'this ffmpeg takes every option for a stream', said.slice(-400));

    // ---- the end
    const rootHalfNow = childrenNamed('ytplay').filter((pid) => Number(pid) !== d.pid);
    d.kill('SIGTERM');
    await new Promise((res) => d.on('exit', res));
    await sleep(200);
    /* a dead child of a dead parent stays in /proc here if this container's first process does not collect it; on a car systemd does */
    const leftOver = fs.existsSync(`/proc/${rootHalfNow[0]}`) ? field(statusOf(rootHalfNow[0]), 'State') : 'gone';
    ok(rootHalfNow.length === 1 && /^(gone|Z)/.test(leftOver), 'the root half goes with the player', leftOver);
    ok(fs.existsSync(RING), 'after the drop it cannot remove root\'s frame file: the unit\'s ExecStopPost does');
    fs.unlinkSync(RING);

    // ---- a cold boot: the plugin's files come after the player's start, and a group not held at the drop is lost until the next one
    const uptime = () => Number(fs.readFileSync('/proc/uptime', 'utf8').split(' ')[0]);
    const dropped = (pid) => field(statusOf(pid), 'Uid').split(/\s+/)[0] === String(UID);
    const groupsOf = (pid) => field(statusOf(pid), 'Groups').trim().split(/\s+/).map(Number).sort((a, b) => a - b).join();
    const rootHalves = (pid) => childrenNamed('ytplay').filter((c) => Number(c) !== pid && !/^Z/.test(field(statusOf(c), 'State')));
    const startUntil = async (bootSeconds) => {
        fs.rmSync(CTL, { force: true });
        const p = start(['--boot-wait', String(Math.ceil(bootSeconds))]);
        for (let i = 0; i < 100 && !fs.existsSync(CTL); i++) await sleep(50);
        await sleep(200);
        return p;
    };
    const stop = async (p) => {
        p.kill('SIGTERM');
        await new Promise((res) => p.on('exit', res));
        fs.rmSync(RING, { force: true });
    };
    const LATE = '/dev/shm/smartx_media_p_connection';
    const LATE_GID = 916;      // what a car's cold boot lost
    const pluginArrives = () => {
        fs.mkdirSync(SMARTX, { recursive: true });
        fs.chownSync(SMARTX, 0, 4444);
        fs.writeFileSync(LATE, '');
        fs.chownSync(LATE, 0, LATE_GID);
    };
    const allGroups = [audioGid, 4444, LATE_GID].sort((a, b) => a - b).join();

    fs.rmSync(SMARTX, { recursive: true });
    let late = await startUntil(uptime() + 60);
    ok(!dropped(late.pid), 'soon after boot, with no client, it holds the drop');
    ok(rootHalves(late.pid).length === 0, 'and nothing else runs as root in that time', rootHalves(late.pid));
    ok(fs.statSync(CTL).gid === groupGid, 'with the socket already open to the apps');
    pluginArrives();
    const asked = Date.now();
    r = await ask('status');
    ok(r.ok && Date.now() - asked < 5000, 'the first client is answered at once, though the wait had a minute to go', Date.now() - asked);
    ok(dropped(late.pid), 'and that ended the wait');
    ok(rootHalves(late.pid).length === 1 && field(statusOf(rootHalves(late.pid)[0]), 'Uid').split(/\s+/)[0] === '0', 'the child for the lock files is there by then, still root', rootHalves(late.pid));
    ok(groupsOf(late.pid) === allGroups, 'it keeps the groups of files that came after its start', field(statusOf(late.pid), 'Groups'));
    r = await ask('search anything');
    ok(r.ok && r.groups.split(' ').map(Number).includes(LATE_GID), 'and its children have them, as the sound helper needs', r);
    const lateLog = fs.readFileSync(`${LOGDIR}/ytplay.log`, 'utf8');
    ok(/held the drop .*until a client came/.test(lateLog) && lateLog.includes(`kept group ${LATE_GID}`), 'the log says so', lateLog.slice(-300));
    await stop(late);

    late = await startUntil(1);
    ok(dropped(late.pid), 'a start long after boot waits for nothing');
    ok(groupsOf(late.pid) === allGroups, 'and keeps the same groups as that cold boot', field(statusOf(late.pid), 'Groups'));
    await stop(late);

    fs.rmSync(SMARTX, { recursive: true });
    fs.rmSync(LATE);
    late = await startUntil(uptime() + 3);
    ok(!dropped(late.pid), 'with a short time set, it holds the drop too');
    pluginArrives();
    const byTime = Date.now() + 10000;
    while (!dropped(late.pid) && Date.now() < byTime) await sleep(50);
    ok(dropped(late.pid), 'if no client comes, it drops when the time is up');
    ok(groupsOf(late.pid) === allGroups, 'with what came in the meantime', field(statusOf(late.pid), 'Groups'));
    await stop(late);

    late = await startUntil(uptime() + 60);
    const stopped = Date.now();
    await stop(late);
    ok(late.exitCode === 0 && Date.now() - stopped < 4000, 'a stop during the wait ends it at once: the unit allows 5 s', { code: late.exitCode, ms: Date.now() - stopped });
    await sleep(200);
    ok(rootHalves(late.pid).length === 0, 'and leaves no root child behind', rootHalves(late.pid));
    fs.rmSync(LATE);

    console.log(`all ok (${passed})`);
}

main().catch((e) => {
    console.error(e.message);
    process.exit(1);
}).then(() => process.exit(process.exitCode || 0));
