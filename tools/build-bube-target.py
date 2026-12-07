#!/usr/bin/env python3
"""Build a narrow GPL Bube derivative for the app-owned local media relay."""
from pathlib import Path
import shutil
import subprocess
import tempfile
import re
import os
import sys
root=Path(__file__).resolve().parents[1]
src=root/"third_party/bube-review/native/ytplay"
continuous="--continuous" in sys.argv
qualification="--qualification-target" in sys.argv
adaptive="--adaptive-v12" in sys.argv
if adaptive and continuous: raise RuntimeError("Player 1.2 adaptive candidate is OAP only")
if qualification and (not continuous or "--host" in sys.argv):
    raise RuntimeError("Qualification target requires --continuous and target ABI")
if continuous and "--host" not in sys.argv and not qualification:
    raise RuntimeError("Continuous candidate target release is gated on physical audio qualification")
out=root/"native/m-tube-player"
def replace(s,a,b):
    if s.count(a)!=1: raise RuntimeError("upstream anchor changed: "+a)
    return s.replace(a,b)
with tempfile.TemporaryDirectory() as d:
    p=Path(d)
    for name in ("ytplay.c","ring.c","ring.h","util.c","util.h"):
        shutil.copyfile(src/"src"/name,p/name)
    f=p/"ytplay.c"
    s=f.read_text()
    # The decoder may ONLY consume the existing app relay. Remote HTTPS
    # remains validated by media-relay.js; no provider credentials in C.
    s=replace(s,'static void pl_resolved(const char *line) {', '''static int mtube_relay(const char *s) {
    const char prefix[] = "http://127.0.0.1:";
    if (strncmp(s, prefix, sizeof prefix - 1)) return 0;
    const char *p = s + sizeof prefix - 1;
    unsigned port = 0, digits = 0;
    while (*p >= '0' && *p <= '9' && digits < 5) { port = port * 10 + (unsigned)(*p++ - '0'); digits++; }
    if (!digits || !port || port > 65535 || *p++ != '/' || strlen(p) != 48) return 0;
    for (; *p; p++) if (!((*p >= '0' && *p <= '9') || (*p >= 'a' && *p <= 'f'))) return 0;
    return 1;
}
static void pl_resolved(const char *line) {''')
    s=replace(s,'media_kind(pl.url) != 1)', '!mtube_relay(pl.url))')
    s=replace(s,'    pl.media = 1;\n    if (!json_str(line, "audio_url", pl.audio_url, sizeof pl.audio_url) || media_kind(pl.audio_url) != 1) pl.audio_url[0] = 0;','    pl.media = 3;\n    pl.audio_url[0] = 0;')
    s=replace(s,'    if (pl.media == 1) {\n        argv[n++] = "-protocol_whitelist";','    if (pl.media == 3) {\n        argv[n++] = "-protocol_whitelist"; argv[n++] = "http,tcp";\n        argv[n++] = "-rw_timeout"; argv[n++] = "10000000";\n    } else if (pl.media == 1) {\n        argv[n++] = "-protocol_whitelist";')
    s=replace(s,'    if (!page && kind != 1 && !(kind == 2 && cfg.allow_file)) return "not a video link";','    if (!page || !is_video_id(target)) return "not a video id";\n    (void)kind;')
    s=replace(s,'    pl.fails++;\n    pl.ff_eof = 0;','    if (pl.media == 3) { pl_fail("local relay ended prematurely"); return; }\n    pl.fails++;\n    pl.ff_eof = 0;')
    s=replace(s,'    if (!cfg.ffmpeg || !cfg.resolver) return usage();','    if (!cfg.ffmpeg || !cfg.resolver || getuid() == 0 || cfg.drop || cfg.audio_helper || cfg.log_shipper || cfg.lease || cfg.resolv || cfg.allow_file) return usage();')
    if adaptive:
        # Keep the existing app-owned relay, restricted process and I420 ring.
        s=replace(s,'#define QUEUE_FRAMES 12', '''static unsigned queue_frames = 24;
static unsigned cache_target = 12;
static unsigned start_target = 3;
static double cache_stable_at = 0;
#define QUEUE_FRAMES queue_frames''')
        s=replace(s,'    pl.presented = pl.dropped = 0;', '''    pl.presented = pl.dropped = 0;
    cache_target = 12;
    start_target = 3;
    cache_stable_at = 0;''')
        s=replace(s,'pl.q_count >= START_FRAMES','pl.q_count >= start_target')
        s=replace(s,'while (pl.ff_fd >= 0 && pl.q_count < QUEUE_FRAMES)', 'while (pl.ff_fd >= 0 && pl.q_count < cache_target)')
        s=replace(s,'if (pl.ff_fd >= 0 && pl.q_count < QUEUE_FRAMES && pl.state != ST_ERROR)', 'if (pl.ff_fd >= 0 && pl.q_count < cache_target && pl.state != ST_ERROR)')
        s=replace(s,'                pl.state = ST_PLAYING;\n            }\n        } else if (pl.ff_eof', '                pl.state = ST_PLAYING;\n                cache_stable_at = now;\n            }\n        } else if (pl.ff_eof')
        s=replace(s,'else if (now > pl.clock0 + (double)pl.idx * step + STALL_S) pl.state = ST_STALLED;', '''else if (now > pl.clock0 + (double)pl.idx * step + STALL_S) {
                unsigned next = cache_target + 12;
                cache_target = next > queue_frames ? queue_frames : next;
                start_target = cache_target / 3;
                if (start_target < 3) start_target = 3;
                cache_stable_at = 0;
                pl.state = ST_STALLED;
                LOG("adaptive frame buffer target %u", cache_target);
            }''')
        s=replace(s,'        double step = 1.0 / pl.fps;', '''        if (cache_stable_at > 0 && now - cache_stable_at >= 30.0) {
            if (cache_target > 12 && pl.q_count <= cache_target - 12) cache_target -= 12;
            start_target = 3;
            cache_stable_at = now;
        }
        double step = 1.0 / pl.fps;''')
        s=replace(s,'        if (!pl.q_count) t = STALL_S;', '        if (!pl.q_count) t += STALL_S;')
        s=replace(s,'int main(int argc, char **argv) {', '''int main(int argc, char **argv) {
    const char *limit = getenv("MTUBE_VIDEO_CACHE_FRAMES");
    if (limit) {
        if (!strcmp(limit, "12")) queue_frames = 12;
        else if (!strcmp(limit, "24")) queue_frames = 24;
        else if (!strcmp(limit, "36")) queue_frames = 36;
        else if (!strcmp(limit, "48")) queue_frames = 48;
    }''')
        s=replace(s, r'\"audioUnderruns\":%u}', r'\"audioUnderruns\":%u,\"cacheFrames\":%u,\"cacheMax\":%u,\"cacheStart\":%u}')
        s=replace(s,'au.underruns);\n}', 'au.underruns, cache_target, queue_frames, start_target);\n}')
    if continuous:
        s=replace(s,'    pl.media = 3;\n    pl.audio_url[0] = 0;', '''    pl.media = 3;
    if (!json_str(line, "audio_url", pl.audio_url, sizeof pl.audio_url) || !mtube_relay(pl.audio_url)) {
        pl_fail("missing local audio relay"); return;
    }''')
        s=replace(s,'|| cfg.audio_helper || cfg.log_shipper','|| !cfg.audio_helper || cfg.log_shipper')
        s=replace(s,'    au.on = on;','    if (db > -20) db = -20;\n    au.on = on;')
        # Adaptive decoded-frame prebuffer, bounded by the existing queue.
        # Audio follows the native player's stalled/playing transitions.
        s=replace(s,'    unsigned q_head, q_count;', '    unsigned q_head, q_count;\n    unsigned mtube_start_frames;\n    double mtube_stable_at;')
        s=replace(s,'    pl.presented = pl.dropped = 0;', '    pl.presented = pl.dropped = 0;\n    pl.mtube_start_frames = START_FRAMES;\n    pl.mtube_stable_at = 0;')
        s=replace(s,'pl.q_count >= START_FRAMES', 'pl.q_count >= (pl.mtube_start_frames ? pl.mtube_start_frames : START_FRAMES)')
        s=replace(s,'                pl.state = ST_PLAYING;\n            }\n        } else if (pl.ff_eof', '                pl.state = ST_PLAYING;\n                pl.mtube_stable_at = now;\n            }\n        } else if (pl.ff_eof')
        s=replace(s,'else if (now > pl.clock0 + (double)pl.idx * step + STALL_S) pl.state = ST_STALLED;', '''else if (now > pl.clock0 + (double)pl.idx * step + STALL_S) {
                unsigned next = pl.mtube_start_frames + START_FRAMES;
                pl.mtube_start_frames = next > QUEUE_FRAMES ? QUEUE_FRAMES : next;
                pl.mtube_stable_at = 0;
                pl.state = ST_STALLED;
                LOG("adaptive frame buffer target %u", pl.mtube_start_frames);
            }''')
        s=replace(s,'        double step = 1.0 / pl.fps;', '''        if (pl.mtube_start_frames > START_FRAMES && pl.mtube_stable_at > 0 && now - pl.mtube_stable_at >= 20.0) {
            pl.mtube_start_frames -= START_FRAMES;
            pl.mtube_stable_at = now;
            LOG("adaptive frame buffer target %u", pl.mtube_start_frames);
        }
        double step = 1.0 / pl.fps;''')
    f.write_text(s)
    docker=src/"docker"
    host="--host" in sys.argv
    flags=["-O2","-g0","-Wall","-Wextra","-Wno-unused-parameter","-Werror","-std=gnu11","-I.",'-DYTPLAY_VERSION="0.1.16-mtube"']
    if adaptive: flags[-1]='-DYTPLAY_VERSION="1.2.0-mtube"'
    compiler=["gcc"]+flags
    if not host:
        compiler+=["-Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2"]
    compiler+=["-o","m-tube-ytplay","ytplay.c","ring.c","util.c"]
    if host:
        subprocess.run(compiler,cwd=p,check=True)
    else:
        subprocess.run(["docker","build","--platform","linux/amd64","-t","mtube-bube-target",str(docker)],check=True)
        subprocess.run(["docker","run","--rm","--platform","linux/amd64","--user",str(os.getuid())+":"+str(os.getgid()),"-v",str(p)+":/w","-w","/w","mtube-bube-target"]+compiler,check=True)
    if continuous:
        a=(src/"src"/"ytaudio.c").read_text()
        start=a.index("static void lock_prepare(")
        end=a.index("/* ---- one device, open ---- */",start)
        a=a[:start]+"""static void lock_prepare(const char *name) { (void)name; }
static void lock_opened(void) {}
static void lock_leave(void) {}

"""+a[end:]
        a=replace(a,'    if (argc < 2) return usage();','''    if (argc < 2 || getuid() == 0) return usage();
    if (strcmp(argv[1], "play")) return usage();
    umask(0007);''')
        a=replace(a,'return cmd_play(device ? device : "auto", (int)db);','''const char *qualified = getenv("MTUBE_PCM_DEVICE");
        if (locks_fd >= 0 || force || !qualified || strcmp(qualified, "plug:smartx:CarLifeMedia_CF_48_STEREO") ||
            !device || strcmp(device, "auto") || db > -20) return usage();
        return cmd_play(qualified, (int)db);''')
        (p/"ytaudio.c").write_text(a)
        audio_compiler=["gcc","-O2","-std=gnu11","-I.","-o","m-tube-ytaudio","ytaudio.c","util.c","-ldl","-lm"]
        if host:
            subprocess.run(audio_compiler,cwd=p,check=True)
        else:
            audio_compiler.insert(1,"-Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2")
            subprocess.run(["docker","run","--rm","--platform","linux/amd64","--user",str(os.getuid())+":"+str(os.getgid()),"-v",str(p)+":/w","-w","/w","mtube-bube-target"]+audio_compiler,check=True)
        target=root/("local-bube-continuous" if host else "local-bube-qualification-target")
        target.mkdir(exist_ok=True)
        for name in ("m-tube-ytplay","m-tube-ytaudio"):
            shutil.copyfile(p/name,target/name)
            (target/name).chmod(0o755)
        if qualification:
            for name in ("m-tube-ytplay","m-tube-ytaudio"):
                dest=target/name
                versions=subprocess.check_output(["readelf","--version-info",str(dest)],text=True)
                glibc=[tuple(map(int,m.split("."))) for m in re.findall(r"GLIBC_([0-9.]+)",versions)]
                assert glibc and max(glibc)<=(2,27),glibc
                assert "Advanced Micro Devices X86-64" in subprocess.check_output(["readelf","-h",str(dest)],text=True)
                headers=subprocess.check_output(["readelf","-l",str(dest)],text=True)
                assert "/lib/ld-linux-x86-64.so.2" in headers,(name,headers)
                print(name+": target x86-64, GLIBC <= 2.27, MGU loader verified.")
            snapshot=target/"corresponding-source"
            snapshot.mkdir(exist_ok=True)
            for source_file in p.iterdir():
                if source_file.suffix in (".c",".h"): shutil.copyfile(source_file,snapshot/source_file.name)
            shutil.copyfile(src.parents[1]/"LICENSE",target/"COPYING")
            (snapshot/"BUILD.md").write_text("Build on Ubuntu 18.04 x86-64 using GCC.\\n"+
                " ".join(compiler).replace(" -DYTPLAY_VERSION=", " -DYTPLAY_VERSION=")+"\\n"+
                " ".join(audio_compiler)+"\\n")
            print("Continuous target candidate ABI verified; not a Store package. Physical route qualification still required.")
        else:
            print("Continuous derivative compiled; host qualification only.")
        sys.exit(0)
    dest=(root/"local-bube-host"/"m-tube-ytplay") if host else (out/"m-tube-ytplay")
    dest.parent.mkdir(exist_ok=True)
    shutil.copyfile(p/"m-tube-ytplay",dest)
    dest.chmod(0o755)
    if host:
        print("Host derivative built for installed-entry test.")
        sys.exit(0)
    versions=subprocess.check_output(["readelf","--version-info",str(dest)],text=True)
    glibc=[tuple(map(int,m.split("."))) for m in re.findall(r"GLIBC_([0-9.]+)",versions)]
    assert glibc and max(glibc)<=(2,27),glibc
    assert "Advanced Micro Devices X86-64" in subprocess.check_output(["readelf","-h",str(dest)],text=True)
    assert "/lib/ld-linux-x86-64.so.2" in subprocess.check_output(["readelf","-l",str(dest)],text=True)
    print("Target ABI verified: x86-64, glibc <= 2.27, MGU loader.")
    # Keep exact modified corresponding sources beside the CI package.
    snapshot=root/"local-bube-source"
    snapshot.mkdir(exist_ok=True)
    for f in p.iterdir():
        if f.suffix in (".c",".h"): shutil.copyfile(f,snapshot/f.name)
    shutil.copyfile(src.parents[1]/"LICENSE",out/"BUBE-COPYING")
    (snapshot/"BUILD.md").write_text('''Bube ytplay 0.1.16 derivative for M_Tube. GPL license in COPYING.
Build on x86-64 Ubuntu 18.04 with GCC:
gcc -O2 -g0 -Wall -Wextra -Wno-unused-parameter -Werror -std=gnu11 -I. '-DYTPLAY_VERSION="0.1.16-mtube"' -Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2 -o m-tube-ytplay ytplay.c ring.c util.c
''')
