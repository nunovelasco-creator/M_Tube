/* Small pure helpers of the player: no I/O, so test/test_util.c covers them. */
#ifndef YTPLAY_UTIL_H
#define YTPLAY_UTIL_H

#include <stddef.h>
#include <stdint.h>

/* The value of "key" in a flat one-line JSON object, as a raw token: a string's text between its quotes (escapes left
   as they are), a number's or literal's characters. 1 found (out is NUL-terminated, cut to cap), 0 not found. */
int json_raw(const char *json, const char *key, char *out, size_t cap);
/* The number at "key", or def. */
double json_num(const char *json, const char *key, double def);
/* The string at "key" with \" \\ \/ undone (a URL never holds other escapes): 1 found, 0 not. */
int json_str(const char *json, const char *key, char *out, size_t cap);

/* Writes s into out as JSON string content (no quotes around it), cut to cap; always NUL-terminated. */
void json_escape(const char *s, char *out, size_t cap);

/* The output size for a source of sw x sh fitted into cap_w x cap_h: never larger than the source, aspect kept, both
   even, at least 16. sw or sh 0 (unknown): the cap itself. */
void fit_dims(uint32_t sw, uint32_t sh, uint32_t cap_w, uint32_t cap_h, uint32_t *w, uint32_t *h);

/* n bytes as base64 in out, which has room for 4 * ((n + 2) / 3) characters and gets no NUL. Returns how many it wrote. */
size_t base64_encode(const unsigned char *in, size_t n, char *out);

/* A video id (11 of A-Za-z0-9_-): 1 or 0. */
int is_video_id(const char *s);
/* What `play` may go to ffmpeg with unresolved: 1 for https://, 2 for a local file (file:// or an absolute path; only
   with --allow-file), 0 for anything else, which is a thing for the resolver to look at. */
int media_kind(const char *s);
/* A page address of the resolver's: a youtube.com or youtu.be https URL. */
int is_page_url(const char *s);

/* The DNS servers of a lease (/run/mgu-uplink/lease.json: "dns":["1.1.1.1","8.8.8.8"]) as resolv.conf text: 0 when it
   holds none. Only dotted or colon addresses are taken. */
size_t lease_to_resolv(const char *lease, char *out, size_t cap);

/* The next token of *line (space separated), or NULL; *line moves past it. */
char *next_token(char **line);

/* What a sound device's name says about it. NEVER carries something that matters more than a video (calls, warnings,
   parking sensors), or is no output at all: it is not touched without being asked for by name. ASK is unknown: a scan tries it,
   the player does not. From LIKELY up the player may open it by itself, higher first. */
enum { AUDIO_SCORE_NEVER = 0, AUDIO_SCORE_ASK = 1, AUDIO_SCORE_LIKELY = 2 };
int audio_device_score(const char *name);

/* The ALSA name of a playback device of Intel's plugin, from the name of one of its files (in /run/smartx or /dev/shm):
   smartx_media_p, smartx_media_p.lock, smartx_media_p_connection and avb_stereo_0_p become smartx:media and avb:stereo_0.
   1 found, 0 not such a file. */
int audio_file_to_pcm(const char *file, char *out, size_t cap);

/* The other way, for the lock file only: smartx:media becomes smartx_media_p.lock, a file name and never a path. 1 done, 0 if this is
   no device of Intel's plugin, or its name is not plain enough to go near a file name. */
int audio_lock_file(const char *pcm, char *out, size_t cap);

/* A sound level as the socket takes it: off, quiet, medium, loud, or a number of dB from -60 to 0. 0 for off, 1 with *db set,
   -1 for anything else. */
int sound_level(const char *word, int *db);

#endif
