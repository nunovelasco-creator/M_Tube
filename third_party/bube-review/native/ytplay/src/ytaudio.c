/*
 * ytaudio: plays 16-bit stereo PCM on a sound device of the head unit, through the unit's own libasound. See ../README.md.
 *
 * A process of its own, because the unit's ALSA plugin is code nobody here has seen run: a crash or a hang in it costs the
 * sound, never the picture. libasound is loaded at run time, so this binary needs none to build and carries none.
 *
 *   ytaudio list                       what could be played on, best first, and what is left alone
 *   ytaudio tone --device D            a tone: the test that decides whether any of this works
 *   ytaudio scan                       a short tone on each device in turn, to hear which one reaches the speakers
 *   ytaudio save D|auto                the device the player uses from now on
 *   ytaudio play --device D|auto       for the player: PCM on stdin, commands on fd 3, what happens on fd 4
 *
 * The device is held only while sound is being written. Intel's plugin lets one process open a device at a time, so
 * holding it while paused could keep the car's own sound from starting.
 *
 * Commands on fd 3:  go <frames to skip>, pause, resume, gain <dB>, skip <frames>
 * Lines on fd 4:     ready, trying <device>, running <device>, pos <frames written> <frames still in the device> <underruns>,
 *                    err <why>, eof
 * With --locks FD, the player's root half is on that socket: a device name goes in, a line of what it did comes back.
 */
#define _GNU_SOURCE
#include <dirent.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#include "util.h"

#define RATE 48000
#define FRAME_BYTES 4
#define LATENCY_US 200000
#define CHUNK_FRAMES 1024
#define PREFILL_FRAMES 9600     /* 200 ms in hand before saying ready */
#define RAMP_FRAMES 960         /* 20 ms up from silence after every open, so a start does not click */
#define TONE_FADE_S 0.05
#define ANSWER_S 10             /* longer than this inside the device's open or close: it is not coming back */
#define STALL_S 3.0             /* this long with no room in the device: nothing in the car is reading it */
#define FULL_WAIT_MS 5
#define REPORT_S 0.5
#define MAX_CANDS 64
#define NAME_MAX_LEN 128
#define LOG_MAX (1024 * 1024)
#define DEFAULT_SAVED "/var/opt/drake1804-ytplay/state/audio-device"
#define DEFAULT_LOG "/var/opt/drake1804-ytplay/log/ytaudio.log"

/* ---- the unit's libasound ---- */

typedef struct snd_pcm snd_pcm_t;
enum { STREAM_PLAYBACK = 0, OPEN_NONBLOCK = 1, FORMAT_S16_LE = 2, ACCESS_RW_INTERLEAVED = 3 };

static struct {
    int (*pcm_open)(snd_pcm_t **, const char *, int, int);
    int (*pcm_close)(snd_pcm_t *);
    int (*pcm_nonblock)(snd_pcm_t *, int);
    int (*pcm_set_params)(snd_pcm_t *, int, int, unsigned, unsigned, int, unsigned);
    int (*pcm_get_params)(snd_pcm_t *, unsigned long *, unsigned long *);
    long (*pcm_writei)(snd_pcm_t *, const void *, unsigned long);
    int (*pcm_recover)(snd_pcm_t *, int, int);
    int (*pcm_drop)(snd_pcm_t *);
    int (*pcm_drain)(snd_pcm_t *);
    int (*pcm_delay)(snd_pcm_t *, long *);
    const char *(*error_text)(int);
    int (*hint)(int, const char *, void ***);
    char *(*hint_get)(const void *, const char *);
    int (*hint_free)(void **);
} a;

static int status_fd = -1;
static int log_fd = -1;
static int locks_fd = -1;

static double mono(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (double)t.tv_sec + (double)t.tv_nsec / 1e9;
}

/* stderr is the player's log file when the player started this, or the terminal over SSH. */
static void note(const char *fmt, ...) {
    char msg[600], stamp[32], line[700];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(msg, sizeof msg, fmt, ap);
    va_end(ap);
    time_t t = time(NULL);
    struct tm tm;
    localtime_r(&t, &tm);
    strftime(stamp, sizeof stamp, "%Y-%m-%d %H:%M:%S", &tm);
    int n = snprintf(line, sizeof line, "%s ytaudio: %s\n", stamp, msg);
    if (n < 0) return;
    if ((size_t)n >= sizeof line) n = (int)sizeof line - 1;
    if (write(2, line, (size_t)n) < 0) { /* nowhere left to say so */ }
    if (log_fd >= 0 && write(log_fd, line, (size_t)n) < 0) { /* the same */ }
}

/* Before anything that might take the head unit down with it: the line has to be on the disk by then. */
static void note_sync(void) {
    if (log_fd >= 0) fsync(log_fd);
    fsync(2);
}

static void say(const char *fmt, ...) {
    if (status_fd < 0) return;
    char b[700];
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(b, sizeof b, fmt, ap);
    va_end(ap);
    if (n > 0 && write(status_fd, b, (size_t)n < sizeof b ? (size_t)n : sizeof b - 1) < 0) { /* the player has gone */ }
}

static void on_alarm(int s) {
    (void)s;
    static const char m[] = "ytaudio: the sound device did not answer in time\n";
    static const char l[] = "err the sound device did not answer\n";
    if (write(2, m, sizeof m - 1) < 0) { /* nowhere to say it */ }
    if (log_fd >= 0 && write(log_fd, m, sizeof m - 1) < 0) { /* the same */ }
    if (status_fd >= 0 && write(status_fd, l, sizeof l - 1) < 0) { /* the same */ }
    _exit(5);
}

static const char *alsa_load(void) {
    static const char *const names[] = { "libasound.so.2", "/usr/lib/libasound.so.2", "/usr/lib/x86_64-linux-gnu/libasound.so.2",
                                         "/lib/libasound.so.2", NULL };
    static char why[400];
    const char *forced = getenv("YTAUDIO_ALSA_LIB");
    void *lib = NULL;
    if (forced) {
        lib = dlopen(forced, RTLD_NOW | RTLD_GLOBAL);
    } else {
        for (int i = 0; names[i] && !lib; i++) lib = dlopen(names[i], RTLD_NOW | RTLD_GLOBAL);
    }
    if (!lib) {
        const char *e = dlerror();
        snprintf(why, sizeof why, "no libasound on this unit: %s", e ? e : "not found");
        return why;
    }
    const struct { const char *name; void **slot; int needed; } syms[] = {
        { "snd_pcm_open", (void **)&a.pcm_open, 1 }, { "snd_pcm_close", (void **)&a.pcm_close, 1 },
        { "snd_pcm_nonblock", (void **)&a.pcm_nonblock, 1 }, { "snd_pcm_set_params", (void **)&a.pcm_set_params, 1 },
        { "snd_pcm_get_params", (void **)&a.pcm_get_params, 0 }, { "snd_pcm_writei", (void **)&a.pcm_writei, 1 },
        { "snd_pcm_recover", (void **)&a.pcm_recover, 1 }, { "snd_pcm_drop", (void **)&a.pcm_drop, 1 },
        { "snd_pcm_drain", (void **)&a.pcm_drain, 1 }, { "snd_pcm_delay", (void **)&a.pcm_delay, 0 },
        { "snd_strerror", (void **)&a.error_text, 1 }, { "snd_device_name_hint", (void **)&a.hint, 0 },
        { "snd_device_name_get_hint", (void **)&a.hint_get, 0 }, { "snd_device_name_free_hint", (void **)&a.hint_free, 0 },
    };
    for (size_t i = 0; i < sizeof syms / sizeof syms[0]; i++) {
        *syms[i].slot = dlsym(lib, syms[i].name);
        if (!*syms[i].slot && syms[i].needed) {
            snprintf(why, sizeof why, "this libasound has no %s", syms[i].name);
            return why;
        }
    }
    return NULL;
}

/* ---- which devices ---- */

typedef struct {
    char name[NAME_MAX_LEN];
    int score;
} cand_t;

static cand_t cands[MAX_CANDS];
static int n_cands;

static void cand_add(const char *name) {
    if (strlen(name) >= NAME_MAX_LEN || n_cands == MAX_CANDS) return;
    for (int i = 0; i < n_cands; i++) if (!strcmp(cands[i].name, name)) return;
    snprintf(cands[n_cands].name, NAME_MAX_LEN, "%s", name);
    cands[n_cands].score = audio_device_score(name);
    n_cands++;
}

static void cands_from_dir(const char *dir) {
    DIR *d = opendir(dir);
    if (!d) return;
    struct dirent *e;
    char pcm[NAME_MAX_LEN];
    while ((e = readdir(d))) if (audio_file_to_pcm(e->d_name, pcm, sizeof pcm)) cand_add(pcm);
    closedir(d);
}

static void cands_from_config(void) {
    void **hints = NULL;
    if (!a.hint || !a.hint_get || !a.hint_free || a.hint(-1, "pcm", &hints) < 0 || !hints) return;
    for (void **h = hints; *h; h++) {
        char *name = a.hint_get(*h, "NAME"), *io = a.hint_get(*h, "IOID");
        if (name && !(io && !strcmp(io, "Input"))) cand_add(name);
        free(name);
        free(io);
    }
    a.hint_free(hints);
}

static int cand_cmp(const void *x, const void *y) {
    const cand_t *p = x, *q = y;
    return p->score != q->score ? q->score - p->score : strcmp(p->name, q->name);
}

/* The plugin's files first: they name devices that exist right now. */
static void cands_find(void) {
    const char *run = getenv("YTAUDIO_RUN"), *shm = getenv("YTAUDIO_SHM");
    n_cands = 0;
    cands_from_dir(run ? run : "/run/smartx");
    cands_from_dir(shm ? shm : "/dev/shm");
    cands_from_config();
    qsort(cands, (size_t)n_cands, sizeof cands[0], cand_cmp);
}

static const char *saved_path(void) {
    const char *p = getenv("YTAUDIO_SAVED");
    return p ? p : DEFAULT_SAVED;
}

/* The device someone heard and saved, or "". */
static void saved_read(char *out, size_t cap) {
    out[0] = 0;
    FILE *f = fopen(saved_path(), "r");
    if (!f) return;
    if (fgets(out, (int)cap, f)) out[strcspn(out, "\r\n")] = 0;
    fclose(f);
    if (!strcmp(out, "auto")) out[0] = 0;
}

/* ---- Intel's lock files ----
 *
 * The plugin opens /run/smartx/<device>_p.lock for writing before anything else, and makes it if it is not there. It never removes
 * it, and hands back open()'s -1 as if that were an error code, which reads as "Operation not permitted". So once a program has
 * used a device, that program's file, 0640 by the usual umask, keeps out anyone else who is not root. The player meets this on the
 * device CarPlay uses, and asks its root half. A file made here would do the same to the car's own programs until the next
 * restart, so it is opened up at once, in case this process dies holding it, and removed when the device closes.
 */

static char made_lock[320];

static int intel_device(const char *name) {
    return !strncmp(name, "smartx:", 7) || !strncmp(name, "avb:", 4);
}

static int lock_path(const char *name, char *out, size_t cap) {
    char file[NAME_MAX_LEN + 16];
    const char *run = getenv("YTAUDIO_RUN");
    if (!audio_lock_file(name, file, sizeof file)) return 0;
    int n = snprintf(out, cap, "%s/%s", run ? run : "/run/smartx", file);
    return n > 0 && (size_t)n < cap;
}

/* Which program last opened this device, from the lock file: "" if that cannot be told. Only with the device closed here, since
 * closing any descriptor of a file ends this process's POSIX locks on it. */
static void lock_holder(const char *path, char *out, size_t cap) {
    pid_t pid = 0;
    char proc[64], comm[32] = "";
    out[0] = 0;
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd < 0) return;
    ssize_t got = read(fd, &pid, sizeof pid);
    close(fd);
    if (got != (ssize_t)sizeof pid || pid <= 0) return;
    snprintf(proc, sizeof proc, "/proc/%d/comm", (int)pid);
    FILE *f = fopen(proc, "r");
    if (f) {
        if (fgets(comm, sizeof comm, f)) comm[strcspn(comm, "\n")] = 0;
        fclose(f);
    }
    snprintf(out, cap, "%s pid %d", comm[0] ? comm : "gone,", (int)pid);
}

static void lock_prepare(const char *name) {
    char path[sizeof made_lock], holder[64];
    struct stat st;
    made_lock[0] = 0;
    if (!lock_path(name, path, sizeof path)) return;
    if (stat(path, &st) < 0) {
        snprintf(made_lock, sizeof made_lock, "%s", path);
        note("%s has no lock file yet", name);
        return;
    }
    if (access(path, R_OK | W_OK) < 0 && locks_fd >= 0) {
        char answer[200];
        ssize_t got = write(locks_fd, name, strlen(name)) < 0 ? -1 : read(locks_fd, answer, sizeof answer - 1);
        if (got >= 0) answer[got] = 0;
        note("its lock file, from root: %s", got >= 0 ? answer : strerror(errno));
    }
    lock_holder(path, holder, sizeof holder);
    if (stat(path, &st) == 0) {
        note("%s lock file: owner %u:%u, mode %04o, last opened by %s", name, (unsigned)st.st_uid, (unsigned)st.st_gid,
             (unsigned)(st.st_mode & 07777), holder[0] ? holder : "nobody that can be told");
    }
}

static void lock_opened(void) {
    if (made_lock[0] && chmod(made_lock, 0666) < 0 && errno != ENOENT) note("chmod %s: %s", made_lock, strerror(errno));
}

static void lock_leave(void) {
    if (made_lock[0] && unlink(made_lock) < 0 && errno != ENOENT) note("unlink %s: %s", made_lock, strerror(errno));
    made_lock[0] = 0;
}

/* ---- one device, open ---- */

static snd_pcm_t *try_name(const char *name, char *why, size_t cap) {
    snd_pcm_t *pcm = NULL;
    alarm(ANSWER_S);
    lock_prepare(name);
    note("opening %s", name);
    note_sync();
    int r = a.pcm_open(&pcm, name, STREAM_PLAYBACK, OPEN_NONBLOCK);
    lock_opened();
    if (r < 0) {
        alarm(0);
        lock_leave();
        note("open failed: %s: %s", name, a.error_text(r));
        char path[sizeof made_lock], holder[64] = "";
        if (r == -EPERM && intel_device(name)) {
            snprintf(why, cap, "%s: its lock file is another program's, and could not be opened up", name);
        } else if (r == -EBUSY && lock_path(name, path, sizeof path) && (lock_holder(path, holder, sizeof holder), holder[0])) {
            snprintf(why, cap, "%s is busy: in use by %s", name, holder);
        } else {
            snprintf(why, cap, "%s: %s", name, a.error_text(r));
        }
        return NULL;
    }
    a.pcm_nonblock(pcm, 0);
    r = a.pcm_set_params(pcm, FORMAT_S16_LE, ACCESS_RW_INTERLEAVED, 2, RATE, 1, LATENCY_US);
    if (r < 0) {
        snprintf(why, cap, "%s: its format: %s", name, a.error_text(r));
        note("set_params failed: %s", why);
        a.pcm_close(pcm);
        alarm(0);
        lock_leave();
        return NULL;
    }
    alarm(0);
    /* so a device that takes nothing can be told from one that takes a moment, and commands still get through meanwhile */
    a.pcm_nonblock(pcm, 1);
    return pcm;
}

static void dev_end(snd_pcm_t *pcm, int drain) {
    alarm(ANSWER_S);
    a.pcm_nonblock(pcm, 0);
    if (drain) a.pcm_drain(pcm);
    else a.pcm_drop(pcm);
    a.pcm_close(pcm);
    alarm(0);
    lock_leave();
    note("closed");
}

static void dev_close(snd_pcm_t *pcm) { dev_end(pcm, 0); }

static void wait_full(void) {
    struct timespec t = { 0, FULL_WAIT_MS * 1000000L };
    nanosleep(&t, NULL);
}

/* What the device took now, 0 if it has no room or was catching up, or below 0 if it is finished. */
static long dev_write(snd_pcm_t *pcm, const void *p, size_t frames, unsigned *under) {
    long w = a.pcm_writei(pcm, p, frames);
    if (w >= 0) return w;
    if (w == -EAGAIN) return 0;
    (*under)++;
    int rr = a.pcm_recover(pcm, (int)w, 1);
    return rr < 0 ? rr : 0;
}

/* Whether anything in the car reads this device. One of Intel's with nothing connected opens and takes samples until its buffer is
 * full, then waits for ever, and no error ever says so. So silence goes in until more has gone in than it can hold, which can
 * only happen if something has taken some out. A device that passes has a little silence to play first: under a tenth of a second. */
static int dev_is_read(snd_pcm_t *pcm, unsigned long buffer, unsigned long period, char *why, size_t cap) {
    static const int16_t quiet[CHUNK_FRAMES * 2];
    unsigned long want = (buffer ? buffer : RATE / 5) + (period ? period : CHUNK_FRAMES), went = 0;
    unsigned under = 0;
    double last = mono();
    while (went < want) {
        alarm(ANSWER_S);
        size_t n = want - went < CHUNK_FRAMES ? want - went : CHUNK_FRAMES;
        long w = dev_write(pcm, quiet, n, &under);
        if (w < 0) {
            alarm(0);
            snprintf(why, cap, "writing: %s", a.error_text((int)w));
            return 0;
        }
        if (w > 0) {
            went += (unsigned long)w;
            last = mono();
        } else if (mono() - last > STALL_S) {
            alarm(0);
            snprintf(why, cap, "nothing in the car reads it. Select that source and pause its music");
            return 0;
        } else {
            wait_full();
        }
    }
    alarm(0);
    return 1;
}

/* As it is, then through ALSA's converter: a device may take only its own rate or channels. Not Intel's plugin: on a car it has
 * refused the converter on every device that refused the format itself. */
static snd_pcm_t *dev_open(const char *name, char *why, size_t cap) {
    snd_pcm_t *pcm = try_name(name, why, cap);
    if (!pcm && !intel_device(name) && !strstr(why, "busy") && !strstr(why, "Busy") && strncmp(name, "plug", 4)) {
        char plug[NAME_MAX_LEN + 16], why2[300];
        snprintf(plug, sizeof plug, "plug:'%.127s'", name);
        pcm = try_name(plug, why2, sizeof why2);
    }
    if (!pcm) return NULL;
    unsigned long buffer = 0, period = 0;
    if (a.pcm_get_params) a.pcm_get_params(pcm, &buffer, &period);
    note("open: %s, 48 kHz stereo, buffer %lu frames, period %lu", name, buffer, period);
    if (!intel_device(name)) return pcm;
    char what[120];
    if (!dev_is_read(pcm, buffer, period, what, sizeof what)) {
        snprintf(why, cap, "%s: %s", name, what);
        note("%s", why);
        dev_close(pcm);
        return NULL;
    }
    note("%s is being read", name);
    return pcm;
}

/* What to open when told auto: the saved device, or else the likeliest that opens. */
static snd_pcm_t *dev_choose(const char *want, char *used, size_t used_cap, char *why, size_t cap) {
    char saved[NAME_MAX_LEN];
    snd_pcm_t *pcm;
    if (strcmp(want, "auto")) {
        snprintf(used, used_cap, "%s", want);
        return dev_open(want, why, cap);
    }
    saved_read(saved, sizeof saved);
    if (saved[0]) {
        snprintf(used, used_cap, "%s", saved);
        return dev_open(saved, why, cap);
    }
    cands_find();
    int tried = 0;
    for (int i = 0; i < n_cands && cands[i].score >= AUDIO_SCORE_LIKELY; i++) {
        char other[300];
        tried++;
        say("trying %s\n", cands[i].name);
        /* what the page says is why the likeliest one failed: that is the one to do something about */
        pcm = tried == 1 ? dev_open(cands[i].name, why, cap) : dev_open(cands[i].name, other, sizeof other);
        if (pcm) {
            snprintf(used, used_cap, "%.127s", cands[i].name);
            return pcm;
        }
    }
    if (!tried) snprintf(why, cap, "no sound device looks like the media path (%d others): run ytaudio scan", n_cands);
    return NULL;
}

/* ---- playing for the player ---- */

static double gain_of(int db) { return pow(10.0, (double)db / 20.0); }

static void scale(uint8_t *p, size_t frames, double gain, unsigned *ramp) {
    int16_t *s = (int16_t *)(void *)p;
    for (size_t i = 0; i < frames; i++) {
        double g = gain;
        if (*ramp < RAMP_FRAMES) {
            g *= (double)*ramp / RAMP_FRAMES;
            (*ramp)++;
        }
        s[i * 2] = (int16_t)((double)s[i * 2] * g);
        s[i * 2 + 1] = (int16_t)((double)s[i * 2 + 1] * g);
    }
}

static int cmd_play(const char *want, int db) {
    enum { PREFILL, READY, RUNNING, PAUSED } st = PREFILL;
    static uint8_t buf[(PREFILL_FRAMES + CHUNK_FRAMES) * FRAME_BYTES];
    char cmdline[128], used[NAME_MAX_LEN + 16] = "", why[300] = "";
    size_t cmd_len = 0, start = 0, have = 0, gained = 0;
    uint64_t written = 0, skip = 0;
    unsigned under = 0, ramp = 0;
    double gain = gain_of(db), next_report = 0, last_taken = 0;
    int eof = 0, go_early = 0, full = 0;
    snd_pcm_t *pcm = NULL;

    status_fd = 4;
    fcntl(0, F_SETFL, fcntl(0, F_GETFL) | O_NONBLOCK);
    fcntl(3, F_SETFL, fcntl(3, F_GETFL) | O_NONBLOCK);
    const char *bad = alsa_load();
    if (bad) {
        note("%s", bad);
        say("err %s\n", bad);
        return 3;
    }

    for (;;) {
        int want_data = !eof && (st == PREFILL || (st == RUNNING && have < FRAME_BYTES));
        struct pollfd p[2] = { { .fd = 3, .events = POLLIN }, { .fd = want_data ? 0 : -1, .events = POLLIN } };
        int writable = st == RUNNING && pcm && have >= FRAME_BYTES && !skip;
        if (pcm) alarm(ANSWER_S);       /* the plugin's write or delay may hang all the same */
        int r = poll(p, 2, !writable ? 200 : full ? FULL_WAIT_MS : 0);
        if (r < 0 && errno != EINTR) return 4;

        if (p[0].revents) {
            ssize_t got = read(3, cmdline + cmd_len, sizeof cmdline - 1 - cmd_len);
            if (got == 0 || (got < 0 && errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR)) {
                if (pcm) dev_close(pcm);
                return 0;           /* the player has gone */
            }
            if (got > 0) cmd_len += (size_t)got;
            char *nl;
            while ((nl = memchr(cmdline, '\n', cmd_len))) {
                *nl = 0;
                if (!strncmp(cmdline, "go", 2)) {
                    skip += strtoull(cmdline + 2, NULL, 10);
                    if (st == READY) st = RUNNING;
                    else if (st == PREFILL) go_early = 1;
                } else if (!strcmp(cmdline, "pause")) {
                    if (pcm) { dev_close(pcm); pcm = NULL; }
                    if (st == RUNNING) st = PAUSED;
                } else if (!strcmp(cmdline, "resume")) {
                    if (st == PAUSED) st = RUNNING;
                } else if (!strncmp(cmdline, "gain ", 5)) {
                    gain = gain_of(atoi(cmdline + 5));
                } else if (!strncmp(cmdline, "skip ", 5)) {
                    skip += strtoull(cmdline + 5, NULL, 10);
                }
                size_t used_bytes = (size_t)(nl + 1 - cmdline);
                memmove(cmdline, nl + 1, cmd_len - used_bytes);
                cmd_len -= used_bytes;
            }
            if (cmd_len == sizeof cmdline - 1) cmd_len = 0;
        }

        if (want_data && (p[1].revents & (POLLIN | POLLHUP | POLLERR))) {
            size_t room = sizeof buf - start - have;
            if (st == RUNNING && room > CHUNK_FRAMES * FRAME_BYTES) room = CHUNK_FRAMES * FRAME_BYTES;
            ssize_t got = read(0, buf + start + have, room);
            if (got == 0) eof = 1;
            else if (got > 0) have += (size_t)got;
            else if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) eof = 1;
        }

        if (st == PREFILL && (have >= PREFILL_FRAMES * FRAME_BYTES || eof)) {
            if (!have) {
                say("eof\n");
                return 0;
            }
            st = go_early ? RUNNING : READY;
            say("ready\n");
        }

        if (st != RUNNING) continue;

        if (skip && have >= FRAME_BYTES) {
            size_t n = have / FRAME_BYTES;
            if (n > skip) n = (size_t)skip;
            start += n * FRAME_BYTES;
            have -= n * FRAME_BYTES;
            gained = gained > n * FRAME_BYTES ? gained - n * FRAME_BYTES : 0;
            written += n;
            skip -= n;
        }
        if (!pcm && !skip) {
            pcm = dev_choose(want, used, sizeof used, why, sizeof why);
            if (!pcm) {
                say("err %s\n", why);
                return 3;
            }
            ramp = 0;
            full = 0;
            last_taken = mono();
            say("running %s\n", used);
        }
        if (pcm && have >= FRAME_BYTES && !skip) {
            size_t frames = have / FRAME_BYTES;
            if (frames > CHUNK_FRAMES) frames = CHUNK_FRAMES;
            if (gained < frames * FRAME_BYTES) {
                scale(buf + start + gained, (frames * FRAME_BYTES - gained) / FRAME_BYTES, gain, &ramp);
                gained = frames * FRAME_BYTES;
            }
            long w = dev_write(pcm, buf + start, frames, &under);
            if (w < 0) {
                snprintf(why, sizeof why, "%s: writing: %s", used, a.error_text((int)w));
                note("%s", why);
                say("err %s\n", why);
                dev_close(pcm);
                return 4;
            }
            full = w == 0;
            if (full && mono() - last_taken > STALL_S) {
                snprintf(why, sizeof why, "%s stopped taking sound: nothing in the car reads it now", used);
                note("%s", why);
                say("err %s\n", why);
                dev_close(pcm);
                return 4;
            }
            if (w > 0) {
                last_taken = mono();
                start += (size_t)w * FRAME_BYTES;
                have -= (size_t)w * FRAME_BYTES;
                gained -= (size_t)w * FRAME_BYTES;
                written += (uint64_t)w;
            }
        }
        if (have < FRAME_BYTES) {           /* what is left of a frame goes to the front, and the next read follows it */
            if (have) memmove(buf, buf + start, have);
            start = 0;
            if (gained > have) gained = have;
        }
        if (eof && have < FRAME_BYTES) {
            if (pcm) dev_end(pcm, 1);
            note("the stream ended after %llu frames, %u underruns", (unsigned long long)written, under);
            say("eof\n");
            return 0;
        }
        double now = mono();
        if (pcm && now >= next_report) {
            /* over a second in the device is no answer to steer a picture by */
            long delay = 0;
            if (!a.pcm_delay || a.pcm_delay(pcm, &delay) < 0 || delay < 0 || delay > RATE) delay = 0;
            say("pos %llu %ld %u\n", (unsigned long long)written, delay, under);
            next_report = now + REPORT_S;
        }
    }
}

/* ---- by hand, over SSH ---- */

static int tone_on(const char *device, double seconds, double db, double hz) {
    char why[300] = "";
    snd_pcm_t *pcm = dev_open(device, why, sizeof why);
    if (!pcm) {
        printf("{\"device\":\"%s\",\"ok\":false,\"error\":\"%s\"}\n", device, why);
        return 3;
    }
    double gain = gain_of((int)db), total = seconds * RATE, phase = 0, step = 2 * M_PI * hz / RATE;
    double fade = TONE_FADE_S * RATE;
    int16_t block[CHUNK_FRAMES * 2];
    uint64_t done = 0;
    unsigned under = 0;
    double last = mono();
    /* the whole play too: a device that stops answering halfway must not hold the shell */
    alarm((unsigned)seconds + ANSWER_S);
    note("tone: %s, %.0f s, %.0f dB, %.0f Hz", device, seconds, db, hz);
    note_sync();
    while ((double)done < total) {
        size_t n = CHUNK_FRAMES;
        if ((double)(done + n) > total) n = (size_t)(total - (double)done);
        for (size_t i = 0; i < n; i++) {
            double t = (double)done + (double)i, env = 1;
            if (t < fade) env = t / fade;
            else if (t > total - fade) env = (total - t) / fade;
            int16_t v = (int16_t)(32767.0 * gain * env * sin(phase));
            block[i * 2] = block[i * 2 + 1] = v;
            phase += step;
        }
        size_t off = 0;
        while (off < n) {
            long w = dev_write(pcm, block + off * 2, n - off, &under);
            if (w < 0) {
                note("tone: writing failed: %s", a.error_text((int)w));
                printf("{\"device\":\"%s\",\"ok\":false,\"frames\":%llu,\"error\":\"writing: %s\"}\n", device,
                       (unsigned long long)done, a.error_text((int)w));
                dev_close(pcm);
                return 4;
            }
            if (w > 0) {
                off += (size_t)w;
                last = mono();
            } else if (mono() - last > STALL_S) {
                note("tone: %s stopped taking sound", device);
                printf("{\"device\":\"%s\",\"ok\":false,\"frames\":%llu,\"error\":\"it stopped taking sound: nothing in the car reads it now\"}\n",
                       device, (unsigned long long)done);
                dev_close(pcm);
                return 4;
            } else {
                wait_full();
            }
        }
        done += n;
    }
    dev_end(pcm, 1);
    note("tone: done, %llu frames, %u underruns", (unsigned long long)done, under);
    printf("{\"device\":\"%s\",\"ok\":true,\"frames\":%llu,\"underruns\":%u}\n", device, (unsigned long long)done, under);
    return 0;
}

static int cmd_tone(const char *device, double seconds, double db, double hz, int force) {
    if (!device) {
        fprintf(stderr, "tone: name a device with --device; ytaudio list shows them\n");
        return 2;
    }
    if (audio_device_score(device) == AUDIO_SCORE_NEVER && !force) {
        fprintf(stderr, "tone: %s looks like it carries calls or warnings, or is no output. --force if you are sure\n", device);
        return 2;
    }
    const char *bad = alsa_load();
    if (bad) {
        note("%s", bad);
        printf("{\"ok\":false,\"error\":\"%s\"}\n", bad);
        return 3;
    }
    signal(SIGALRM, on_alarm);
    return tone_on(device, seconds, db, hz);
}

static const char *class_word(int score) {
    return score >= AUDIO_SCORE_LIKELY ? "try  " : score > AUDIO_SCORE_NEVER ? "maybe" : "leave";
}

static int cmd_list(void) {
    char saved[NAME_MAX_LEN];
    const char *bad = alsa_load();
    if (bad) {
        printf("%s\nOnly the plugin's files can be looked at.\n", bad);
        memset(&a, 0, sizeof a);
    }
    cands_find();
    for (int i = 0; i < n_cands; i++) printf("%s  %s\n", class_word(cands[i].score), cands[i].name);
    if (!n_cands) printf("no sound device found\n");
    saved_read(saved, sizeof saved);
    printf("saved: %s\n", saved[0] ? saved : "auto");
    return 0;
}

static int cmd_scan(double seconds, double db, double hz) {
    const char *bad = alsa_load();
    if (bad) {
        note("%s", bad);
        printf("%s\n", bad);
        return 3;
    }
    cands_find();
    int tried = 0;
    for (int i = 0; i < n_cands; i++) {
        if (cands[i].score == AUDIO_SCORE_NEVER) {
            printf("leaving alone: %s\n", cands[i].name);
            continue;
        }
        tried++;
        printf("--- %s: listen for %.0f s\n", cands[i].name, seconds);
        fflush(stdout);
        /* each in a process of its own: one device that crashes the plugin does not end the scan */
        pid_t pid = fork();
        if (pid == 0) {
            signal(SIGALRM, on_alarm);
            int rc = tone_on(cands[i].name, seconds, db, hz);
            fflush(stdout);
            _exit(rc);
        }
        int status = 0;
        if (pid < 0 || waitpid(pid, &status, 0) < 0) continue;
        if (WIFSIGNALED(status)) {
            note("%s crashed the plugin: signal %d", cands[i].name, WTERMSIG(status));
            printf("{\"device\":\"%s\",\"ok\":false,\"error\":\"it crashed: signal %d\"}\n", cands[i].name, WTERMSIG(status));
        }
        sleep(1);
    }
    if (!tried) printf("nothing to try\n");
    else printf("Which one did you hear? Keep it with: ytaudio save <name>\n");
    return 0;
}

static int cmd_save(const char *name) {
    if (!name) return 2;
    FILE *f = fopen(saved_path(), "w");
    if (!f) {
        fprintf(stderr, "save: %s: %s\n", saved_path(), strerror(errno));
        return 1;
    }
    fprintf(f, "%s\n", name);
    fclose(f);
    if (chmod(saved_path(), 0644) < 0) fprintf(stderr, "save: chmod: %s\n", strerror(errno));
    note("saved device %s", name);
    printf("saved: %s\n", name);
    return 0;
}

static void log_open(void) {
    const char *path = getenv("YTAUDIO_LOG");
    if (!path) path = DEFAULT_LOG;
    struct stat st;
    int flags = O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC;
    if (stat(path, &st) == 0 && st.st_size > LOG_MAX) flags |= O_TRUNC;
    log_fd = open(path, flags, 0644);
}

static int usage(void) {
    fprintf(stderr, "usage: ytaudio list\n"
                    "       ytaudio tone --device D [--seconds 10] [--db -30] [--hz 440] [--force]\n"
                    "       ytaudio scan [--seconds 3] [--db -30] [--hz 440]\n"
                    "       ytaudio save D|auto\n"
                    "       ytaudio play --device D|auto [--db -20]\n");
    return 2;
}

int main(int argc, char **argv) {
    if (argc < 2) return usage();
    const char *cmd = argv[1], *device = NULL;
    double seconds = -1, db = -30, hz = 440;
    int force = 0;
    int i = 2;
    if (!strcmp(cmd, "save")) {
        if (argc != 3) return usage();
        log_open();
        return cmd_save(argv[2]);
    }
    for (; i < argc; i++) {
        const char *o = argv[i], *v = i + 1 < argc ? argv[i + 1] : NULL;
        if (!strcmp(o, "--force")) { force = 1; continue; }
        if (!v) return usage();
        if (!strcmp(o, "--device")) device = v;
        else if (!strcmp(o, "--seconds")) seconds = atof(v);
        else if (!strcmp(o, "--db")) db = atof(v);
        else if (!strcmp(o, "--hz")) hz = atof(v);
        else if (!strcmp(o, "--locks")) locks_fd = atoi(v);
        else return usage();
        i++;
    }
    if (db > 0 || db < -90) {
        fprintf(stderr, "--db: from -90 to 0\n");
        return 2;
    }
    signal(SIGPIPE, SIG_IGN);
    if (!strcmp(cmd, "play")) {
        signal(SIGALRM, on_alarm);
        return cmd_play(device ? device : "auto", (int)db);
    }
    setvbuf(stdout, NULL, _IOLBF, 0);
    log_open();
    if (!strcmp(cmd, "list")) return cmd_list();
    if (!strcmp(cmd, "tone")) return cmd_tone(device, seconds > 0 ? seconds : 10, db, hz, force);
    if (!strcmp(cmd, "scan")) return cmd_scan(seconds > 0 ? seconds : 3, db, hz);
    return usage();
}
