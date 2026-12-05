#include <stdio.h>
#include <string.h>

#include "../src/util.h"

static int fails;
#define CHECK(cond, what) do { if (cond) printf("ok   %s\n", what); else { printf("FAIL %s\n", what); fails++; } } while (0)

int main(void) {
    char b[256];
    const char *j = "{\"ok\":true,\"title\":\"a \\\"url\\\": b, \\\"width\\\":7\",\"url\":\"https://x/y?a=1\\/2\",\"width\":1280,\"fps\":29.97,\"live\":false}";
    CHECK(json_raw(j, "ok", b, sizeof b) && !strcmp(b, "true"), "a literal");
    CHECK(json_num(j, "width", 0) == 1280, "a number");
    CHECK(json_num(j, "fps", 0) > 29.9, "a fraction");
    CHECK(json_num(j, "nope", -1) == -1, "a missing number gives the default");
    CHECK(json_num(j, "ok", -1) == -1, "a literal is no number");
    CHECK(json_str(j, "url", b, sizeof b) && !strcmp(b, "https://x/y?a=1/2"), "a string, unescaped");
    CHECK(json_raw(j, "title", b, sizeof b) && !strcmp(b, "a \\\"url\\\": b, \\\"width\\\":7"), "a raw string keeps its escapes");
    CHECK(!json_raw(j, "b", b, sizeof b), "words inside a string are no key");
    const char *tricky = "{\"title\":\"\\\"url\\\":\\\"evil\\\",\",\"url\":\"https://real\"}";
    CHECK(json_str(tricky, "url", b, sizeof b) && !strcmp(b, "https://real"), "a key inside a title is not taken for the key");
    char small[4];
    CHECK(json_raw(j, "title", small, sizeof small) && strlen(small) <= 3, "cut to the room there is");

    json_escape("a\"b\\c\nd", b, sizeof b);
    CHECK(!strcmp(b, "a\\\"b\\\\c\\u000ad"), "escapes quotes, backslashes and controls");
    json_escape("abc\"def", small, sizeof small);
    CHECK(!strcmp(small, "abc"), "a cut never splits an escape");

    uint32_t w, h;
    fit_dims(1920, 1080, 1280, 720, &w, &h); CHECK(w == 1280 && h == 720, "1080p into 720p");
    fit_dims(1280, 720, 1280, 720, &w, &h);  CHECK(w == 1280 && h == 720, "720p stays");
    fit_dims(640, 360, 1280, 720, &w, &h);   CHECK(w == 640 && h == 360, "never scaled up");
    fit_dims(1080, 1920, 1280, 720, &w, &h); CHECK(w == 404 && h == 720, "a tall video fits the height, even");
    fit_dims(1920, 800, 1280, 720, &w, &h);  CHECK(w == 1280 && h == 532, "a wide one fits the width, even");
    fit_dims(1921, 1081, 1920, 1080, &w, &h); CHECK(!(w & 1) && !(h & 1), "always even");
    fit_dims(0, 0, 854, 480, &w, &h);        CHECK(w == 854 && h == 480, "unknown: the cap");
    fit_dims(10, 2000, 1280, 720, &w, &h);   CHECK(w == 16 && h == 720, "at least 16");

    CHECK(is_video_id("dQw4w9WgXcQ") && is_video_id("a-b_c-d_e-f"), "ids");
    CHECK(!is_video_id("short") && !is_video_id("dQw4w9WgXcQQ") && !is_video_id("dQw4w9WgX/Q") && !is_video_id(""), "not ids");
    CHECK(is_page_url("https://www.youtube.com/watch?v=x") && is_page_url("https://youtu.be/x") && is_page_url("https://m.youtube.com/x"), "page links");
    CHECK(!is_page_url("http://youtu.be/x") && !is_page_url("https://youtube.com.evil.example/x") && !is_page_url("https://youtu.bevil/x"), "not page links");
    CHECK(media_kind("https://r1.googlevideo.com/x") == 1, "https media");
    CHECK(media_kind("file:///tmp/x.mp4") == 2 && media_kind("/tmp/x.mp4") == 2, "local files");
    CHECK(media_kind("https://youtu.be/x") == 0, "a page is not media");
    CHECK(media_kind("http://a/b") == 0 && media_kind("concat:a|b") == 0 && media_kind("subfile,,start,0,end,0,,:/etc/passwd") == 0 &&
          media_kind("-i") == 0, "other protocols and options are refused");

    char r[128];
    CHECK(lease_to_resolv("{\"interface\":\"x\",\"dns\":[\"1.1.1.1\",\"2606:4700::1111\"],\"router\":\"9.9.9.9\"}", r, sizeof r) > 0 &&
          !strcmp(r, "nameserver 1.1.1.1\nnameserver 2606:4700::1111\n"), "a lease's servers as resolv.conf");
    CHECK(lease_to_resolv("{\"dns\":[]}", r, sizeof r) == 0, "no servers");
    CHECK(lease_to_resolv("{\"router\":\"1.1.1.1\"}", r, sizeof r) == 0, "no dns key");
    CHECK(lease_to_resolv("{\"dns\":[\"1.1.1.1\\nnameserver 6.6.6.6\",\"8.8.8.8\"]}", r, sizeof r) > 0 && !strcmp(r, "nameserver 8.8.8.8\n"),
          "anything but an address is left out");

    char line[] = "  play  abc 12 ";
    char *p = line;
    CHECK(!strcmp(next_token(&p), "play") && !strcmp(next_token(&p), "abc") && !strcmp(next_token(&p), "12") && !next_token(&p), "tokens");

    CHECK(audio_device_score("smartx:carplay") > audio_device_score("smartx:media"), "CarPlay's own device comes first");
    CHECK(audio_device_score("smartx:media") >= AUDIO_SCORE_LIKELY, "a media device may be opened by itself");
    CHECK(audio_device_score("pcmEntertainment_p") >= AUDIO_SCORE_LIKELY, "whatever its case");
    CHECK(audio_device_score("smartx:navi") == AUDIO_SCORE_ASK, "an unknown name only when asked");
    CHECK(audio_device_score("default") == AUDIO_SCORE_ASK, "the default device too");
    CHECK(audio_device_score("hw:0,0") == AUDIO_SCORE_ASK, "a raw device too");
    const char *const never[] = { "smartx:pdc", "smartx:gong_media", "avb:Phone_DL", "smartx:media_call", "avb:ecall", "smartx:warning",
                                  "avb:tel_voice", "smartx:mic_in", "null", "dsnoop:0", "pulse", NULL };
    int all_never = 1;
    for (int i = 0; never[i]; i++) all_never &= audio_device_score(never[i]) == AUDIO_SCORE_NEVER;
    CHECK(all_never, "calls, warnings and things that are no output are left alone, even with media in the name");
    /* the names a car has shown */
    CHECK(audio_device_score("smartx:CarPlayMain_CF_48_STEREO") > audio_device_score("smartx:AndroidAutoMedia_CF_48_STEREO"), "CarPlay's main channel comes first");
    CHECK(audio_device_score("smartx:AndroidAutoMedia_CF_48_STEREO") >= AUDIO_SCORE_LIKELY, "Android Auto's may be opened by itself");
    CHECK(audio_device_score("smartx:CarPlayAlternate_CF_24_MONO") == AUDIO_SCORE_NEVER, "CarPlay's spoken channel is left alone");
    CHECK(audio_device_score("smartx:CarPlayMain_Mono_CF_24_MONO") == AUDIO_SCORE_NEVER, "and what cannot take 48 kHz stereo");
    CHECK(audio_device_score("smartx:Navigation_CF_48_STEREO") == AUDIO_SCORE_ASK, "stereo alone says nothing: only when asked");

    char lock[64];
    CHECK(audio_lock_file("smartx:CarPlayMain_CF_48_STEREO", lock, sizeof lock) && !strcmp(lock, "smartx_CarPlayMain_CF_48_STEREO_p.lock"), "a device's lock file");
    CHECK(audio_lock_file("avb:stereo_0", lock, sizeof lock) && !strcmp(lock, "avb_stereo_0_p.lock"), "with the avb prefix");
    CHECK(!audio_lock_file("default", lock, sizeof lock) && !audio_lock_file("hw:0,0", lock, sizeof lock) && !audio_lock_file("smartx:", lock, sizeof lock), "only Intel's devices have one");
    CHECK(!audio_lock_file("smartx:../../etc/shadow", lock, sizeof lock) && !audio_lock_file("smartx:a b", lock, sizeof lock), "a name never leaves the folder");
    CHECK(!audio_lock_file("smartx:a_very_long_name_that_does_not_fit_in_the_room_it_was_given_at_all", lock, sizeof lock), "nor is cut short");

    char pcm[64];
    CHECK(audio_file_to_pcm("smartx_media_p", pcm, sizeof pcm) && !strcmp(pcm, "smartx:media"), "the plugin's FIFO");
    CHECK(audio_file_to_pcm("smartx_media_p.lock", pcm, sizeof pcm) && !strcmp(pcm, "smartx:media"), "its lock");
    CHECK(audio_file_to_pcm("smartx_media_p_connection", pcm, sizeof pcm) && !strcmp(pcm, "smartx:media"), "its shared memory");
    CHECK(audio_file_to_pcm("avb_stereo_0_p", pcm, sizeof pcm) && !strcmp(pcm, "avb:stereo_0"), "the avb prefix");
    CHECK(audio_file_to_pcm("media_p", pcm, sizeof pcm) && !strcmp(pcm, "smartx:media"), "no prefix");
    CHECK(!audio_file_to_pcm("smartx_media_c", pcm, sizeof pcm), "a capture device is no output");
    CHECK(!audio_file_to_pcm("smartx_media_p_ringbuffer", pcm, sizeof pcm), "nor the plugin's other files");
    CHECK(!audio_file_to_pcm("mgu-video-yt", pcm, sizeof pcm) && !audio_file_to_pcm("_p", pcm, sizeof pcm), "nor anything else");
    CHECK(!audio_file_to_pcm("a b_p", pcm, sizeof pcm) && !audio_file_to_pcm("x'y_p", pcm, sizeof pcm), "nor a name that needs quoting");

    /* RFC 4648's own */
    const char *b64[][2] = { { "", "" }, { "f", "Zg==" }, { "fo", "Zm8=" }, { "foo", "Zm9v" }, { "foob", "Zm9vYg==" }, { "fooba", "Zm9vYmE=" }, { "foobar", "Zm9vYmFy" } };
    for (size_t i = 0; i < sizeof b64 / sizeof b64[0]; i++) {
        char out[16] = "";
        size_t n = base64_encode((const unsigned char *)b64[i][0], strlen(b64[i][0]), out);
        CHECK(n == strlen(b64[i][1]) && !memcmp(out, b64[i][1], n), "base64");
    }
    const unsigned char high[] = { 0xfb, 0xff, 0xfe };
    char high_out[8] = "";
    CHECK(base64_encode(high, 3, high_out) == 4 && !memcmp(high_out, "+//+", 4), "base64: the two characters at the end of its alphabet");

    int db = 5;
    CHECK(sound_level("off", &db) == 0 && db == 5, "off");
    CHECK(sound_level("quiet", &db) == 1 && db == -30, "quiet");
    CHECK(sound_level("medium", &db) == 1 && db == -20, "medium");
    CHECK(sound_level("loud", &db) == 1 && db == -10, "loud");
    CHECK(sound_level("-6", &db) == 1 && db == -6, "a number of dB");
    CHECK(sound_level("6", &db) == -1 && sound_level("-61", &db) == -1 && sound_level("max", &db) == -1 && sound_level("", &db) == -1,
          "anything else is refused, and nothing is louder than 0 dB");

    printf("%s\n", fails ? "FAILED" : "all ok");
    return fails != 0;
}
