#!/bin/sh
# src/collect-logs.sh against a fake head unit: everything it should pick up is in the file, secrets are not, nothing changes.

set -u

HERE=$(cd "$(dirname "$0")" && pwd)
COLLECT=$HERE/../src/collect-logs.sh
PROBE=$HERE/../../../tools/audio-research/probe.sh
WORK=$(mktemp -d "${TMPDIR:-/tmp}/collect-test.XXXXXX") || exit 1
trap 'rm -rf "$WORK"' EXIT
ROOT=$WORK/root
FAILS=0

ok() {
  if eval "$2"; then
    echo "ok   $1"
  else
    echo "FAIL $1"
    FAILS=$((FAILS + 1))
  fi
}
has() { grep -q -- "$2" "$1" 2>/dev/null; }
hasnt() { ! grep -rq -- "$1" "$OUT" 2>/dev/null; }

put() {
  mkdir -p "$(dirname "$ROOT/$1")"
  printf '%b' "$2" > "$ROOT/$1"
}

TOOL=var/opt/drake1804-ytplay
put "$TOOL/log/ytplay.log" '2026-11-03 10:00:00 ytplay: error https://rr3.googlevideo.com/videoplayback?sig=SECRETSIG&ip=1.2.3.4 failed\nphone AA:BB:CC:DD:EE:FF vin WBA12345678901234\n'
put "$TOOL/log/ytplay.log.1" 'the older log\n'
# yt-dlp's words, on a line of a cookie file it can't read. Literal \t and \n, as it writes them
cat >> "$ROOT/$TOOL/log/ytplay.log" <<'EOF'
WARNING: skipping cookie file entry due to invalid length 6: '.youtube.com\tTRUE\t/\tTRUE\tSID\tFAKECOOKIEVALUE\n'
2026-11-03 10:00:01 resolve.py: dQw4w9WgXcQ with cookies: ERROR: invalid Netscape format cookies file '/var/opt/drake1804-ytplay/state/cookies.txt': '.youtube.com\tFALSE\t/\tTRUE\t1\tSID\tFAKECOOKIEVALUE'
EOF
cat >> "$ROOT/$TOOL/log/ytplay.log.1" <<'EOF'
WARNING: skipping cookie file entry due to invalid expires at 2030-01-01: '.youtube.com\tTRUE\t/\tTRUE\t2030-01-01\tSID\tFAKECOOKIEVALUE\n'
EOF
put "$TOOL/log/ytaudio.log" 'ytaudio: open failed: smartx:media: busy\n'
put "$TOOL/state/tokens.json" '{"refresh_token":"SECRETTOKEN"}\n'
put "$TOOL/state/cookies.txt" '.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tSECRETCOOKIE\n'
put "$TOOL/current/google-client.json" '{"client_secret":"SECRETCLIENT"}\n'
put "$TOOL/state/audio-device" 'smartx:media\n'
printf '#!/bin/sh\necho "try    smartx:media"\n' > "$WORK/fake-ytaudio"
mkdir -p "$ROOT/$TOOL/current"
cp "$WORK/fake-ytaudio" "$ROOT/$TOOL/current/ytaudio"
chmod +x "$ROOT/$TOOL/current/ytaudio"
cp "$PROBE" "$ROOT/$TOOL/current/probe.sh"
put var/opt/public/oap/oap_12345/data/app.log 'the app said so\n'
put var/opt/public/oap/oap_12345/data/settings.json '{"secret":"NOTALOG"}\n'
put etc/os-release 'NAME=fake\n'
put proc/uptime '100 200\n'
put proc/101/comm 'ytplay\n'
put proc/101/cmdline 'ytplay\0--uid\0'
put proc/101/status 'Uid:\t3920\t3920\t3920\t3920\nGroups:\t29\nVmRSS:\t100 kB\n'
put proc/102/comm 'sshd\n'
put proc/102/cmdline 'sshd\0'
mkdir -p "$ROOT/run/smartx" "$ROOT/dev/snd" "$ROOT/dev/shm"
mkfifo "$ROOT/run/smartx/smartx_media_p"
put dev/shm/smartx_media_p_connection 'NEVER-OPENED\n'

bin=$WORK/bin
mkdir -p "$bin"
cat > "$bin/journalctl" <<'EOF'
#!/bin/sh
echo "journalctl $*" >> "$JOURNAL_LOG"
# the journal has the resolver's stderr when the player could not open its log. A long value can hold what the probe looks for, as this does
echo "ytplay: audio WARNING: skipping cookie file entry due to invalid length 6: '.youtube.com\\tTRUE\\tFAKECOOKIEVALUE\\n'"
case "$*" in
  *-b\ -1*) echo 'the boot before: crash handler restarts the unit' ;;
  *-u\ drake1804-ytplay*) echo 'ytplay: from the journal' ;;
  *-p\ err*) echo 'an error line' ;;
  *) echo 'ytplay: an app line'; echo 'something else entirely' ;;
esac
EOF
chmod +x "$bin/journalctl"

snapshot_tree() {
  (cd "$ROOT" && find . | sort && find . -type f -exec cksum {} + | sort)
}

before=$(snapshot_tree)
TMPDIR=$WORK JOURNAL_LOG=$WORK/journal.log COLLECT_ROOT=$ROOT PATH=$bin:$PATH sh "$COLLECT" 'no sound at 10:00' > "$WORK/out.tgz" 2> "$WORK/err.txt" < /dev/null
rc=$?
ok 'it exits 0' '[ "$rc" -eq 0 ]'
ok 'the file comes out on stdout, as a gzip' '[ -s "$WORK/out.tgz" ] && tar tzf "$WORK/out.tgz" > "$WORK/list.txt"'
ok 'the fake unit is unchanged' '[ "$before" = "$(snapshot_tree)" ]'
ok 'its own working folder is gone' '[ -z "$(find "$WORK" -maxdepth 1 -name "bube-logs-*")" ]'
mkdir -p "$WORK/x"
tar xzf "$WORK/out.tgz" -C "$WORK/x"
OUT=$(find "$WORK/x" -maxdepth 1 -name 'bube-logs-*')
ok 'the note is in' 'has "$OUT/note.txt" "no sound at 10:00"'
ok 'the player log is in' 'has "$OUT/player/ytplay.log" "10:00:00 ytplay"'
ok 'and the older one' 'has "$OUT/player/ytplay.log.1" "older log"'
ok 'and what ytaudio said by hand' 'has "$OUT/player/ytaudio.log" "open failed"'
ok 'the app log is in' 'has "$OUT/app/app.log" "the app said so"'
ok 'the journal of the player' 'has "$OUT/journal/drake1804-ytplay.txt" "from the journal"'
ok 'the lines about the app' 'has "$OUT/journal/app-lines.txt" "an app line" && ! has "$OUT/journal/app-lines.txt" "something else"'
ok 'errors' 'has "$OUT/journal/errors.txt" "an error line"'
ok 'the boot before this one' 'has "$OUT/journal/previous-boot.txt" "crash handler"'
ok 'the devices' 'has "$OUT/audio/devices.txt" "smartx:media"'
ok 'the plugin files, listed' 'has "$OUT/audio/listing.txt" "smartx_media_p_connection"'
ok 'the saved device' 'has "$OUT/audio/saved-device.txt" "smartx:media"'
ok 'the probe ran' '[ -f "$OUT/probe/now/summary.txt" ]'
ok 'the player process' 'has "$OUT/player/processes.txt" "ytplay" && ! has "$OUT/player/processes.txt" "sshd"'
ok 'a signed link is cut' 'hasnt SECRETSIG'
ok 'with the host kept' 'has "$OUT/player/ytplay.log" "rr3.googlevideo.com"'
ok 'a phone address is taken out' 'hasnt AA:BB:CC'
ok 'a VIN is taken out' 'hasnt WBA12345'
ok 'the tokens are not in' 'hasnt SECRETTOKEN'
ok 'nor the video cookies' 'hasnt SECRETCOOKIE'
ok 'nor what yt-dlp quotes of a cookie file: the log, the journal, the probe' 'hasnt FAKECOOKIEVALUE'
ok 'that it happened still shows in the log' 'has "$OUT/player/ytplay.log" "skipping cookie file entry <removed>" && has "$OUT/player/ytplay.log" "invalid Netscape format cookies file <removed>"'
ok 'and in the older log' 'has "$OUT/player/ytplay.log.1" "skipping cookie file entry <removed>"'
ok 'and the journal' 'has "$OUT/journal/drake1804-ytplay.txt" "skipping cookie file entry <removed>"'
ok "and the probe's journal" 'has "$OUT/probe/now/journal-audio.txt" "skipping cookie file entry <removed>"'
ok 'nor the Google client' 'hasnt SECRETCLIENT'
ok 'nor the app settings' 'hasnt NOTALOG'
ok 'no plugin file was opened' 'hasnt NEVER-OPENED'

TMPDIR=$WORK COLLECT_ROOT=$ROOT PATH=$bin:$PATH JOURNAL_LOG=$WORK/journal.log sh "$COLLECT" --no-probe > "$WORK/out2.tgz" 2> /dev/null < /dev/null
rc=$?
ok '--no-probe: exits 0' '[ "$rc" -eq 0 ]'
ok '--no-probe leaves it out' '! tar tzf "$WORK/out2.tgz" | grep -q probe/now'

# with nothing there at all: a unit where the tool never installed
mkdir -p "$WORK/empty"
TMPDIR=$WORK COLLECT_ROOT=$WORK/empty PATH=$bin:$PATH JOURNAL_LOG=$WORK/journal.log sh "$COLLECT" --no-probe > "$WORK/out3.tgz" 2> /dev/null < /dev/null
rc=$?
ok 'a unit without the tool still gives a file' '[ "$rc" -eq 0 ] && tar tzf "$WORK/out3.tgz" | grep -q journal/errors.txt'

[ "$FAILS" -eq 0 ] && echo 'all ok'
[ "$FAILS" -eq 0 ]
