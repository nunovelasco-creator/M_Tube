#include "util.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>

/* Where key's value starts, or NULL. The key is looked for as "key" followed by a colon, outside any string value:
   a title that holds the words "url": must not be taken for the key. */
static const char *value_of(const char *json, const char *key) {
    size_t klen = strlen(key);
    const char *p = json;
    int in_str = 0, at_key = 0;
    while (*p) {
        if (!in_str) {
            if (*p == '"') {
                if (at_key && !strncmp(p + 1, key, klen) && p[1 + klen] == '"') {
                    const char *q = p + 2 + klen;
                    while (*q == ' ') q++;
                    if (*q == ':') {
                        q++;
                        while (*q == ' ') q++;
                        return q;
                    }
                }
                in_str = 1;
            } else if (*p == '{' || *p == ',') {
                at_key = 1;
                p++;
                continue;
            } else if (*p != ' ') {
                at_key = 0;
            }
        } else if (*p == '\\' && p[1]) {
            p++;
        } else if (*p == '"') {
            in_str = 0;
            at_key = 0;
        }
        p++;
    }
    return NULL;
}

int json_raw(const char *json, const char *key, char *out, size_t cap) {
    const char *v = value_of(json, key);
    if (!v || !cap) return 0;
    size_t n = 0;
    if (*v == '"') {
        v++;
        while (*v && *v != '"') {
            if (*v == '\\' && v[1]) {
                if (n + 2 < cap) { out[n++] = v[0]; out[n++] = v[1]; }
                v += 2;
                continue;
            }
            if (n + 1 < cap) out[n++] = *v;
            v++;
        }
    } else {
        while (*v && *v != ',' && *v != '}' && *v != ']' && *v != ' ') {
            if (n + 1 < cap) out[n++] = *v;
            v++;
        }
    }
    out[n] = 0;
    return 1;
}

double json_num(const char *json, const char *key, double def) {
    char tok[64];
    if (!json_raw(json, key, tok, sizeof tok) || !tok[0]) return def;
    char *end;
    double d = strtod(tok, &end);
    return end == tok || *end ? def : d;
}

int json_str(const char *json, const char *key, char *out, size_t cap) {
    if (!json_raw(json, key, out, cap)) return 0;
    char *w = out;
    for (const char *r = out; *r; r++) {
        if (*r == '\\' && (r[1] == '"' || r[1] == '\\' || r[1] == '/')) r++;
        *w++ = *r;
    }
    *w = 0;
    return 1;
}

void json_escape(const char *s, char *out, size_t cap) {
    size_t n = 0;
    if (!cap) return;
    for (; *s; s++) {
        unsigned char c = (unsigned char)*s;
        char esc[8];
        size_t k;
        if (c == '"' || c == '\\') { esc[0] = '\\'; esc[1] = (char)c; k = 2; }
        else if (c < 0x20) { snprintf(esc, sizeof esc, "\\u%04x", c); k = 6; }
        else { esc[0] = (char)c; k = 1; }
        if (n + k >= cap) break;
        memcpy(out + n, esc, k);
        n += k;
    }
    out[n] = 0;
}

static uint32_t even16(double v) {
    uint32_t x = (uint32_t)v & ~1u;
    return x < 16 ? 16 : x;
}

void fit_dims(uint32_t sw, uint32_t sh, uint32_t cap_w, uint32_t cap_h, uint32_t *w, uint32_t *h) {
    if (!sw || !sh) { *w = cap_w; *h = cap_h; return; }
    double k = 1.0;
    if ((double)cap_w / sw < k) k = (double)cap_w / sw;
    if ((double)cap_h / sh < k) k = (double)cap_h / sh;
    *w = even16(sw * k);
    *h = even16(sh * k);
}

int is_video_id(const char *s) {
    size_t n = 0;
    for (; s[n]; n++) {
        if (!isalnum((unsigned char)s[n]) && s[n] != '_' && s[n] != '-') return 0;
    }
    return n == 11;
}

int is_page_url(const char *s) {
    static const char *const hosts[] = { "https://www.youtube.com/", "https://youtube.com/", "https://m.youtube.com/",
                                         "https://music.youtube.com/", "https://youtu.be/" };
    for (size_t i = 0; i < sizeof hosts / sizeof *hosts; i++) {
        if (!strncmp(s, hosts[i], strlen(hosts[i]))) return 1;
    }
    return 0;
}

int media_kind(const char *s) {
    if (is_page_url(s)) return 0;
    if (!strncmp(s, "https://", 8)) return 1;
    if (!strncmp(s, "file://", 7) || s[0] == '/') return 2;
    return 0;
}

size_t lease_to_resolv(const char *lease, char *out, size_t cap) {
    size_t n = 0;
    out[0] = 0;
    const char *p = strstr(lease, "\"dns\"");
    if (!p) return 0;
    p = strchr(p, '[');
    if (!p) return 0;
    const char *end = strchr(p, ']');
    if (!end) return 0;
    while (p < end) {
        const char *a = memchr(p, '"', (size_t)(end - p));
        if (!a) break;
        a++;
        const char *b = memchr(a, '"', (size_t)(end - a));
        if (!b) break;
        size_t len = (size_t)(b - a);
        int ok = len > 0 && len < 46;
        for (size_t i = 0; ok && i < len; i++) {
            char c = a[i];
            ok = isxdigit((unsigned char)c) || c == '.' || c == ':';
        }
        if (ok) {
            int w = snprintf(out + n, cap - n, "nameserver %.*s\n", (int)len, a);
            if (w < 0 || (size_t)w >= cap - n) break;
            n += (size_t)w;
        }
        p = b + 1;
    }
    return n;
}

char *next_token(char **line) {
    char *p = *line;
    while (*p == ' ') p++;
    if (!*p) { *line = p; return NULL; }
    char *t = p;
    while (*p && *p != ' ') p++;
    if (*p) *p++ = 0;
    *line = p;
    return t;
}

static int has_word(const char *s, const char *word) {
    size_t n = strlen(word);
    for (; *s; s++) if (!strncasecmp(s, word, n)) return 1;
    return 0;
}

int audio_device_score(const char *name) {
    /* calls and warnings first: a video must never get in their way, whatever else the name says. On a car the names also say the
     * format, as in CarPlayMain_Mono_CF_24_MONO: what cannot take 48 kHz stereo only refuses, and CarPlay's alternate channel is its
     * spoken directions and Siri. */
    static const char *const never[] = { "pdc", "park", "gong", "chime", "warn", "alert", "ecall", "sos", "emerg", "phone",
        "telephon", "hfp", "handsfree", "call", "voice", "speech", "_mic", "mic_", "micro", "capture", "dsnoop", "null",
        "loop", "modem", "uplink", "surround", "iec958", "spdif", "hdmi", "pulse", "jack", "oss", "upmix", "vdownmix",
        "lavrate", "samplerate", "speex", "mono", "_24_", "alternate", NULL };
    /* no "stereo": on a car nearly every device has it in its name, whatever it carries */
    static const struct { const char *word; int score; } good[] = { { "carplay", 4 }, { "airplay", 4 }, { "media", 3 },
        { "entertain", 3 }, { "music", 3 }, { NULL, 0 } };
    for (int i = 0; never[i]; i++) if (has_word(name, never[i])) return AUDIO_SCORE_NEVER;
    int best = AUDIO_SCORE_ASK;
    for (int i = 0; good[i].word; i++) if (good[i].score > best && has_word(name, good[i].word)) best = good[i].score;
    return best;
}

int audio_file_to_pcm(const char *file, char *out, size_t cap) {
    static const char *const ends[] = { "_p.lock", "_p_connection", "_p", NULL };
    size_t len = strlen(file), base = 0;
    for (int i = 0; ends[i] && !base; i++) {
        size_t e = strlen(ends[i]);
        if (len > e && !strcmp(file + len - e, ends[i])) base = len - e;
    }
    if (!base) return 0;
    for (size_t i = 0; i < base; i++) {
        unsigned char c = (unsigned char)file[i];
        if (!isalnum(c) && c != '_' && c != '-' && c != '.') return 0;
    }
    const char *alias = "smartx";
    const char *rest = file;
    size_t rest_len = base;
    if (!strncmp(file, "smartx_", 7) && base > 7) { rest = file + 7; rest_len = base - 7; }
    else if (!strncmp(file, "avb_", 4) && base > 4) { alias = "avb"; rest = file + 4; rest_len = base - 4; }
    int n = snprintf(out, cap, "%s:%.*s", alias, (int)rest_len, rest);
    return n > 0 && (size_t)n < cap;
}

int audio_lock_file(const char *pcm, char *out, size_t cap) {
    size_t alias = !strncmp(pcm, "smartx:", 7) ? 6 : !strncmp(pcm, "avb:", 4) ? 3 : 0;
    const char *rest = pcm + alias + 1;
    if (!alias || !*rest) return 0;
    for (const char *c = rest; *c; c++) {
        if (!isalnum((unsigned char)*c) && *c != '_' && *c != '-' && *c != '.') return 0;
    }
    int n = snprintf(out, cap, "%.*s_%s_p.lock", (int)alias, pcm, rest);
    return n > 0 && (size_t)n < cap;
}

int sound_level(const char *word, int *db) {
    static const struct { const char *name; int db; } levels[] = { { "quiet", -30 }, { "medium", -20 }, { "loud", -10 }, { NULL, 0 } };
    if (!strcmp(word, "off")) return 0;
    for (int i = 0; levels[i].name; i++) {
        if (!strcmp(word, levels[i].name)) {
            *db = levels[i].db;
            return 1;
        }
    }
    char *end;
    long v = strtol(word, &end, 10);
    if (end == word || *end || v < -60 || v > 0) return -1;
    *db = (int)v;
    return 1;
}

size_t base64_encode(const unsigned char *in, size_t n, char *out) {
    static const char abc[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    char *o = out;
    for (; n >= 3; n -= 3, in += 3) {
        *o++ = abc[in[0] >> 2];
        *o++ = abc[(in[0] & 3) << 4 | in[1] >> 4];
        *o++ = abc[(in[1] & 15) << 2 | in[2] >> 6];
        *o++ = abc[in[2] & 63];
    }
    if (n) {
        *o++ = abc[in[0] >> 2];
        *o++ = abc[(in[0] & 3) << 4 | (n == 2 ? in[1] >> 4 : 0)];
        *o++ = n == 2 ? abc[(in[1] & 15) << 2] : '=';
        *o++ = '=';
    }
    return (size_t)(o - out);
}
