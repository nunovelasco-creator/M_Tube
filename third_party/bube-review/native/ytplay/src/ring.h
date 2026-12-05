/*
 * The I420 frame file mgu-render reads (native/mgu-render/PROTOCOL.md, "Video"): a 64-byte header, then nslot frames
 * of w x h x 3/2 bytes. The writer fills slot (slot + 1) % nslot, then sets slot, then seq + 1.
 */
#ifndef YTPLAY_RING_H
#define YTPLAY_RING_H

#include <stddef.h>
#include <stdint.h>

#define RING_MAGIC 0x4656474du  /* "MGVF" */
#define RING_VERSION 1u
#define RING_HEADER 64u
#define RING_SLOTS 3u

/* header words */
enum { RW_MAGIC, RW_VERSION, RW_W, RW_H, RW_SEQ, RW_SLOT, RW_NSLOT, RW_MATRIX, RW_RANGE };

typedef struct {
    int fd;
    uint8_t *map;
    size_t size;
    size_t frame;       /* bytes of the current format's frame */
    uint32_t w, h;
    uint32_t max_w, max_h;
} ring_t;

/* w, h as PROTOCOL.md bounds them: even, 16..2048 */
int ring_dims_ok(uint32_t w, uint32_t h);

/* Creates path afresh, sized for 3 slots of max_w x max_h. The file stays open: it belongs to whoever opened it (the
   renderer accepts root), and the writer may drop root afterwards. -1 with errno. */
int ring_open(ring_t *r, const char *path, uint32_t max_w, uint32_t max_h);

/* The format of the frames from now on (matrix 0 BT.601, 1 BT.709; range 0 limited, 1 full). seq carries on, so the
   renderer sees a new frame. -1 when w, h are out of bounds or do not fit. */
int ring_format(ring_t *r, uint32_t w, uint32_t h, uint32_t matrix, uint32_t range);

/* One frame of r->frame bytes: the next slot, then slot, then seq. */
void ring_write(ring_t *r, const uint8_t *i420);

void ring_close(ring_t *r);

#endif
