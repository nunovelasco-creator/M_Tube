/*
 * ytplay: turns a YouTube link into the I420 frame file mgu-render reads. See ../README.md.
 *
 * One thread and one poll loop: the control socket's clients, the ffmpeg child's frames, the resolver children. ffmpeg
 * decodes to a pipe at a constant frame rate, so a frame's time is its index / fps; frames wait in a small queue and go
 * into the frame file when due. A frame that is late when the next one is due too is dropped.
 *
 * Started as root it opens what needs root (the frame file, the socket, its private resolv.conf in a mount namespace of
 * its own), then drops to --uid for good. The uplink lets that uid out; ffmpeg and the resolver inherit it.
 *
 * Sound, when asked for, is a second ffmpeg piped into ytaudio, which owns the device: what fails there costs the sound and
 * leaves the picture alone. The video follows the sound's clock.
 *
 * The logs go online only while the driver has asked for that: logship.py, a child that reads the log folder and nothing else.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <dirent.h>
#include <grp.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#ifdef __linux__
#include <sched.h>
#include <sys/mount.h>
#include <sys/prctl.h>
#endif

#include "ring.h"
#include "util.h"

#define QUEUE_FRAMES 12         /* decoded frames held ahead of the screen */
#define START_FRAMES 3          /* frames in the queue before the clock starts */
#define STALL_S 1.0             /* no frame for this long past its time: stalled, and the clock waits */
#define RETRY_S 3.0             /* between ffmpeg starts after it ended early */
#define RERESOLVE_FAILS 3       /* failed starts in a row before the link is resolved again (its URL may have expired) */
#define MAX_FAILS 100           /* about 5 minutes of retries, then an error */
#define MAX_USABLE_WAIT_S 60.0  /* a stream "usable from" further ahead than this is not believed */
#define END_SLACK_S 1.5         /* an ffmpeg that ends this close to the duration has played it all */
#define MAX_CLIENTS 8
#define MAX_JOBS 2
#define JOB_TIMEOUT_S 40.0
#define RESOLVE_TIMEOUT_S 150.0 /* a play: yt-dlp, and when YouTube refuses it, fetching the video cookies and asking again */
#define JOB_OUT_MAX (512 * 1024)
#define CLIENT_OUT_MAX (2 * 1024 * 1024)
#define LEASE_POLL_S 5.0
#define URL_MAX 8192
#define TEXT_MAX 512
#define MAX_ARGS 48
#define LOG_MAX (1024 * 1024)   /* then the log moves to .1: two files at most */
#define STATS_S 30.0

#define AU_RATE 48000
#define AU_WAIT_S 4.0           /* how long the picture waits for the sound at a start */
#define AU_HANG_S 12.0          /* no word from ytaudio for this long while it plays: it is stuck */
#define AU_END_S 12.0           /* told to leave, it closes the device: past its own time limit for that, it is stuck */
#define AU_SYNC_JUMP_S 0.25     /* further apart than this is corrected at once, closer ones a little at a time */
#define AU_SYNC_SHARE 0.2
#define AU_MAX_FAILS 4
#define AU_GOOD_FRAMES (AU_RATE * 5)

#define LOGS_MAX_S (24 * 3600.0)    /* the longest one press of the app's Send logs online lasts */
#define LOGS_RETRY_S 30.0           /* between starts of a sender that ended */
#define APP_LOG_MAX (256 * 1024)    /* then what the app hands over moves to .1: two files at most */

#define THUMB_W 320             /* resolve.py's: a file of any other size is not a thumbnail of its */
#define THUMB_H 180

#ifndef YTPLAY_VERSION
#define YTPLAY_VERSION "dev"
#endif

static struct {
    const char *ctl, *ring, *ffmpeg, *resolver, *lease, *resolv, *cache, *state, *sock_group, *ca_file, *log_dir, *audio_helper, *log_shipper;
    uid_t uid;
    gid_t gid;
    int drop, allow_file, boot_wait;
} cfg = { .ctl = "/run/drake1804-ytplay/ctl.sock", .ring = "/dev/shm/mgu-video-yt", .sock_group = "tm_oap_app" };

static int locks_fd = -1;       /* to the half that stays root: see locks_start */

static double now_s(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (double)t.tv_sec + (double)t.tv_nsec / 1e9;
}

/* ---- the log: the journal may not outlive a restart of the unit, so it also goes to a file under /var/opt ---- */

static int log_fd = -1;
static char log_path[512];

static void log_open(void) {
    if (!cfg.log_dir) return;
    snprintf(log_path, sizeof log_path, "%s/ytplay.log", cfg.log_dir);
    log_fd = open(log_path, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644);
    if (log_fd < 0) fprintf(stderr, "ytplay: %s: %s\n", log_path, strerror(errno));
}

static void log_rotate(void) {
    struct stat st;
    if (log_fd < 0 || fstat(log_fd, &st) < 0 || st.st_size < LOG_MAX) return;
    char old[sizeof log_path + 4];
    snprintf(old, sizeof old, "%s.1", log_path);
    close(log_fd);
    log_fd = -1;
    (void)rename(log_path, old);
    log_open();
}

static void log_line(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static void log_line(const char *fmt, ...) {
    char msg[1024], stamp[32], line[1100];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(msg, sizeof msg, fmt, ap);
    va_end(ap);
    fprintf(stderr, "ytplay: %s\n", msg);
    if (log_fd < 0) return;
    time_t t = time(NULL);
    struct tm tm;
    localtime_r(&t, &tm);
    strftime(stamp, sizeof stamp, "%Y-%m-%d %H:%M:%S", &tm);
    int n = snprintf(line, sizeof line, "%s ytplay: %s\n", stamp, msg);
    if (n > 0 && write(log_fd, line, (size_t)n < sizeof line ? (size_t)n : sizeof line - 1) < 0) { /* a full disk: the journal has it */ }
    log_rotate();
}
#define LOG(...) log_line(__VA_ARGS__)

/* A child's errors go where the player's go. */
static void child_stderr(void) {
    if (log_fd >= 0) dup2(log_fd, 2);
}

static void set_nonblock_cloexec(int fd) {
    int fl = fcntl(fd, F_GETFL);
    if (fl >= 0) fcntl(fd, F_SETFL, fl | O_NONBLOCK);
    fcntl(fd, F_SETFD, FD_CLOEXEC);
}

/* ---- clients ---- */

typedef struct client {
    int fd;
    char in[URL_MAX + 256];
    size_t in_len;
    char *out;
    size_t out_len, out_cap;
    int busy;                   /* a deferred reply is on its way: further commands wait, so replies stay in order */
    int closing;
    struct client *next;
} client_t;

static client_t *clients;
static int n_clients;

static void client_flush(client_t *c) {
    while (c->out_len) {
        ssize_t w = send(c->fd, c->out, c->out_len, 0);
        if (w < 0) {
            if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) c->closing = 1;
            return;
        }
        memmove(c->out, c->out + w, c->out_len - (size_t)w);
        c->out_len -= (size_t)w;
    }
}

static void client_send_raw(client_t *c, const char *s, size_t n) {
    if (c->out_len + n + 1 > CLIENT_OUT_MAX) { c->closing = 1; return; }
    if (c->out_len + n + 1 > c->out_cap) {
        size_t cap = c->out_cap ? c->out_cap : 4096;
        while (cap < c->out_len + n + 1) cap *= 2;
        char *p = realloc(c->out, cap);
        if (!p) { c->closing = 1; return; }
        c->out = p;
        c->out_cap = cap;
    }
    memcpy(c->out + c->out_len, s, n);
    c->out_len += n;
    client_flush(c);
}

/* A thumbnail the resolver has fetched already. The file is all there is to it, and starting Python to read it costs the Atom far more
   than the file does. Its time is set, as
   resolve.py does, so that it is not the first to go when the cache is full. 1 answered, 0 it is the resolver's. id: is_video_id's. */
static int thumb_from_cache(client_t *c, const char *id) {
    if (!cfg.cache) return 0;
    char path[1024];
    if (snprintf(path, sizeof path, "%s/%s.rgba", cfg.cache, id) >= (int)sizeof path) return 0;
    int fd = open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) return 0;
    const size_t size = THUMB_W * THUMB_H * 4;
    int answered = 0;
    struct stat st;
    unsigned char *pixels = NULL;
    char *line = NULL;
    if (fstat(fd, &st) == 0 && S_ISREG(st.st_mode) && (size_t)st.st_size == size && (pixels = malloc(size)) && (line = malloc(size / 3 * 4 + 256))) {
        size_t got = 0;
        while (got < size) {
            ssize_t r = read(fd, pixels + got, size - got);
            if (r < 0 && errno == EINTR) continue;
            if (r <= 0) break;
            got += (size_t)r;
        }
        if (got == size) {
            size_t n = (size_t)sprintf(line, "{\"ok\":true,\"id\":\"%s\",\"w\":%d,\"h\":%d,\"rgba\":\"", id, THUMB_W, THUMB_H);
            n += base64_encode(pixels, size, line + n);
            memcpy(line + n, "\"}\n", 3);
            client_send_raw(c, line, n + 3);
            (void)futimens(fd, NULL);
            answered = 1;
        }
    }
    free(pixels);
    free(line);
    close(fd);
    return answered;
}

static void client_reply(client_t *c, const char *fmt, ...) {
    char buf[URL_MAX];
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(buf, sizeof buf - 1, fmt, ap);
    va_end(ap);
    if (n < 0) return;
    if ((size_t)n > sizeof buf - 2) n = (int)sizeof buf - 2;
    buf[n++] = '\n';
    client_send_raw(c, buf, (size_t)n);
}

/* ---- jobs: resolver children ---- */

enum { J_REPLY, J_RESOLVE };

typedef struct job {
    int kind;
    char *argv[MAX_ARGS];
    pid_t pid;
    int fd;
    char *out;
    size_t out_len, out_cap;
    client_t *client;           /* J_REPLY: who waits */
    unsigned gen;               /* J_RESOLVE: the play it is for */
    double started;
    struct job *next;
} job_t;

static job_t *jobs;
static char *resolver_args[MAX_ARGS / 2];
static int resolver_argc;
static char instance[TEXT_MAX];
static int quality = 720;

static void job_free(job_t *j) {
    for (int i = 0; j->argv[i]; i++) free(j->argv[i]);
    free(j->out);
    free(j);
}

static job_t *job_new(int kind, const char *cmd, const char *arg) {
    job_t *j = calloc(1, sizeof *j);
    if (!j) return NULL;
    char capbuf[16];
    int n = 0;
    j->kind = kind;
    j->fd = -1;
    for (int i = 0; i < resolver_argc; i++) j->argv[n++] = strdup(resolver_args[i]);
    snprintf(capbuf, sizeof capbuf, "%d", quality);
    j->argv[n++] = strdup("--cap");
    j->argv[n++] = strdup(capbuf);
    if (instance[0]) { j->argv[n++] = strdup("--instance"); j->argv[n++] = strdup(instance); }
    j->argv[n++] = strdup(cmd);
    j->argv[n++] = strdup("--");
    j->argv[n++] = strdup(arg);
    j->argv[n] = NULL;
    return j;
}

/* A play's job goes first: the driver is looking at it. Thumbnails can wait. */
static void job_enqueue(job_t *j) {
    job_t **p = &jobs;
    if (j->kind != J_RESOLVE) while (*p) p = &(*p)->next;
    j->next = *p;
    *p = j;
}

static void job_start(job_t *j) {
    int fds[2];
    if (pipe(fds) < 0) { LOG("pipe: %s", strerror(errno)); return; }
    fflush(NULL);
    pid_t pid = fork();
    if (pid < 0) { close(fds[0]); close(fds[1]); LOG("fork: %s", strerror(errno)); return; }
    if (pid == 0) {
        dup2(fds[1], 1);
        close(fds[0]);
        close(fds[1]);
        int devnull = open("/dev/null", O_RDONLY);
        if (devnull >= 0) { dup2(devnull, 0); close(devnull); }
        child_stderr();
        execvp(j->argv[0], j->argv);
        fprintf(stderr, "ytplay: exec %s: %s\n", j->argv[0], strerror(errno));
        _exit(127);
    }
    close(fds[1]);
    set_nonblock_cloexec(fds[0]);
    j->pid = pid;
    j->fd = fds[0];
    j->started = now_s();
}

/* ---- the player ---- */

enum { ST_IDLE, ST_RESOLVING, ST_BUFFERING, ST_PLAYING, ST_PAUSED, ST_STALLED, ST_ENDED, ST_ERROR };
static const char *const STATE_NAME[] = { "idle", "resolving", "buffering", "playing", "paused", "stalled", "ended", "error" };

static struct {
    int state;
    unsigned gen;               /* counts plays: a resolver's answer for an older one is ignored */
    char target[URL_MAX];       /* what play was given, while it can be resolved again ("" for direct media) */
    char url[URL_MAX];
    char audio_url[URL_MAX];    /* "" when there is no track the car can play */
    char ua[TEXT_MAX];
    char id[64];
    char title[TEXT_MAX];       /* JSON string content */
    char error[TEXT_MAX];       /* JSON string content */
    uint32_t src_w, src_h;
    double fps, dur;
    int live;
    int media;                  /* media_kind(url) */

    pid_t ff_pid;
    int ff_fd;
    int ff_eof, ff_status;

    uint8_t *q;
    size_t q_cap_bytes;
    unsigned q_head, q_count;
    size_t q_fill;              /* bytes of the frame being read, at slot (q_head + q_count) % QUEUE_FRAMES */

    double seg_start;           /* the media time of this ffmpeg's first frame */
    uint64_t idx;               /* the index of the frame at the queue's head, in this ffmpeg's frames */
    double clock0;              /* when frame 0 of this ffmpeg is due */
    double pause_t;
    int want_pause;             /* pause when the first frame is there */
    double retry_at;
    double usable_at;           /* the stream answers 403 until then: the resolver's available_at, on the monotonic clock */
    int fails;
    int reresolved;
    uint64_t presented, dropped;
} pl = { .ff_fd = -1 };

static ring_t ring;

static double pl_pos(void) {
    double fps = pl.fps > 0 ? pl.fps : 30;
    return pl.seg_start + (double)pl.idx / fps;
}

/* ---- sound ---- */

enum { AU_OFF, AU_WAITING, AU_READY, AU_RUNNING, AU_PAUSED, AU_RETRY, AU_FAILED };
static const char *const AU_NAME[] = { "off", "starting", "starting", "playing", "paused", "starting", "failed" };

static struct {
    char level[16];             /* what was asked for: off, quiet, medium, loud, or a number */
    int on, db;
    int state;
    pid_t ff_pid, helper_pid;
    int cmd_fd, st_fd;
    char st[512];
    size_t st_len;
    double seg_start;           /* the media time of the first sample of this ffmpeg */
    double started, last_word, retry_at;
    uint64_t written;
    long delay;
    unsigned underruns;
    int fails;
    double drift;
    char device[128];
    char error[TEXT_MAX];       /* JSON string content */
} au = { .level = "off", .cmd_fd = -1, .st_fd = -1 };

/* A child that may be stuck in a driver must not hold up the picture: it is reaped when it can be. */
static struct { pid_t pid; double kill_at; } reap_later[8];

static void reap_add(pid_t pid, double kill_at) {
    for (size_t i = 0; i < sizeof reap_later / sizeof reap_later[0]; i++) {
        if (!reap_later[i].pid) {
            reap_later[i].pid = pid;
            reap_later[i].kill_at = kill_at;
            return;
        }
    }
    LOG("too many children still ending: %d is left to init", (int)pid);
}

static void kill_later(pid_t pid) {
    kill(pid, SIGKILL);
    if (waitpid(pid, NULL, WNOHANG) != pid) reap_add(pid, 0);
}

/* One whose pipes are closing, and who ends by itself. ytaudio closes the device properly on the way, because BMW's sound daemon is on
 * the other end of it. */
static void end_later(pid_t pid) {
    if (waitpid(pid, NULL, WNOHANG) != pid) reap_add(pid, now_s() + AU_END_S);
}

static void reap_tick(void) {
    for (size_t i = 0; i < sizeof reap_later / sizeof reap_later[0]; i++) {
        if (!reap_later[i].pid) continue;
        if (waitpid(reap_later[i].pid, NULL, WNOHANG) != 0) {
            reap_later[i].pid = 0;
        } else if (reap_later[i].kill_at && now_s() >= reap_later[i].kill_at) {
            LOG("ytaudio would not end: killing it");
            kill(reap_later[i].pid, SIGKILL);
            reap_later[i].kill_at = 0;
        }
    }
}

static void au_kill(void) {
    if (au.ff_pid > 0) kill_later(au.ff_pid);
    if (au.cmd_fd >= 0) close(au.cmd_fd);
    if (au.st_fd >= 0) close(au.st_fd);
    if (au.helper_pid > 0) end_later(au.helper_pid);
    au.ff_pid = au.helper_pid = 0;
    au.cmd_fd = au.st_fd = -1;
    au.st_len = 0;
    au.retry_at = 0;
    au.device[0] = 0;
    au.state = AU_OFF;
}

static void au_failed(const char *why) {
    LOG("sound: %s", why);
    au_kill();
    au.state = AU_FAILED;
    json_escape(why, au.error, sizeof au.error);
}

static void au_send(const char *fmt, ...) {
    if (au.cmd_fd < 0) return;
    char b[64];
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(b, sizeof b, fmt, ap);
    va_end(ap);
    if (n > 0 && write(au.cmd_fd, b, (size_t)n) < 0) { /* it has gone, and its status pipe says so */ }
}

static void ff_kill(void) {
    au_kill();
    if (pl.ff_pid > 0) {
        kill(pl.ff_pid, SIGKILL);
        waitpid(pl.ff_pid, NULL, 0);
        pl.ff_pid = 0;
    }
    if (pl.ff_fd >= 0) close(pl.ff_fd);
    pl.ff_fd = -1;
    pl.ff_eof = 0;
    pl.q_head = pl.q_count = 0;
    pl.q_fill = 0;
}

static void pl_fail(const char *msg) {
    ff_kill();
    pl.state = ST_ERROR;
    json_escape(msg, pl.error, sizeof pl.error);
    LOG("error: %s", msg);
}

/* What ffmpeg needs to read this play's media, whichever track it is after. */
static void ff_input_args(const char **argv, int *np, const char *threads) {
    int n = *np;
    argv[n++] = cfg.ffmpeg;
    argv[n++] = "-hide_banner"; argv[n++] = "-loglevel"; argv[n++] = "error"; argv[n++] = "-nostdin";
    argv[n++] = "-threads"; argv[n++] = threads;
    if (pl.media == 1) {
        argv[n++] = "-protocol_whitelist"; argv[n++] = "https,tls,tcp,crypto";
        argv[n++] = "-rw_timeout"; argv[n++] = "10000000";
        argv[n++] = "-reconnect"; argv[n++] = "1";
        argv[n++] = "-reconnect_on_network_error"; argv[n++] = "1";
        argv[n++] = "-reconnect_delay_max"; argv[n++] = "4";
        if (cfg.ca_file) {
            argv[n++] = "-tls_verify"; argv[n++] = "1";
            argv[n++] = "-ca_file"; argv[n++] = cfg.ca_file;
        }
        if (pl.ua[0]) { argv[n++] = "-user_agent"; argv[n++] = pl.ua; }
    } else {
        argv[n++] = "-protocol_whitelist"; argv[n++] = "file";
    }
    *np = n;
}

static void cloexec(int fd) { fcntl(fd, F_SETFD, FD_CLOEXEC); }

static int pipe_cloexec(int fds[2]) {
    if (pipe(fds) < 0) return -1;
    cloexec(fds[0]);
    cloexec(fds[1]);
    return 0;
}

/* The second ffmpeg and ytaudio, from media time at. They wait for "go". */
static void au_start(double at) {
    au_kill();
    au.error[0] = 0;
    if (!au.on) return;
    if (!cfg.audio_helper) { au_failed("this player has no sound helper"); return; }
    if (!pl.audio_url[0]) { au_failed("this video has no sound track the car can play"); return; }

    int pcm[2], cmd[2], st[2];
    if (pipe_cloexec(pcm) < 0) { au_failed("pipe failed"); return; }
    if (pipe_cloexec(cmd) < 0) { close(pcm[0]); close(pcm[1]); au_failed("pipe failed"); return; }
    if (pipe_cloexec(st) < 0) {
        close(pcm[0]); close(pcm[1]); close(cmd[0]); close(cmd[1]);
        au_failed("pipe failed");
        return;
    }
#ifdef F_SETPIPE_SZ
    fcntl(pcm[0], F_SETPIPE_SZ, 1 << 18);
#endif
    char ss[32], dbs[16];
    snprintf(ss, sizeof ss, "%.3f", at);
    snprintf(dbs, sizeof dbs, "%d", au.db);

    const char *ff[MAX_ARGS];
    int n = 0;
    ff_input_args(ff, &n, "1");
    if (at > 0 && !pl.live) { ff[n++] = "-ss"; ff[n++] = ss; }
    ff[n++] = "-i"; ff[n++] = pl.audio_url;
    ff[n++] = "-map"; ff[n++] = "0:a:0"; ff[n++] = "-vn"; ff[n++] = "-sn"; ff[n++] = "-dn";
    ff[n++] = "-ac"; ff[n++] = "2"; ff[n++] = "-ar"; ff[n++] = "48000";
    ff[n++] = "-c:a"; ff[n++] = "pcm_s16le"; ff[n++] = "-f"; ff[n++] = "s16le"; ff[n++] = "pipe:1";
    ff[n] = NULL;

    fflush(NULL);
    pid_t fp = fork();
    if (fp == 0) {
        dup2(pcm[1], 1);
        child_stderr();
        execv(cfg.ffmpeg, (char *const *)ff);
        _exit(127);
    }
    pid_t hp = fp < 0 ? -1 : fork();
    if (hp == 0) {
        /* moved out of the way first: a pipe may already be on 3, 4 or 5 */
        int c = fcntl(cmd[0], F_DUPFD, 10), s = fcntl(st[1], F_DUPFD, 10), l = locks_fd >= 0 ? fcntl(locks_fd, F_DUPFD, 10) : -1;
        dup2(pcm[0], 0);
        dup2(c, 3);
        dup2(s, 4);
        if (l >= 0) {
            dup2(l, 5);
            close(l);
        }
        int devnull = open("/dev/null", O_WRONLY);
        if (devnull >= 0) { dup2(devnull, 1); close(devnull); }
        child_stderr();
        close(c);
        close(s);
        const char *const h[] = { cfg.audio_helper, "play", "--device", "auto", "--db", dbs, l >= 0 ? "--locks" : NULL, "5", NULL };
        execv(cfg.audio_helper, (char *const *)h);
        static const char gone[] = "err the sound helper would not start\n";
        if (write(4, gone, sizeof gone - 1) < 0) { /* nobody is listening */ }
        _exit(127);
    }
    close(pcm[0]);
    close(pcm[1]);
    close(cmd[0]);
    close(st[1]);
    if (fp < 0 || hp < 0) {
        if (fp > 0) kill_later(fp);
        close(cmd[1]);
        close(st[0]);
        au_failed("fork failed");
        return;
    }
    set_nonblock_cloexec(cmd[1]);
    set_nonblock_cloexec(st[0]);
    au.ff_pid = fp;
    au.helper_pid = hp;
    au.cmd_fd = cmd[1];
    au.st_fd = st[0];
    au.state = AU_WAITING;
    au.seg_start = at;
    au.started = au.last_word = now_s();
    au.written = 0;
    au.delay = 0;
    au.underruns = 0;
    au.drift = 0;
    LOG("sound: starting at %.3f, %d dB", at, au.db);
}

/* The next ffmpeg, from media time at. */
static void ff_start(double at) {
    ff_kill();
    if (now_s() < pl.usable_at) {
        pl.seg_start = at;
        pl.idx = 0;
        pl.retry_at = pl.usable_at;
        return;
    }
    uint32_t cap_w = quality >= 720 ? 1280 : quality >= 480 ? 854 : 640;
    uint32_t cap_h = quality >= 720 ? 720 : quality >= 480 ? 480 : 360;
    uint32_t w, h;
    fit_dims(pl.src_w, pl.src_h, cap_w, cap_h, &w, &h);
    if (ring_format(&ring, w, h, 1, 0) < 0) { pl_fail("video size out of bounds"); return; }
    size_t need = ring.frame * QUEUE_FRAMES;
    if (pl.q_cap_bytes < need) {
        uint8_t *q = realloc(pl.q, need);
        if (!q) { pl_fail("out of memory"); return; }
        pl.q = q;
        pl.q_cap_bytes = need;
    }

    double fps = pl.fps > 0 && pl.fps <= 30 ? pl.fps : 30;
    pl.fps = fps;
    char vf[256];
    if (!pl.src_w) {   /* a size not known ahead: letterboxed into the cap, so every frame has one size */
        snprintf(vf, sizeof vf, "fps=%.3f,scale=%u:%u:force_original_aspect_ratio=decrease:flags=fast_bilinear,"
                 "pad=%u:%u:(ow-iw)/2:(oh-ih)/2,format=yuv420p", fps, w, h, w, h);
    } else if (w == pl.src_w && h == pl.src_h) {
        snprintf(vf, sizeof vf, "fps=%.3f,format=yuv420p", fps);
    } else {
        snprintf(vf, sizeof vf, "fps=%.3f,scale=%u:%u:flags=fast_bilinear,format=yuv420p", fps, w, h);
    }
    char ss[32];
    snprintf(ss, sizeof ss, "%.3f", at);

    const char *argv[MAX_ARGS];
    int n = 0;
    ff_input_args(argv, &n, "2");
    if (at > 0 && !pl.live) { argv[n++] = "-ss"; argv[n++] = ss; }
    argv[n++] = "-i"; argv[n++] = pl.url;
    argv[n++] = "-map"; argv[n++] = "0:v:0"; argv[n++] = "-an"; argv[n++] = "-sn"; argv[n++] = "-dn";
    argv[n++] = "-vf"; argv[n++] = vf;
    argv[n++] = "-f"; argv[n++] = "rawvideo"; argv[n++] = "pipe:1";
    argv[n] = NULL;

    int fds[2];
    if (pipe(fds) < 0) { pl_fail("pipe failed"); return; }
    fflush(NULL);
    pid_t pid = fork();
    if (pid < 0) { close(fds[0]); close(fds[1]); pl_fail("fork failed"); return; }
    if (pid == 0) {
        dup2(fds[1], 1);
        close(fds[0]);
        close(fds[1]);
        child_stderr();
        execv(cfg.ffmpeg, (char *const *)argv);
        fprintf(stderr, "ytplay: exec %s: %s\n", cfg.ffmpeg, strerror(errno));
        _exit(127);
    }
    close(fds[1]);
    set_nonblock_cloexec(fds[0]);
#ifdef F_SETPIPE_SZ
    fcntl(fds[0], F_SETPIPE_SZ, 1 << 20);
#endif
    pl.ff_pid = pid;
    pl.ff_fd = fds[0];
    pl.ff_eof = 0;
    pl.seg_start = at;
    pl.idx = 0;
    pl.retry_at = 0;
    LOG("video: ffmpeg from %.3f, %ux%u at %.3f fps", at, w, h, fps);
    au_start(at);
}

/* The sound starting without a new picture. A live stream can't be asked for a time: each ffmpeg starts three segments from where the playlist
 * ends, so only two started together are known to be at one place (the same segment holds the same time in both playlists, and nothing here can
 * see which segment an ffmpeg took). So on a live stream the picture starts again with it, if there is a sound to start. */
static void au_start_alone(double at) {
    if (!pl.live || !cfg.audio_helper || !pl.audio_url[0]) {
        au_start(at);
        return;
    }
    LOG("sound: starting the picture again with it, a live stream has only that way to keep them together");
    pl.want_pause = pl.state == ST_PAUSED || pl.want_pause;
    pl.state = ST_BUFFERING;
    ff_start(at);
}

static void pl_start_resolve(void) {
    job_t *j = job_new(J_RESOLVE, "url", pl.target);
    if (!j) { pl_fail("out of memory"); return; }
    j->gen = pl.gen;
    job_enqueue(j);
}

/* Starts a new play of target from time start. The reply is the caller's. */
static const char *pl_play(const char *target, double start) {
    int kind = media_kind(target);
    int page = is_page_url(target) || is_video_id(target);
    if (!page && kind != 1 && !(kind == 2 && cfg.allow_file)) return "not a video link";
    ff_kill();
    pl.gen++;
    pl.url[0] = pl.audio_url[0] = pl.ua[0] = pl.id[0] = pl.title[0] = pl.error[0] = 0;
    au.fails = 0;
    pl.src_w = pl.src_h = 0;
    pl.fps = pl.dur = 0;
    pl.live = 0;
    pl.presented = pl.dropped = 0;
    pl.fails = pl.reresolved = 0;
    pl.want_pause = 0;
    pl.retry_at = pl.usable_at = 0;
    pl.idx = 0;
    pl.seg_start = start > 0 ? start : 0;
    if (page) {
        snprintf(pl.target, sizeof pl.target, "%s", target);
        pl.state = ST_RESOLVING;
        pl_start_resolve();
        return NULL;
    }
    pl.target[0] = 0;
    pl.media = kind;
    snprintf(pl.url, sizeof pl.url, "%s", target);
    snprintf(pl.audio_url, sizeof pl.audio_url, "%s", target);  /* a media file holds both */
    pl.state = ST_BUFFERING;
    ff_start(pl.seg_start);
    return NULL;
}

/* A resolver's answer for the running play: the stream, or why not. */
static void pl_resolved(const char *line) {
    char ok[16] = "";
    json_raw(line, "ok", ok, sizeof ok);
    if (strcmp(ok, "true")) {
        char err[TEXT_MAX] = "could not resolve the video";
        json_raw(line, "error", err, sizeof err);
        ff_kill();
        pl.state = ST_ERROR;
        snprintf(pl.error, sizeof pl.error, "%s", err);
        LOG("resolve failed: %s", err);
        return;
    }
    if (!json_str(line, "url", pl.url, sizeof pl.url) || media_kind(pl.url) != 1) {
        pl_fail("the resolver gave no stream");
        return;
    }
    pl.media = 1;
    if (!json_str(line, "audio_url", pl.audio_url, sizeof pl.audio_url) || media_kind(pl.audio_url) != 1) pl.audio_url[0] = 0;
    json_str(line, "ua", pl.ua, sizeof pl.ua);
    json_raw(line, "id", pl.id, sizeof pl.id);
    json_raw(line, "title", pl.title, sizeof pl.title);
    pl.src_w = (uint32_t)json_num(line, "width", 0);
    pl.src_h = (uint32_t)json_num(line, "height", 0);
    pl.fps = json_num(line, "fps", 0);
    pl.dur = json_num(line, "duration", 0);
    char tok[16] = "";
    json_raw(line, "live", tok, sizeof tok);
    pl.live = !strcmp(tok, "true");
    LOG("resolved %s: %ux%u, %.0f s%s, %s", pl.id, pl.src_w, pl.src_h, pl.dur, pl.live ? ", live" : "", pl.audio_url[0] ? "with a sound track" : "no sound track");
    /* YouTube makes a client wait after resolving: until then the stream answers 403 (yt-dlp's available_at) */
    double wait = json_num(line, "available_at", 0) - (double)time(NULL);
    pl.usable_at = wait > 0 && wait <= MAX_USABLE_WAIT_S ? now_s() + wait : 0;
    if (pl.state == ST_RESOLVING) pl.state = ST_BUFFERING;
    ff_start(pl.live ? 0 : pl.seg_start);
}

static const char *pl_seek(double to) {
    if (pl.state == ST_IDLE || pl.state == ST_RESOLVING || pl.state == ST_ERROR || !pl.url[0]) return "nothing to seek";
    if (pl.live) return "a live stream cannot seek";
    if (to < 0) to = 0;
    if (pl.dur > 0 && to > pl.dur - 1) to = pl.dur > 1 ? pl.dur - 1 : 0;
    pl.want_pause = pl.state == ST_PAUSED || pl.want_pause;
    pl.state = ST_BUFFERING;
    pl.fails = 0;
    ff_start(to);
    return NULL;
}

static void pl_stop(void) {
    ff_kill();
    pl.gen++;
    pl.state = ST_IDLE;
    pl.target[0] = pl.url[0] = pl.audio_url[0] = pl.id[0] = pl.title[0] = pl.error[0] = 0;
    pl.seg_start = 0;
    pl.idx = 0;
    pl.want_pause = 0;
    pl.retry_at = pl.usable_at = 0;
}

/* Frames from the pipe, as many as fit the queue. */
static void pl_read(void) {
    while (pl.ff_fd >= 0 && pl.q_count < QUEUE_FRAMES) {
        uint8_t *slot = pl.q + (size_t)((pl.q_head + pl.q_count) % QUEUE_FRAMES) * ring.frame;
        ssize_t r = read(pl.ff_fd, slot + pl.q_fill, ring.frame - pl.q_fill);
        if (r < 0) {
            if (errno == EINTR) continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK) return;
            r = 0;
        }
        if (r == 0) {
            int status = 0;
            close(pl.ff_fd);
            pl.ff_fd = -1;
            if (pl.ff_pid > 0) waitpid(pl.ff_pid, &status, 0);
            pl.ff_pid = 0;
            pl.ff_eof = 1;
            pl.ff_status = WIFEXITED(status) ? WEXITSTATUS(status) : 255;
            pl.q_fill = 0;
            return;
        }
        pl.q_fill += (size_t)r;
        if (pl.q_fill == ring.frame) {
            pl.q_fill = 0;
            pl.q_count++;
        }
    }
}

/* The media time the video's clock says it is. */
static double pl_clock_pos(double now) {
    return pl.seg_start + (now - pl.clock0);
}

/* A line from ytaudio. */
static void au_line(char *line, double now) {
    au.last_word = now;
    if (!strcmp(line, "ready")) {
        if (au.state == AU_WAITING) au.state = AU_READY;
    } else if (!strncmp(line, "trying ", 7)) {
        /* each may take seconds: this is word enough that it has not hung */
    } else if (!strncmp(line, "running ", 8)) {
        snprintf(au.device, sizeof au.device, "%.127s", line + 8);
        LOG("sound: playing on %s", au.device);
    } else if (!strncmp(line, "pos ", 4)) {
        unsigned long long written = 0;
        long delay = 0;
        unsigned under = 0;
        if (sscanf(line + 4, "%llu %ld %u", &written, &delay, &under) != 3) return;
        if (under != au.underruns) LOG("sound: %u underruns", under);
        int flowing = written > au.written;
        au.written = written;
        au.delay = delay;
        au.underruns = under;
        if (written >= AU_GOOD_FRAMES) au.fails = 0;
        if (pl.state != ST_PLAYING || au.state != AU_RUNNING || !flowing) return;
        /* The sound can only be told to skip ahead, and the picture cannot go back: each corrects what it can. */
        double heard = au.seg_start + ((double)written - (double)delay) / AU_RATE;
        double d = heard - pl_clock_pos(now);
        au.drift = d;
        if (d < -AU_SYNC_JUMP_S) {
            LOG("sound: %.3f s behind the picture, skipping", -d);
            au_send("skip %ld\n", (long)(-d * AU_RATE));
        } else if (d > AU_SYNC_JUMP_S) {
            LOG("sound: %.3f s ahead of the picture, the picture catches up", d);
            pl.clock0 -= d;
        } else {
            pl.clock0 -= d * AU_SYNC_SHARE;
        }
    } else if (!strncmp(line, "err ", 4)) {
        au_failed(line + 4);
    } else if (!strcmp(line, "eof")) {
        double pos = pl_pos();
        au_kill();
        if (pl.dur > 0 && pos >= pl.dur - END_SLACK_S - 2) return;
        if (++au.fails >= AU_MAX_FAILS) {
            au_failed("the sound stream would not play");
        } else {
            LOG("sound: the stream ended early at %.3f, trying again (%d)", pos, au.fails);
            au.state = AU_RETRY;
            au.retry_at = now + RETRY_S;
        }
    } else {
        LOG("sound: an odd line from the helper: %s", line);
    }
}

static void au_read(double now) {
    while (au.st_fd >= 0) {
        size_t at = au.st_len < sizeof au.st - 1 ? au.st_len : 0;       /* no line is this long: drop it */
        ssize_t r = read(au.st_fd, au.st + at, sizeof au.st - 1 - at);
        if (r < 0) {
            if (errno == EINTR) continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK) return;
            r = 0;
        }
        if (r == 0) {
            int status = 0;
            char why[TEXT_MAX];
            pid_t h = au.helper_pid;
            if (h > 0 && waitpid(h, &status, WNOHANG) == h) au.helper_pid = 0;
            else status = -1;
            if (status == -1) snprintf(why, sizeof why, "the sound helper went away");
            else if (WIFSIGNALED(status)) snprintf(why, sizeof why, "the sound helper crashed (signal %d)", WTERMSIG(status));
            else snprintf(why, sizeof why, "the sound helper ended (exit %d)", WEXITSTATUS(status));
            au_failed(why);
            return;
        }
        au.st_len = at + (size_t)r;
        char *nl;
        while (au.st_fd >= 0 && (nl = memchr(au.st, '\n', au.st_len))) {
            size_t used = (size_t)(nl + 1 - au.st);
            *nl = 0;
            char line[sizeof au.st];
            memcpy(line, au.st, used);
            memmove(au.st, au.st + used, au.st_len - used);
            au.st_len -= used;
            au_line(line, now);
        }
    }
}

/* At a start the picture holds its first frames until the sound has its first samples, or until that has taken too long. */
static int au_holding(double now) {
    return au.state == AU_WAITING && now - au.started < AU_WAIT_S;
}

/* What the sound does follows from what the picture does. */
static void au_follow(double now) {
    reap_tick();
    if (pl.state == ST_IDLE || pl.state == ST_ENDED || pl.state == ST_ERROR) {
        if (au.state != AU_OFF && au.state != AU_FAILED) au_kill();
        return;
    }
    if (pl.state == ST_PLAYING) {
        if (au.state == AU_READY) {
            double late = pl_clock_pos(now) - au.seg_start;
            au_send("go %ld\n", late > 0.01 ? (long)(late * AU_RATE) : 0L);
            au.state = AU_RUNNING;
            au.last_word = now;
        } else if (au.state == AU_PAUSED) {
            au_send("resume\n");
            au.state = AU_RUNNING;
            au.last_word = now;
        } else if (au.state == AU_RETRY && now >= au.retry_at) {
            au_start_alone(pl_clock_pos(now));
        } else if (au.state == AU_RUNNING && now - au.last_word > AU_HANG_S) {
            au_failed("the sound device stopped answering");
        }
    } else if (au.state == AU_RUNNING) {
        au_send("pause\n");
        au.state = AU_PAUSED;
    }
}

/* The socket's `sound`: takes effect at once, on what is playing too. NULL or why not. */
static const char *au_set_level(const char *word) {
    int db = au.db;
    int on = sound_level(word, &db);
    if (on < 0) return "sound: off, quiet, medium, loud, or dB from -60 to 0";
    snprintf(au.level, sizeof au.level, "%s", word);
    au.on = on;
    au.db = db;
    if (!on) {
        au_kill();
        au.error[0] = 0;
    } else if (au.helper_pid > 0) {
        au_send("gain %d\n", db);
    } else if (pl.url[0] && pl.state != ST_RESOLVING && pl.state != ST_ERROR && pl.state != ST_ENDED && pl.state != ST_IDLE) {
        au_start_alone(pl_pos());
    }
    LOG("sound: level %s", word);
    return NULL;
}

/* ffmpeg ended and every frame it gave is shown. */
static void pl_stream_ended(double now) {
    double pos = pl_pos();
    int whole = pl.dur > 0 ? pos >= pl.dur - END_SLACK_S : pl.ff_status == 0 && !pl.live && pl.presented > 0;
    if (whole) {
        pl.state = ST_ENDED;
        pl.ff_eof = 0;
        return;
    }
    pl.fails++;
    pl.ff_eof = 0;
    if (pl.fails >= MAX_FAILS) { pl_fail("the stream could not be reached"); return; }
    if (pl.state != ST_PAUSED) pl.state = ST_STALLED;
    pl.seg_start = pos;
    pl.idx = 0;
    pl.retry_at = now + RETRY_S;
}

static void pl_tick(double now) {
    if (pl.retry_at && now >= pl.retry_at && pl.state != ST_PAUSED) {
        pl.retry_at = 0;
        if (pl.fails >= RERESOLVE_FAILS && pl.target[0] && !pl.reresolved) {
            pl.reresolved = 1;
            pl_start_resolve();
        } else {
            ff_start(pl.seg_start);
        }
    }
    if (pl.state == ST_BUFFERING || pl.state == ST_STALLED) {
        if ((pl.q_count >= START_FRAMES || (pl.ff_eof && pl.q_count)) && !au_holding(now)) {
            pl.clock0 = now - (double)pl.idx / pl.fps;
            if (pl.want_pause) {
                ring_write(&ring, pl.q + (size_t)pl.q_head * ring.frame);
                pl.presented++;
                pl.q_head = (pl.q_head + 1) % QUEUE_FRAMES;
                pl.q_count--;
                pl.idx++;
                pl.want_pause = 0;
                pl.pause_t = now;
                pl.state = ST_PAUSED;
            } else {
                pl.state = ST_PLAYING;
            }
        } else if (pl.ff_eof && !pl.q_count) {
            pl_stream_ended(now);
        }
    }
    if (pl.state == ST_PLAYING) {
        double step = 1.0 / pl.fps;
        while (pl.q_count) {
            double due = pl.clock0 + (double)pl.idx * step;
            if (now < due) break;
            if (now >= due + step && pl.q_count > 1) {
                pl.dropped++;
            } else {
                ring_write(&ring, pl.q + (size_t)pl.q_head * ring.frame);
                pl.presented++;
                pl.fails = 0;
                pl.reresolved = 0;
            }
            pl.q_head = (pl.q_head + 1) % QUEUE_FRAMES;
            pl.q_count--;
            pl.idx++;
        }
        if (!pl.q_count) {
            if (pl.ff_eof) pl_stream_ended(now);
            else if (now > pl.clock0 + (double)pl.idx * step + STALL_S) pl.state = ST_STALLED;
        }
    }
}

/* How long the loop may sleep for the player's sake, in seconds. */
static double pl_wait(double now) {
    double w = 1.0;
    if (pl.retry_at) {
        double t = pl.retry_at - now;
        if (t < w) w = t;
    }
    if (pl.state == ST_PLAYING && pl.fps > 0) {
        double t = pl.clock0 + (double)pl.idx / pl.fps - now;
        if (!pl.q_count) t = STALL_S;
        if (t < w) w = t;
    }
    if (pl.state == ST_BUFFERING || pl.state == ST_STALLED) {
        if (0.05 < w) w = 0.05;
    }
    return w < 0 ? 0 : w;
}

static void reply_status(client_t *c) {
    double fps = pl.fps > 0 ? pl.fps : 30;
    double buffered = (double)pl.q_count / fps;
    double wait = pl.usable_at - now_s();
    struct stat st;
    int online = !cfg.lease || stat(cfg.lease, &st) == 0;
    int bad = pl.state == ST_ERROR;
    client_reply(c, "{\"ok\":true,\"state\":\"%s\",\"id\":\"%s\",\"title\":\"%s\",\"pos\":%.3f,\"dur\":%.3f,\"buffered\":%.3f,\"wait\":%.1f,"
                 "\"frames\":%llu,\"dropped\":%llu,\"w\":%u,\"h\":%u,\"fps\":%.3f,\"live\":%s,\"online\":%s,\"quality\":%d,\"error\":\"%s\","
                 "\"sound\":\"%s\",\"audio\":\"%s\",\"audioDevice\":\"%s\",\"audioError\":\"%s\",\"audioDrift\":%.3f,\"audioUnderruns\":%u}",
                 STATE_NAME[pl.state], pl.id, pl.title, pl.state == ST_IDLE ? 0.0 : pl_pos(), pl.dur, buffered, wait > 0 ? wait : 0.0,
                 (unsigned long long)pl.presented, (unsigned long long)pl.dropped, ring.w, ring.h, pl.fps,
                 pl.live ? "true" : "false", online ? "true" : "false", quality, bad ? pl.error : "",
                 au.level, AU_NAME[au.state], au.device, au.error, au.drift, au.underruns);
}

/* ---- sending the logs online: logship.py, a child of its own, only while the driver has asked for it ---- */

static char *shipper_args[MAX_ARGS / 2];
static int shipper_argc;
static int app_log_fd = -1;

static struct {
    int on;
    char id[16];
    double until;
    double retry_at;
    pid_t pid;
} ls;

static void ls_start(double now) {
    const char *argv[MAX_ARGS];
    int n = 0;
    for (int i = 0; i < shipper_argc; i++) argv[n++] = shipper_args[i];
    argv[n++] = "--dir"; argv[n++] = cfg.log_dir;
    argv[n++] = "--install"; argv[n++] = ls.id;
    argv[n++] = "--tool"; argv[n++] = YTPLAY_VERSION;
    argv[n] = NULL;
    fflush(NULL);
    pid_t pid = fork();
    if (pid < 0) {
        LOG("logs: fork: %s", strerror(errno));
        ls.retry_at = now + LOGS_RETRY_S;
        return;
    }
    if (pid == 0) {
        int devnull = open("/dev/null", O_RDWR);
        if (devnull >= 0) { dup2(devnull, 0); dup2(devnull, 1); close(devnull); }
        child_stderr();
        execvp(argv[0], (char *const *)argv);
        fprintf(stderr, "ytplay: exec %s: %s\n", argv[0], strerror(errno));
        _exit(127);
    }
    ls.pid = pid;
}

static void ls_stop(void) {
    if (ls.pid > 0) kill_later(ls.pid);
    ls.pid = 0;
    ls.on = 0;
    ls.id[0] = 0;
}

/* The socket's `logs on`: at once, and again each time the app connects, with what is left. NULL or why not. */
static const char *ls_on(const char *id, const char *seconds, double now) {
    if (!cfg.log_dir || !shipper_argc) return "this player cannot send logs";
    if (!id || strlen(id) != 8 || strspn(id, "0123456789abcdef") != 8) return "logs on: an id of 8 hex digits, then seconds";
    double s = seconds ? atof(seconds) : 0;
    if (s <= 0) return "logs on: an id of 8 hex digits, then seconds";
    if (ls.pid > 0 && strcmp(id, ls.id)) {
        kill_later(ls.pid);
        ls.pid = 0;
    }
    snprintf(ls.id, sizeof ls.id, "%s", id);
    if (!ls.on) LOG("logs: on, id %s, for %.0f s", id, s);
    ls.on = 1;
    ls.until = now + (s < LOGS_MAX_S ? s : LOGS_MAX_S);
    ls.retry_at = 0;
    return NULL;
}

static void ls_tick(double now) {
    if (ls.pid > 0) {
        int status = 0;
        if (waitpid(ls.pid, &status, WNOHANG) == ls.pid) {
            LOG("logs: the sender ended (%d)", WIFEXITED(status) ? WEXITSTATUS(status) : -WTERMSIG(status));
            ls.pid = 0;
            ls.retry_at = now + LOGS_RETRY_S;
        }
    }
    if (!ls.on) return;
    if (now >= ls.until) {
        LOG("logs: off, the time is up");
        ls_stop();
    } else if (!ls.pid && now >= ls.retry_at) {
        ls_start(now);
    }
}

/* One line of the app's log, for the sender. The app has no way out to the internet, and the player has no way into its folder. */
static void app_log_line(const char *text) {
    char path[sizeof log_path], old[sizeof log_path + 4];
    snprintf(path, sizeof path, "%s/app.log", cfg.log_dir);
    if (app_log_fd < 0) app_log_fd = open(path, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644);
    if (app_log_fd < 0) return;
    /* the sender only takes lines that have their end, so two writes are one line to it */
    if (write(app_log_fd, text, strlen(text)) < 0 || write(app_log_fd, "\n", 1) < 0) { /* a full disk: the app's own log has it */ }
    struct stat st;
    if (fstat(app_log_fd, &st) == 0 && st.st_size >= APP_LOG_MAX) {
        close(app_log_fd);
        app_log_fd = -1;
        snprintf(old, sizeof old, "%s.1", path);
        (void)rename(path, old);
    }
}

static void reply_logs(client_t *c, double now) {
    if (!ls.on) { client_reply(c, "{\"ok\":true,\"logs\":\"off\"}"); return; }
    char path[sizeof log_path], buf[256] = "", esc[TEXT_MAX] = "";
    unsigned long sent = 0;
    snprintf(path, sizeof path, "%s/logship.status", cfg.log_dir);
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd >= 0) {
        ssize_t n = read(fd, buf, sizeof buf - 1);
        close(fd);
        if (n > 0) {
            char *words;
            buf[n] = 0;
            buf[strcspn(buf, "\n")] = 0;
            sent = strtoul(buf, &words, 10);
            json_escape(*words == ' ' ? words + 1 : words, esc, sizeof esc);
        }
    }
    client_reply(c, "{\"ok\":true,\"logs\":\"on\",\"id\":\"%s\",\"left\":%.0f,\"running\":%s,\"sent\":%lu,\"note\":\"%s\"}",
                 ls.id, ls.until - now, ls.pid > 0 ? "true" : "false", sent, esc);
}

/* ---- commands: one line in, one JSON line out ---- */

static void reply_err(client_t *c, const char *msg) {
    char esc[TEXT_MAX];
    json_escape(msg, esc, sizeof esc);
    client_reply(c, "{\"ok\":false,\"error\":\"%s\"}", esc);
}

static void command(client_t *c, char *line) {
    char *rest = line;
    char *cmd = next_token(&rest);
    if (!cmd) return reply_err(c, "empty command");
    const char *err = NULL;

    if (!strcmp(cmd, "status")) return reply_status(c);
    /* not a word about the app's log lines in the player's log: the sender reads that, and would send them again */
    if (!strcmp(cmd, "logline")) {
        if (!ls.on) return reply_err(c, "logs are off");
        app_log_line(rest);
        client_reply(c, "{\"ok\":true}");
        return;
    }
    if (!strcmp(cmd, "logs")) {
        char *what = next_token(&rest);
        if (what && !strcmp(what, "off")) {
            if (ls.on) LOG("logs: off");
            ls_stop();
        } else if (what && !strcmp(what, "on")) {
            char *id = next_token(&rest), *seconds = next_token(&rest);
            err = ls_on(id, seconds, now_s());
            if (err) return reply_err(c, err);
        } else if (what) {
            return reply_err(c, "logs: on, off, or nothing to ask how it is going");
        }
        return reply_logs(c, now_s());
    }
    if (strcmp(cmd, "thumb") && strcmp(cmd, "search")) LOG("command: %s", cmd);
    if (!strcmp(cmd, "play")) {
        char *target = next_token(&rest), *at = next_token(&rest);
        if (!target) return reply_err(c, "play: no link");
        LOG("play %.*s from %s", (int)strcspn(target, "?"), target, at ? at : "0");
        err = pl_play(target, at ? atof(at) : 0);
    } else if (!strcmp(cmd, "pause")) {
        if (pl.state == ST_PLAYING) { pl.state = ST_PAUSED; pl.pause_t = now_s(); }
        else if (pl.state == ST_BUFFERING || pl.state == ST_STALLED || pl.state == ST_RESOLVING) pl.want_pause = 1;
        else err = "nothing to pause";
    } else if (!strcmp(cmd, "resume")) {
        pl.want_pause = 0;
        if (pl.state == ST_PAUSED) {
            double now = now_s();
            pl.clock0 += now - pl.pause_t;
            pl.state = ST_PLAYING;
            /* paused while ffmpeg was down: nothing is on its way, so the retry goes on from here */
            if (!pl.ff_pid && !pl.ff_eof && !pl.q_count && !pl.retry_at) pl.retry_at = now;
            if (pl.retry_at) pl.state = ST_STALLED;
        } else if (pl.state == ST_ENDED) {
            pl.state = ST_BUFFERING;
            ff_start(0);
        }
    } else if (!strcmp(cmd, "seek")) {
        char *s = next_token(&rest);
        if (!s) return reply_err(c, "seek: no time");
        err = pl_seek(atof(s));
    } else if (!strcmp(cmd, "seekby")) {
        char *s = next_token(&rest);
        if (!s) return reply_err(c, "seekby: no time");
        err = pl_seek(pl_pos() + atof(s));
    } else if (!strcmp(cmd, "stop")) {
        pl_stop();
    } else if (!strcmp(cmd, "quality")) {
        char *s = next_token(&rest);
        int q = s ? atoi(s) : 0;
        if (q != 360 && q != 480 && q != 720) return reply_err(c, "quality: 360, 480 or 720");
        quality = q;
    } else if (!strcmp(cmd, "sound")) {
        char *s = next_token(&rest);
        if (!s) return reply_err(c, "sound: off, quiet, medium, loud, or dB from -60 to 0");
        err = au_set_level(s);
    } else if (!strcmp(cmd, "instance")) {
        char *s = next_token(&rest);
        if (!s) return reply_err(c, "instance: an https address, or -");
        if (!strcmp(s, "-")) instance[0] = 0;
        else if (!strncmp(s, "https://", 8) && strlen(s) < sizeof instance) snprintf(instance, sizeof instance, "%s", s);
        else return reply_err(c, "instance: an https address, or -");
    } else if (!strcmp(cmd, "search") || !strcmp(cmd, "thumb") || !strcmp(cmd, "subs") || !strcmp(cmd, "feed") || !strcmp(cmd, "account") ||
               !strcmp(cmd, "signin-start") || !strcmp(cmd, "signin-poll") || !strcmp(cmd, "signout")) {
        /* the resolver answers these: the account's tokens stay with it, and never come over this socket */
        while (*rest == ' ') rest++;
        int takes_words = !strcmp(cmd, "search") || !strcmp(cmd, "thumb") || !strcmp(cmd, "subs") || !strcmp(cmd, "feed");
        if (takes_words && !*rest) return reply_err(c, "nothing to look for");
        if (!takes_words) rest = "";
        if (!strcmp(cmd, "thumb") && !is_video_id(rest)) return reply_err(c, "thumb: not a video id");
        if (!strcmp(cmd, "subs") && !is_video_id(rest)) return reply_err(c, "subs: not a video id");
        if (!strcmp(cmd, "thumb") && thumb_from_cache(c, rest)) return;
        job_t *j = job_new(J_REPLY, cmd, rest);
        if (!j) return reply_err(c, "out of memory");
        j->client = c;
        c->busy = 1;
        job_enqueue(j);
        return;
    } else {
        return reply_err(c, "unknown command");
    }
    if (err) return reply_err(c, err);
    client_reply(c, "{\"ok\":true,\"state\":\"%s\"}", STATE_NAME[pl.state]);
}

static void client_lines(client_t *c) {
    while (!c->busy && !c->closing) {
        char *nl = memchr(c->in, '\n', c->in_len);
        if (!nl) {
            if (c->in_len == sizeof c->in) c->closing = 1;  /* a line longer than any command */
            return;
        }
        *nl = 0;
        if (nl > c->in && nl[-1] == '\r') nl[-1] = 0;
        command(c, c->in);
        size_t used = (size_t)(nl + 1 - c->in);
        memmove(c->in, nl + 1, c->in_len - used);
        c->in_len -= used;
    }
}

static void client_close(client_t *c) {
    for (job_t *j = jobs; j; j = j->next) if (j->client == c) j->client = NULL;
    client_t **p = &clients;
    while (*p != c) p = &(*p)->next;
    *p = c->next;
    close(c->fd);
    free(c->out);
    free(c);
    n_clients--;
}

/* ---- jobs' ends ---- */

static void job_done(job_t *j, int timed_out) {
    if (j->pid > 0) {
        if (timed_out) kill(j->pid, SIGKILL);
        waitpid(j->pid, NULL, 0);
    }
    if (j->fd >= 0) close(j->fd);
    char *line = j->out ? j->out : "";
    char *nl = strchr(line, '\n');
    if (nl) *nl = 0;
    if (j->kind == J_REPLY) {
        if (j->client) {
            if (timed_out || !line[0]) {
                reply_err(j->client, timed_out ? "timed out" : "the resolver gave no answer");
            } else {
                client_send_raw(j->client, line, strlen(line));
                client_send_raw(j->client, "\n", 1);
            }
            j->client->busy = 0;
            client_lines(j->client);
        }
    } else if (j->gen == pl.gen && (pl.state == ST_RESOLVING || pl.state == ST_STALLED)) {
        if (timed_out) {
            if (pl.state == ST_STALLED) { pl.retry_at = now_s() + RETRY_S; pl.fails++; }
            else pl_fail("resolving timed out");
        } else if (!line[0]) {
            pl_fail("the resolver gave no answer");
        } else {
            pl_resolved(line);
        }
    }
    job_t **p = &jobs;
    while (*p != j) p = &(*p)->next;
    *p = j->next;
    job_free(j);
}

static void job_read(job_t *j) {
    char buf[65536];
    for (;;) {
        ssize_t r = read(j->fd, buf, sizeof buf);
        if (r < 0) {
            if (errno == EINTR) continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK) return;
            r = 0;
        }
        if (r == 0) { job_done(j, 0); return; }
        if (j->out_len + (size_t)r + 1 > JOB_OUT_MAX) { job_done(j, 1); return; }
        if (j->out_len + (size_t)r + 1 > j->out_cap) {
            size_t cap = j->out_cap ? j->out_cap * 2 : 65536;
            while (cap < j->out_len + (size_t)r + 1) cap *= 2;
            char *p = realloc(j->out, cap);
            if (!p) { job_done(j, 1); return; }
            j->out = p;
            j->out_cap = cap;
        }
        memcpy(j->out + j->out_len, buf, (size_t)r);
        j->out_len += (size_t)r;
        j->out[j->out_len] = 0;
    }
}

static void jobs_pump(double now) {
    /* a resolver whose play is over only takes a place from the next: Try again is for one that hangs, and there are MAX_JOBS places */
    job_t *j = jobs;
    while (j) {
        job_t *next = j->next;
        if (j->kind == J_RESOLVE && j->gen != pl.gen) {
            LOG("resolve: dropped, its play is over");
            job_done(j, 1);
        }
        j = next;
    }
    int running = 0;
    for (j = jobs; j; j = j->next) if (j->pid > 0) running++;
    for (j = jobs; j && running < MAX_JOBS; j = j->next) {
        if (j->pid == 0) { job_start(j); if (j->pid > 0) running++; }
    }
    j = jobs;
    while (j) {
        job_t *next = j->next;
        if (j->pid > 0 && now - j->started > (j->kind == J_RESOLVE ? RESOLVE_TIMEOUT_S : JOB_TIMEOUT_S)) job_done(j, 1);
        j = next;
    }
}

/* ---- DNS: the uplink lease's servers, in the file bound over /etc/resolv.conf ---- */

static void lease_poll(void) {
    static char last[1024];
    if (!cfg.lease || !cfg.resolv) return;
    char buf[4096], text[1024];
    int fd = open(cfg.lease, O_RDONLY | O_CLOEXEC);
    if (fd < 0) return;
    ssize_t n = read(fd, buf, sizeof buf - 1);
    close(fd);
    if (n <= 0) return;
    buf[n] = 0;
    size_t len = lease_to_resolv(buf, text, sizeof text);
    if (!len || !strcmp(text, last)) return;
    /* in place: a rename would leave the bind mount on the old file */
    fd = open(cfg.resolv, O_WRONLY | O_TRUNC | O_CLOEXEC);
    if (fd < 0) { LOG("%s: %s", cfg.resolv, strerror(errno)); return; }
    if (write(fd, text, len) == (ssize_t)len) snprintf(last, sizeof last, "%s", text);
    close(fd);
}

/* ---- start ---- */

static int make_listener(void) {
    struct sockaddr_un a;
    memset(&a, 0, sizeof a);
    a.sun_family = AF_UNIX;
    if (strlen(cfg.ctl) >= sizeof a.sun_path) { LOG("socket path too long"); return -1; }
    strcpy(a.sun_path, cfg.ctl);
    (void)unlink(cfg.ctl);
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) { LOG("socket: %s", strerror(errno)); return -1; }
    mode_t old = umask(0117);
    int r = bind(fd, (struct sockaddr *)&a, sizeof a);
    umask(old);
    if (r < 0 || listen(fd, 8) < 0) { LOG("%s: %s", cfg.ctl, strerror(errno)); close(fd); return -1; }
    set_nonblock_cloexec(fd);
    return fd;
}

static void add_gid(gid_t *list, int *n, int max, gid_t g) {
    if (g == 0 || g == cfg.gid || *n == max) return;
    for (int i = 0; i < *n; i++) if (list[i] == g) return;
    list[(*n)++] = g;
}

/* The groups a client of the unit's sound needs. Intel's plugin keeps its files in /run/smartx and /dev/shm under a group of
 * its own, whose name on this firmware is only known from the files themselves. */
static int audio_groups(gid_t *list, int max) {
    int n = 0;
    struct stat st;
    static const char *const names[] = { "audio", "ias_audio", NULL };
    for (int i = 0; names[i]; i++) {
        struct group *gr = getgrnam(names[i]);
        if (gr) add_gid(list, &n, max, gr->gr_gid);
    }
    if (stat("/run/smartx", &st) == 0) add_gid(list, &n, max, st.st_gid);
    if (stat("/dev/snd", &st) == 0) add_gid(list, &n, max, st.st_gid);
    DIR *d = opendir("/dev/shm");
    if (d) {
        struct dirent *e;
        while ((e = readdir(d))) {
            char path[320];
            size_t len = strlen(e->d_name);
            if (len < 13 || strcmp(e->d_name + len - 13, "_p_connection")) continue;
            snprintf(path, sizeof path, "/dev/shm/%s", e->d_name);
            if (stat(path, &st) == 0) add_gid(list, &n, max, st.st_gid);
        }
        closedir(d);
    }
    return n;
}

static double held_at, held_s;      /* for the log, which opens after the drop */
static const char *held_until;

/* A group not held at the drop is lost until the next start, and after a cold boot the plugin may not have made its files yet.
 * So until --boot-wait seconds after boot the drop waits for as long as nobody needs this process. The first client ends that at
 * once, so it costs no picture, and systemd counts the unit as started already, so it costs no boot. It comes before locks_start on
 * purpose: that child looks at a lock file only when asked, and nobody can ask before a client has come, so in the wait nothing runs
 * as root but this poll. */
static void hold_drop(int lfd) {
#ifdef __linux__
    struct timespec t;
    if (clock_gettime(CLOCK_BOOTTIME, &t) < 0) return;
    double up = (double)t.tv_sec + (double)t.tv_nsec / 1e9, began = now_s();
    if (cfg.boot_wait <= up) return;
    struct pollfd p = { .fd = lfd, .events = POLLIN };
    int r = poll(&p, 1, (int)((cfg.boot_wait - up) * 1000 + 0.999));    /* a signal ends it too: the loop then sees what it asked */
    held_at = up;
    held_s = now_s() - began;
    held_until = r > 0 ? "a client came" : r == 0 ? "the time was up" : "a signal came";
#endif
}

#ifdef __linux__
/* The one thing the sound still needs root for. Intel's plugin must open a device's lock file for writing, and on a car the device
 * CarPlay uses has one that CarPlay's side made and only its owner can write, usually after the player has dropped root. So a process
 * stays root for this alone: given a device's name, it lets others read and write that device's lock file, which changes nothing
 * for its owner and lasts until a restart empties /run. It takes only a plain name, and only a plain file: uid 3920 can write in
 * that folder, so a link there could point at anything. It never makes a file, and answers what it found, for the log. */
static void locks_serve(int fd) {
    const char *run = getenv("YTAUDIO_RUN");
    char name[128], file[160], path[256], answer[120];
    for (;;) {
        ssize_t got = read(fd, name, sizeof name - 1);
        if (got <= 0) _exit(0);
        name[got] = 0;
        snprintf(answer, sizeof answer, "refused");
        if (audio_device_score(name) != AUDIO_SCORE_NEVER && audio_lock_file(name, file, sizeof file) &&
            snprintf(path, sizeof path, "%s/%s", run ? run : "/run/smartx", file) < (int)sizeof path) {
            struct stat st;
            int f = open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
            if (f < 0) {
                snprintf(answer, sizeof answer, "%s", strerror(errno));
            } else {
                if (fstat(f, &st) < 0 || !S_ISREG(st.st_mode) || st.st_nlink != 1) snprintf(answer, sizeof answer, "not a plain file");
                else if (fchmod(f, (st.st_mode & 07777) | 0666) < 0) snprintf(answer, sizeof answer, "%s", strerror(errno));
                else snprintf(answer, sizeof answer, "opened up, it was owner %u:%u, mode %04o", (unsigned)st.st_uid, (unsigned)st.st_gid, (unsigned)(st.st_mode & 07777));
                close(f);
            }
        }
        if (write(fd, answer, strlen(answer)) < 0) _exit(0);
    }
}

static void locks_start(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sv) < 0) {
        LOG("the sound's root half: %s", strerror(errno));
        return;
    }
    fflush(NULL);
    pid_t pid = fork();
    if (pid == 0) {
        for (int fd = 3; fd < 1024; fd++) if (fd != sv[1]) close(fd);
        locks_serve(sv[1]);
    }
    close(sv[1]);
    if (pid < 0) {
        LOG("the sound's root half: %s", strerror(errno));
        close(sv[0]);
        return;
    }
    locks_fd = sv[0];
}
#endif

/* What only root can do, before the drop: the socket's group, the runtime files, the resolver's namespace. */
static int privileged_setup(int lfd) {
    struct group *gr = cfg.sock_group ? getgrnam(cfg.sock_group) : NULL;
    if (gr) {
        if (chown(cfg.ctl, 0, gr->gr_gid) < 0) LOG("chown %s: %s", cfg.ctl, strerror(errno));
    } else {
        LOG("no group %s: only root can reach the socket", cfg.sock_group ? cfg.sock_group : "(none)");
    }
    if (cfg.cache) {
        (void)mkdir(cfg.cache, 0755);
        if (chown(cfg.cache, cfg.uid, cfg.gid) < 0) LOG("chown %s: %s", cfg.cache, strerror(errno));
    }
    if (cfg.state) {       /* the signed-in account's tokens: the player's alone */
        (void)mkdir(cfg.state, 0700);
        if (chown(cfg.state, cfg.uid, cfg.gid) < 0) LOG("chown %s: %s", cfg.state, strerror(errno));
    }
    if (cfg.log_dir) {
        char old[sizeof log_path + 16];
        (void)mkdir(cfg.log_dir, 0755);
        if (chown(cfg.log_dir, cfg.uid, cfg.gid) < 0) LOG("chown %s: %s", cfg.log_dir, strerror(errno));
        snprintf(old, sizeof old, "%s/ytplay.log", cfg.log_dir);
        if (chown(old, cfg.uid, cfg.gid) < 0 && errno != ENOENT) LOG("chown %s: %s", old, strerror(errno));
    }
    gid_t groups[16];
    if (cfg.audio_helper) hold_drop(lfd);
    int n_groups = cfg.audio_helper ? audio_groups(groups, 16) : 0;
#ifdef __linux__
    if (cfg.audio_helper) locks_start();
    if (cfg.resolv) {
        int fd = open(cfg.resolv, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0644);
        if (fd < 0 || fchown(fd, cfg.uid, cfg.gid) < 0) LOG("%s: %s", cfg.resolv, strerror(errno));
        if (fd >= 0) close(fd);
        /* no BindReadOnlyPaths= in the unit: systemd 237 fails the whole unit when the file does not exist yet */
        if (unshare(CLONE_NEWNS) < 0 || mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL) < 0 ||
            mount(cfg.resolv, "/etc/resolv.conf", NULL, MS_BIND, NULL) < 0) {
            LOG("resolv.conf not bound: %s", strerror(errno));
        }
    }
    prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
#endif
    if (setgroups((size_t)n_groups, n_groups ? groups : NULL) < 0 || setgid(cfg.gid) < 0 || setuid(cfg.uid) < 0) {
        LOG("dropping root: %s", strerror(errno));
        return -1;
    }
    if (setuid(0) == 0) { LOG("root could be taken back"); return -1; }
    return 0;
}

static volatile sig_atomic_t stopping;
static void on_term(int s) { (void)s; stopping = 1; }

static int usage(void) {
    fprintf(stderr, "usage: ytplay --ffmpeg PATH --resolver 'CMD ARG...' [--ctl SOCK] [--ring FILE] [--uid N --gid N]\n"
                    "              [--lease FILE --resolv FILE] [--cache DIR] [--state DIR] [--ca-file FILE] [--sock-group NAME] [--allow-file]\n"
                    "              [--audio-helper PATH] [--boot-wait SECONDS] [--log DIR] [--log-shipper 'CMD ARG...']\n");
    return 2;
}

int main(int argc, char **argv) {
    for (int i = 1; i < argc; i++) {
        const char *a = argv[i];
        const char *v = i + 1 < argc ? argv[i + 1] : NULL;
#define OPT(name, field) if (!strcmp(a, name)) { if (!v) return usage(); cfg.field = v; i++; continue; }
        OPT("--ctl", ctl) OPT("--ring", ring) OPT("--ffmpeg", ffmpeg) OPT("--resolver", resolver)
        OPT("--lease", lease) OPT("--resolv", resolv) OPT("--cache", cache) OPT("--state", state) OPT("--sock-group", sock_group)
        OPT("--ca-file", ca_file) OPT("--audio-helper", audio_helper) OPT("--log", log_dir) OPT("--log-shipper", log_shipper)
        if (!strcmp(a, "--uid")) { if (!v) return usage(); cfg.uid = (uid_t)atoi(v); cfg.drop = 1; i++; continue; }
        if (!strcmp(a, "--gid")) { if (!v) return usage(); cfg.gid = (gid_t)atoi(v); i++; continue; }
        if (!strcmp(a, "--boot-wait")) { if (!v) return usage(); cfg.boot_wait = atoi(v); i++; continue; }
        if (!strcmp(a, "--allow-file")) { cfg.allow_file = 1; continue; }
        return usage();
    }
    if (!cfg.ffmpeg || !cfg.resolver) return usage();

    char *res = strdup(cfg.resolver), *rp = res, *tok;
    while ((tok = next_token(&rp)) && resolver_argc < MAX_ARGS / 2 - 1) resolver_args[resolver_argc++] = tok;
    if (!resolver_argc) return usage();
    if (cfg.log_shipper) {
        char *sp = strdup(cfg.log_shipper);
        while ((tok = next_token(&sp)) && shipper_argc < MAX_ARGS / 2 - 1) shipper_args[shipper_argc++] = tok;
    }

    signal(SIGPIPE, SIG_IGN);
    signal(SIGTERM, on_term);
    signal(SIGINT, on_term);
    setvbuf(stderr, NULL, _IOLBF, 0);

    /* a dropped player keeps the file open: it stays root's, which the renderer accepts */
    if (ring_open(&ring, cfg.ring, 1280, 720) < 0) { LOG("%s: %s", cfg.ring, strerror(errno)); return 1; }
    if (ring_format(&ring, 1280, 720, 1, 0) < 0) return 1;
    int lfd = make_listener();
    if (lfd < 0) return 1;
    if (cfg.drop && getuid() == 0 && privileged_setup(lfd) < 0) return 1;
    log_open();
    lease_poll();
    double next_lease = now_s() + LEASE_POLL_S, next_stats = 0;
    int logged_state = -1, logged_au = -1;
    LOG("version %s, uid %d, listening on %s, frames in %s, sound helper %s", YTPLAY_VERSION, (int)getuid(), cfg.ctl, cfg.ring,
        cfg.audio_helper ? cfg.audio_helper : "none");
    if (held_until) LOG("held the drop for the sound's files, %.1f s after boot for %.1f s, until %s", held_at, held_s, held_until);
    gid_t kept[16];
    int n_kept = getgroups(16, kept);
    for (int i = 0; i < n_kept; i++) LOG("kept group %u", (unsigned)kept[i]);

    while (!stopping) {
        double now = now_s();
        struct pollfd fds[MAX_CLIENTS + MAX_JOBS + 4];
        client_t *pc[MAX_CLIENTS];
        job_t *pj[MAX_JOBS];
        nfds_t n = 0;
        fds[n].fd = lfd;
        fds[n++].events = n_clients < MAX_CLIENTS ? POLLIN : 0;
        int ff_at = -1;
        if (pl.ff_fd >= 0 && pl.q_count < QUEUE_FRAMES && pl.state != ST_ERROR) {
            ff_at = (int)n;
            fds[n].fd = pl.ff_fd;
            fds[n++].events = POLLIN;
        }
        int au_at = -1;
        if (au.st_fd >= 0) {
            au_at = (int)n;
            fds[n].fd = au.st_fd;
            fds[n++].events = POLLIN;
        }
        int c0 = (int)n, nc = 0;
        for (client_t *c = clients; c && nc < MAX_CLIENTS; c = c->next) {
            pc[nc++] = c;
            fds[n].fd = c->fd;
            fds[n++].events = (short)((c->in_len < sizeof c->in ? POLLIN : 0) | (c->out_len ? POLLOUT : 0));
        }
        int j0 = (int)n, nj = 0;
        for (job_t *j = jobs; j && nj < MAX_JOBS; j = j->next) {
            if (j->pid > 0) {
                pj[nj++] = j;
                fds[n].fd = j->fd;
                fds[n++].events = POLLIN;
            }
        }
        double wait = pl_wait(now);
        int r = poll(fds, n, (int)(wait * 1000 + 0.999));
        if (r < 0 && errno != EINTR) { LOG("poll: %s", strerror(errno)); break; }
        now = now_s();

        if (r > 0) {
            if (fds[0].revents & POLLIN) {
                int fd = accept(lfd, NULL, NULL);
                if (fd >= 0) {
                    client_t *c = calloc(1, sizeof *c);
                    if (c) {
                        set_nonblock_cloexec(fd);
                        c->fd = fd;
                        c->next = clients;
                        clients = c;
                        n_clients++;
                    } else {
                        close(fd);
                    }
                }
            }
            if (ff_at >= 0 && (fds[ff_at].revents & (POLLIN | POLLHUP | POLLERR))) pl_read();
            if (au_at >= 0 && (fds[au_at].revents & (POLLIN | POLLHUP | POLLERR))) au_read(now);
            for (int i = 0; i < nc; i++) {
                client_t *c = pc[i];
                short re = fds[c0 + i].revents;
                if (re & POLLOUT) client_flush(c);
                if (re & POLLIN) {
                    ssize_t got = recv(c->fd, c->in + c->in_len, sizeof c->in - c->in_len, 0);
                    if (got > 0) { c->in_len += (size_t)got; client_lines(c); }
                    else if (got == 0 || (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR)) c->closing = 1;
                } else if (re & (POLLHUP | POLLERR)) {
                    c->closing = 1;
                }
            }
            for (int i = 0; i < nj; i++) {
                if (fds[j0 + i].revents & (POLLIN | POLLHUP | POLLERR)) job_read(pj[i]);
            }
        }
        client_t *c = clients;
        while (c) {
            client_t *next = c->next;
            if (c->closing) client_close(c);
            c = next;
        }
        jobs_pump(now);
        pl_read();
        pl_tick(now_s());
        au_follow(now_s());
        ls_tick(now_s());
        if (pl.state != logged_state || au.state != logged_au) {
            LOG("state %s, sound %s, at %.3f", STATE_NAME[pl.state], AU_NAME[au.state], pl.state == ST_IDLE ? 0.0 : pl_pos());
            logged_state = pl.state;
            logged_au = au.state;
        }
        if (pl.state == ST_PLAYING && now >= next_stats) {
            LOG("stats: at %.3f, frames %llu, dropped %llu, queue %u, sound %s on %s, written %llu, in device %ld, drift %.3f, underruns %u",
                pl_pos(), (unsigned long long)pl.presented, (unsigned long long)pl.dropped, pl.q_count, AU_NAME[au.state], au.device,
                (unsigned long long)au.written, au.delay, au.drift, au.underruns);
            next_stats = now + STATS_S;
        }
        if (now >= next_lease) {
            lease_poll();
            next_lease = now + LEASE_POLL_S;
        }
    }

    ff_kill();
    for (job_t *j = jobs; j; j = j->next) if (j->pid > 0) kill(j->pid, SIGKILL);
    if (ls.pid > 0) kill(ls.pid, SIGKILL);
    (void)unlink(cfg.ctl);
    (void)unlink(cfg.ring);   /* a dropped player cannot: the unit's ExecStopPost does */
    ring_close(&ring);
    return 0;
}
