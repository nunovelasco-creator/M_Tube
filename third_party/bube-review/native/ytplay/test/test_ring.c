/* The frame file writer against PROTOCOL.md's rules. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#include "../src/ring.h"

static int fails;
#define CHECK(cond, what) do { if (cond) printf("ok   %s\n", what); else { printf("FAIL %s\n", what); fails++; } } while (0)

static uint32_t word(const ring_t *r, int i) { return ((const uint32_t *)r->map)[i]; }

int main(void) {
    char path[] = "/tmp/ytplay-ring-XXXXXX";
    int tmp = mkstemp(path);
    close(tmp);

    CHECK(ring_dims_ok(1280, 720), "720p is in bounds");
    CHECK(ring_dims_ok(16, 16) && ring_dims_ok(2048, 2048), "the bounds themselves");
    CHECK(!ring_dims_ok(14, 720) && !ring_dims_ok(2050, 720) && !ring_dims_ok(1281, 720) && !ring_dims_ok(1280, 721) &&
          !ring_dims_ok(0, 0), "odd, small and large sizes are refused");

    ring_t r;
    CHECK(ring_open(&r, path, 1281, 720) < 0, "an odd capacity is refused");
    CHECK(ring_open(&r, path, 1280, 720) == 0, "opens a fresh file");
    struct stat st;
    CHECK(stat(path, &st) == 0 && (size_t)st.st_size == 64 + 1280u * 720 * 3 / 2 * 3, "the file holds the header and 3 slots");
    CHECK(st.st_size == 4147264, "3 slots of 720p are 4.1 MB");
    CHECK((st.st_mode & 0777) == 0644, "mode 0644");

    CHECK(ring_format(&r, 1280, 720, 1, 0) == 0, "formats 720p");
    CHECK(word(&r, RW_MAGIC) == RING_MAGIC && word(&r, RW_VERSION) == 1, "magic and version");
    CHECK(word(&r, RW_W) == 1280 && word(&r, RW_H) == 720, "size");
    CHECK(word(&r, RW_NSLOT) == 3 && word(&r, RW_MATRIX) == 1 && word(&r, RW_RANGE) == 0, "slots, BT.709, limited range");
    for (int i = 9; i < 16; i++) CHECK(word(&r, i) == 0, "reserved words are zero");
    CHECK(ring_format(&r, 1920, 1080, 1, 0) < 0, "a size past the capacity is refused");
    CHECK(ring_format(&r, 1280, 719, 1, 0) < 0, "an odd height is refused");
    CHECK(ring_format(&r, 1280, 720, 2, 0) < 0 && ring_format(&r, 1280, 720, 0, 2) < 0, "an unknown matrix or range is refused");
    CHECK(word(&r, RW_W) == 1280, "a refused format leaves the header");

    uint8_t *fr = malloc(r.frame);
    uint32_t seq0 = word(&r, RW_SEQ), slot0 = word(&r, RW_SLOT);
    memset(fr, 0xA5, r.frame);
    ring_write(&r, fr);
    uint32_t slot1 = (slot0 + 1) % 3;
    CHECK(word(&r, RW_SLOT) == slot1 && word(&r, RW_SEQ) == seq0 + 1, "a frame moves slot and seq on");
    CHECK(r.map[64 + slot1 * r.frame] == 0xA5 && r.map[64 + slot1 * r.frame + r.frame - 1] == 0xA5, "it lands whole in the next slot");
    memset(fr, 0x5A, r.frame);
    ring_write(&r, fr);
    ring_write(&r, fr);
    ring_write(&r, fr);
    CHECK(word(&r, RW_SEQ) == seq0 + 4 && word(&r, RW_SLOT) == (slot0 + 4) % 3, "slots wrap at 3, seq counts on");
    CHECK(r.map[64 + slot1 * r.frame] == 0x5A, "the oldest slot is reused");

    /* a smaller video in the same file: seq carries on, so the renderer takes the next frame as new */
    CHECK(ring_format(&r, 640, 360, 1, 0) == 0 && word(&r, RW_SEQ) == seq0 + 4, "a new format keeps seq");
    CHECK(r.frame == 640u * 360 * 3 / 2, "and has its own frame size");
    ring_write(&r, fr);
    CHECK(word(&r, RW_SEQ) == seq0 + 5, "and takes frames");
    free(fr);
    ring_close(&r);

    /* a link in the path is not followed: the file stays what the renderer may open */
    char link[] = "/tmp/ytplay-ring-link-XXXXXX";
    tmp = mkstemp(link);
    close(tmp);
    unlink(link);
    CHECK(symlink(path, link) == 0, "(a link to the old file)");
    CHECK(ring_open(&r, link, 640, 360) == 0 && lstat(link, &st) == 0 && S_ISREG(st.st_mode), "a link at the path is replaced, not followed");
    ring_close(&r);
    unlink(link);
    unlink(path);
    printf("%s\n", fails ? "FAILED" : "all ok");
    return fails != 0;
}
