#include "ring.h"

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>

static uint32_t *words(ring_t *r) { return (uint32_t *)r->map; }

int ring_dims_ok(uint32_t w, uint32_t h) {
    return w >= 16 && h >= 16 && w <= 2048 && h <= 2048 && !(w & 1) && !(h & 1);
}

int ring_open(ring_t *r, const char *path, uint32_t max_w, uint32_t max_h) {
    memset(r, 0, sizeof *r);
    r->fd = -1;
    if (!ring_dims_ok(max_w, max_h)) { errno = EINVAL; return -1; }
    size_t size = RING_HEADER + (size_t)max_w * max_h * 3 / 2 * RING_SLOTS;
    (void)unlink(path);
    /* 0644: the renderer runs as root and opens it read-only; nothing else has a reason to write */
    int fd = open(path, O_RDWR | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);
    if (fd < 0) return -1;
    if (ftruncate(fd, (off_t)size) < 0) { int e = errno; close(fd); unlink(path); errno = e; return -1; }
    void *m = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (m == MAP_FAILED) { int e = errno; close(fd); unlink(path); errno = e; return -1; }
    r->fd = fd;
    r->map = m;
    r->size = size;
    r->max_w = max_w;
    r->max_h = max_h;
    return 0;
}

int ring_format(ring_t *r, uint32_t w, uint32_t h, uint32_t matrix, uint32_t range) {
    if (!r->map || !ring_dims_ok(w, h) || (uint64_t)w * h > (uint64_t)r->max_w * r->max_h || matrix > 1 || range > 1) {
        errno = EINVAL;
        return -1;
    }
    uint32_t *u = words(r);
    uint32_t seq = __atomic_load_n(&u[RW_SEQ], __ATOMIC_RELAXED);
    uint32_t slot = __atomic_load_n(&u[RW_SLOT], __ATOMIC_RELAXED);
    memset(u, 0, RING_HEADER);
    u[RW_VERSION] = RING_VERSION;
    u[RW_W] = w;
    u[RW_H] = h;
    u[RW_SLOT] = slot;
    u[RW_NSLOT] = RING_SLOTS;
    u[RW_MATRIX] = matrix;
    u[RW_RANGE] = range;
    __atomic_store_n(&u[RW_SEQ], seq, __ATOMIC_RELEASE);
    __atomic_store_n(&u[RW_MAGIC], RING_MAGIC, __ATOMIC_RELEASE);
    r->w = w;
    r->h = h;
    r->frame = (size_t)w * h * 3 / 2;
    return 0;
}

void ring_write(ring_t *r, const uint8_t *i420) {
    uint32_t *u = words(r);
    uint32_t next = (__atomic_load_n(&u[RW_SLOT], __ATOMIC_RELAXED) + 1) % RING_SLOTS;
    memcpy(r->map + RING_HEADER + next * r->frame, i420, r->frame);
    __atomic_store_n(&u[RW_SLOT], next, __ATOMIC_RELEASE);
    __atomic_add_fetch(&u[RW_SEQ], 1, __ATOMIC_RELEASE);
}

void ring_close(ring_t *r) {
    if (r->map) munmap(r->map, r->size);
    if (r->fd >= 0) close(r->fd);
    r->map = NULL;
    r->fd = -1;
}
