#!/bin/sh
# The target binaries run on the unit: x86-64, its loader, nothing but glibc 2.27 or older.
set -eu
DIR=$1
fail=0
for bin in ytplay ytaudio ffmpeg qjs; do
    f=$DIR/$bin
    readelf -h "$f" | grep -q 'X86-64' || { echo "$bin: not x86-64"; fail=1; }
    readelf -l "$f" | grep -q 'interpreter: /lib/ld-linux-x86-64.so.2' || { echo "$bin: wrong loader"; fail=1; }
    newest=$(objdump -T "$f" | grep -o 'GLIBC_[0-9.]*' | sed 's/GLIBC_//' | sort -V | tail -1)
    case "$(printf '%s\n2.27\n' "$newest" | sort -V | tail -1)" in
        2.27) ;;
        *) echo "$bin: needs glibc $newest"; fail=1 ;;
    esac
    libs=$(readelf -d "$f" | grep NEEDED | grep -v -E 'libc\.so|libm\.so|libdl\.so|libpthread\.so|librt\.so|ld-linux' || true)
    [ -z "$libs" ] || { echo "$bin: other libraries: $libs"; fail=1; }
    echo "$bin: $(stat -c %s "$f") bytes, glibc $newest"
done
# what the player asks of ffmpeg is in the build
"$DIR/ffmpeg" -hide_banner -muxers | grep -q ' rawvideo ' || { echo 'ffmpeg: no rawvideo muxer'; fail=1; }
"$DIR/ffmpeg" -hide_banner -encoders | grep -q ' rawvideo ' || { echo 'ffmpeg: no rawvideo encoder'; fail=1; }
"$DIR/ffmpeg" -hide_banner -decoders | grep -q ' h264 ' || { echo 'ffmpeg: no h264 decoder'; fail=1; }
"$DIR/ffmpeg" -hide_banner -protocols | grep -q 'https' || { echo 'ffmpeg: no https'; fail=1; }
"$DIR/ffmpeg" -hide_banner -filters | grep -q ' fps ' || { echo 'ffmpeg: no fps filter'; fail=1; }
"$DIR/ffmpeg" -hide_banner -decoders | grep -q ' aac ' || { echo 'ffmpeg: no aac decoder'; fail=1; }
"$DIR/ffmpeg" -hide_banner -encoders | grep -q ' pcm_s16le ' || { echo 'ffmpeg: no pcm_s16le encoder'; fail=1; }
"$DIR/ffmpeg" -hide_banner -muxers | grep -q ' s16le ' || { echo 'ffmpeg: no s16le muxer'; fail=1; }
"$DIR/ffmpeg" -hide_banner -filters | grep -q ' aresample ' || { echo 'ffmpeg: no aresample filter'; fail=1; }
# a live stream's sound is raw AAC: the build gets this from hls, not from asking for it
"$DIR/ffmpeg" -hide_banner -demuxers | grep -q ' aac ' || { echo 'ffmpeg: no aac demuxer'; fail=1; }
# QuickJS runs a script the way yt-dlp starts it
script=$(mktemp)
echo 'console.log(6 * 7);' > "$script"
[ "$("$DIR/qjs" --script "$script")" = 42 ] || { echo 'qjs: does not run a script'; fail=1; }
rm -f "$script"
# the compiled code loads on the Python that made it, and what it holds is what gets used
for zip in "$DIR"/python-*.zip; do
    "$DIR/python/bin/python3" -I -c "import sys; sys.path[:0] = ['$zip', '$DIR/yt-dlp.zip']; import json, yt_dlp; assert json.__file__.endswith('.pyc') and yt_dlp.__file__.endswith('.pyc')" \
        || { echo 'the compiled zips do not load'; fail=1; }
    # what resolve.py leans on in yt-dlp and nothing would report gone: a new version only makes every video slow again
    "$DIR/python/bin/python3" -I -c "import sys; sys.path[:0] = ['$zip', '$DIR/yt-dlp.zip']
from yt_dlp.extractor.youtube.jsc._builtin.ejs import EJSBaseJCP
from yt_dlp.extractor.youtube._base import INNERTUBE_CLIENTS
assert hasattr(EJSBaseJCP, '_ENABLE_PREPROCESSED_PLAYER_CACHE')
assert INNERTUBE_CLIENTS['visionos']['REQUIRE_JS_PLAYER'] is False" \
        || { echo 'yt-dlp: no client without a player, or no keeping of solved players'; fail=1; }
    # a new version that words its cookie complaints differently would have its values back in the logs
    "$DIR/python/bin/python3" -I "$(dirname "$0")/../test/test_real_cookies.py" "$zip" "$DIR/yt-dlp.zip" > /dev/null \
        || { echo 'yt-dlp: a cookie value could reach the logs'; fail=1; }
done
exit $fail
