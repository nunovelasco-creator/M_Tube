/*
 * Stands in for the unit's libasound in the tests: the functions ytaudio loads, writing what they were asked to a log.
 *
 *   FAKE_ALSA_LOG      a text log of opens, closes, drops and drains
 *   FAKE_ALSA_PCM      every sample written, appended raw
 *   FAKE_ALSA_BUSY     names (comma separated) whose open says busy, as Intel's plugin does for a second opener
 *   FAKE_ALSA_MISSING  names whose open says no such device
 *   FAKE_ALSA_FUSSY    names that refuse 48 kHz stereo themselves, so only plug:'name' works
 *   FAKE_ALSA_HANG     names on which a write never returns
 *   FAKE_ALSA_CRASH    names on which a write crashes
 *   FAKE_ALSA_HINTS    what ALSA's configuration lists
 *   FAKE_ALSA_SPEED    how much faster than 48 kHz this device runs
 *   FAKE_ALSA_LOCKS    a folder: smartx: and avb: devices then treat their lock file there as Intel's plugin does
 *   FAKE_ALSA_DEAF     names nothing reads: they take a buffer's worth, and then no more
 *   FAKE_ALSA_DEAF_AT  all devices stop being read this many seconds after their first sample
 *   FAKE_ALSA_SLOW_OPEN  how many seconds an open takes
 *
 * Blocking, a write takes as long as its frames would take to play, as a real device's does. Not blocking, it takes what there
 * is room for in a 200 ms buffer. Silence before the first sound of an open is not kept in FAKE_ALSA_PCM.
 */
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#define BUFFER_FRAMES 9600

typedef struct snd_pcm {
    char name[256];
    double t0, total;
    int nonblock, lock_fd, spoke;
} snd_pcm_t;

static void note(const char *what, const char *name) {
    const char *path = getenv("FAKE_ALSA_LOG");
    if (!path) return;
    FILE *f = fopen(path, "a");
    if (!f) return;
    fprintf(f, "%s %s\n", what, name);
    fclose(f);
}

static int listed(const char *var, const char *name) {
    const char *list = getenv(var);
    if (!list) return 0;
    size_t n = strlen(name);
    for (const char *p = list; (p = strstr(p, name)); p += n) {
        if ((p == list || p[-1] == ',') && (p[n] == ',' || !p[n])) return 1;
    }
    return 0;
}

/* As IasAlsaSmartXConnector::connectToSmartX does: the failed open really does come back as -1, not as -errno. */
static int lock_take(const char *name, int *out) {
    const char *dir = getenv("FAKE_ALSA_LOCKS");
    const char *colon = strchr(name, ':');
    *out = -1;
    if (!dir || !colon || (strncmp(name, "smartx:", 7) && strncmp(name, "avb:", 4))) return 0;
    char path[512];
    snprintf(path, sizeof path, "%s/%.*s_%s_p.lock", dir, (int)(colon - name), name, colon + 1);
    int fd = open(path, O_CREAT | O_RDWR | O_SYNC, 0660);
    if (fd < 0) return fd;
    if (lockf(fd, F_TLOCK, 0) != 0) {
        close(fd);
        return -EBUSY;
    }
    pid_t me = getpid();
    if (write(fd, &me, sizeof me) < 0) {
        close(fd);
        return -EINVAL;
    }
    *out = fd;
    return 0;
}

int snd_pcm_open(snd_pcm_t **out, const char *name, int stream, int mode) {
    (void)stream;
    (void)mode;
    note("open", name);
    const char *slow = getenv("FAKE_ALSA_SLOW_OPEN");
    if (slow) {
        double s = atof(slow);
        struct timespec t = { (time_t)s, (long)((s - (double)(time_t)s) * 1e9) };
        nanosleep(&t, NULL);
    }
    if (listed("FAKE_ALSA_BUSY", name)) return -EBUSY;
    if (listed("FAKE_ALSA_MISSING", name)) return -ENODEV;
    int lock_fd, r = lock_take(name, &lock_fd);
    if (r < 0) return r;
    snd_pcm_t *p = calloc(1, sizeof *p);
    if (!p) return -ENOMEM;
    snprintf(p->name, sizeof p->name, "%s", name);
    p->lock_fd = lock_fd;
    p->nonblock = (mode & 1) != 0;
    *out = p;
    return 0;
}

int snd_pcm_close(snd_pcm_t *p) {
    note("close", p->name);
    if (p->lock_fd >= 0) {
        if (ftruncate(p->lock_fd, 0) < 0) note("truncate failed", p->name);
        close(p->lock_fd);
    }
    free(p);
    return 0;
}

int snd_pcm_nonblock(snd_pcm_t *p, int on) {
    p->nonblock = on;
    return 0;
}

int snd_pcm_set_params(snd_pcm_t *p, int format, int access, unsigned channels, unsigned rate, int resample, unsigned latency) {
    (void)resample;
    (void)latency;
    if (format != 2 || access != 3 || channels != 2 || rate != 48000) return -EINVAL;
    if (listed("FAKE_ALSA_FUSSY", p->name)) return -EINVAL;
    return 0;
}

int snd_pcm_get_params(snd_pcm_t *p, unsigned long *buffer, unsigned long *period) {
    (void)p;
    *buffer = BUFFER_FRAMES;
    *period = 2400;
    return 0;
}

static double clock_now(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return (double)now.tv_sec + (double)now.tv_nsec / 1e9;
}

/* How much the device has read so far. */
static double played(const snd_pcm_t *p, double at) {
    if (p->total == 0 || listed("FAKE_ALSA_DEAF", p->name)) return 0;
    const char *speed = getenv("FAKE_ALSA_SPEED"), *deaf = getenv("FAKE_ALSA_DEAF_AT");
    double t = at - p->t0;
    if (deaf && t > atof(deaf)) t = atof(deaf);
    double n = t * 48000.0 * (speed ? atof(speed) : 1.0);
    return n < p->total ? n : p->total;
}

long snd_pcm_writei(snd_pcm_t *p, const void *data, unsigned long frames) {
    if (listed("FAKE_ALSA_HANG", p->name)) for (;;) pause();
    if (listed("FAKE_ALSA_CRASH", p->name)) kill(getpid(), SIGKILL);
    double at = clock_now();
    if (p->nonblock) {
        double room = BUFFER_FRAMES - (p->total - played(p, at));
        if (room < 1) return -EAGAIN;
        if ((double)frames > room) frames = (unsigned long)room;
    }
    const char *path = getenv("FAKE_ALSA_PCM");
    for (unsigned long i = 0; !p->spoke && i < frames * 2; i++) p->spoke = ((const short *)data)[i] != 0;
    if (path && p->spoke) {
        FILE *f = fopen(path, "ab");
        if (f) {
            fwrite(data, 4, frames, f);
            fclose(f);
        }
    }
    if (p->total == 0) p->t0 = at;
    p->total += (double)frames;
    if (p->nonblock) return (long)frames;
    /* against the clock since the open, so sleeping late now and then does not add up */
    const char *speed = getenv("FAKE_ALSA_SPEED");
    double wait = p->t0 + p->total / 48000.0 / (speed ? atof(speed) : 1.0) - at;
    if (wait > 0) {
        struct timespec t = { (time_t)wait, (long)((wait - (double)(time_t)wait) * 1e9) };
        nanosleep(&t, NULL);
    }
    return (long)frames;
}

int snd_pcm_recover(snd_pcm_t *p, int err, int silent) {
    (void)p;
    (void)silent;
    return err == -EPIPE ? 0 : err;
}

int snd_pcm_drop(snd_pcm_t *p) {
    note("drop", p->name);
    return 0;
}

int snd_pcm_drain(snd_pcm_t *p) {
    note("drain", p->name);
    return 0;
}

int snd_pcm_delay(snd_pcm_t *p, long *delay) {
    *delay = (long)(p->total - played(p, clock_now()));
    return 0;
}

const char *snd_strerror(int err) {
    switch (-err) {
    case EBUSY: return "Device or resource busy";
    case ENODEV: return "No such device";
    case EINVAL: return "Invalid argument";
    case EPERM: return "Operation not permitted";
    case EAGAIN: return "Resource temporarily unavailable";
    default: return "Some error";
    }
}

int snd_device_name_hint(int card, const char *iface, void ***hints) {
    (void)card;
    (void)iface;
    const char *list = getenv("FAKE_ALSA_HINTS");
    char *copy = strdup(list ? list : "");
    char **out = calloc(64, sizeof *out);
    int n = 0;
    for (char *t = strtok(copy, ","); t && n < 63; t = strtok(NULL, ",")) out[n++] = strdup(t);
    free(copy);
    *hints = (void **)out;
    return 0;
}

char *snd_device_name_get_hint(const void *hint, const char *id) {
    return strcmp(id, "NAME") ? NULL : strdup(hint);
}

int snd_device_name_free_hint(void **hints) {
    for (void **h = hints; *h; h++) free(*h);
    free(hints);
    return 0;
}
