#!/bin/sh
# The target ytaudio against a real libasound, in Ubuntu 18.04 (the glibc of the unit). ALSA's file plugin stands where the unit's
# plugin would, and keeps what it is given. The functions are loaded by hand, with their types written out by hand, so this is
# what shows those are right: that the numbers for format, access and stream mean what they should to the real library.
#
# It needs the network, for libasound. It does not show that Intel's plugin behaves, or that anything reaches a speaker.
set -eu

BIN=/w/build/target/ytaudio
fail=0
check() {
    if eval "$2"; then
        echo "ok   $1"
    else
        echo "FAIL $1"
        fail=1
    fi
}

[ -e /lib/ld-linux-x86-64.so.2 ] || ln -s /lib64/ld-linux-x86-64.so.2 /lib/ld-linux-x86-64.so.2
apt-get update -qq >/dev/null
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends libasound2 >/dev/null

cat > /etc/asound.conf <<'EOF'
pcm.keep {
    type file
    slave.pcm null
    file /tmp/keep.raw
    format raw
    hint { show on description "stands in for the plugin" }
}
EOF

export YTAUDIO_LOG=/tmp/ytaudio.log YTAUDIO_RUN=/tmp/empty YTAUDIO_SHM=/tmp/empty YTAUDIO_SAVED=/tmp/saved
mkdir -p /tmp/empty

"$BIN" list > /tmp/list.txt 2>&1 || true
cat /tmp/list.txt
check 'the real library loads, and lists the configured device' 'grep -q "maybe  keep" /tmp/list.txt'
check 'its null device is left alone' '! grep -q "try    null" /tmp/list.txt'

"$BIN" tone --device keep --seconds 1 --db -6 > /tmp/tone.txt 2>&1 || true
cat /tmp/tone.txt
check 'a tone plays' 'grep -q "\"ok\":true" /tmp/tone.txt'
check 'one second of 48 kHz 16-bit stereo reaches the device' '[ "$(stat -c %s /tmp/keep.raw)" = 192000 ]'
# The middle of the file: full level at -6 dB is 16422. od is enough to see the sine's top and that both channels match.
od -An -t d2 -v -j 96000 -N 4800 /tmp/keep.raw | tr -s ' ' '\n' | grep -v '^$' > /tmp/samples.txt
max=$(sort -n /tmp/samples.txt | tail -1)
min=$(sort -n /tmp/samples.txt | head -1)
echo "samples from $min to $max"
check 'at the level asked for, little-endian' '[ "$max" -gt 16000 ] && [ "$max" -lt 16700 ] && [ "$min" -lt -16000 ]'

rm -f /tmp/keep.raw
"$BIN" tone --device "plug:'keep'" --seconds 0.5 --db -6 > /tmp/plug.txt 2>&1 || true
check 'through plug as well' 'grep -q "\"ok\":true" /tmp/plug.txt && [ "$(stat -c %s /tmp/keep.raw)" = 96000 ]'

"$BIN" tone --device nosuchdevice --seconds 0.1 > /tmp/none.txt 2>&1 || true
cat /tmp/none.txt
check 'a device that does not exist says so' 'grep -q "\"ok\":false" /tmp/none.txt'

# As the player runs it: PCM on stdin, commands on 3, status on 4.
rm -f /tmp/keep.raw
mkfifo /tmp/cmd
head -c 96000 /dev/zero > /tmp/silence.raw
# held open until it has finished: ytaudio takes the end of its commands to mean the player has gone
( echo 'go 0'; sleep 3 ) > /tmp/cmd &
"$BIN" play --device keep --db -6 < /tmp/silence.raw 3< /tmp/cmd 4> /tmp/status.txt 2> /tmp/play.err || true
wait
cat /tmp/status.txt
check 'as the player runs it, it says ready and running' 'grep -q "^ready" /tmp/status.txt && grep -q "^running keep" /tmp/status.txt'
check 'and plays what it is given to the end' '[ "$(stat -c %s /tmp/keep.raw)" = 96000 ] && grep -q "^eof" /tmp/status.txt'

[ "$fail" -eq 0 ] && echo 'all ok'
exit "$fail"
