#!/bin/bash
# Build the independent tool for the old MGU Linux loader: statically linked
# musl executables, no dependency on BMW's libraries, Bube, or a root daemon.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(realpath -m "$1")"
WORK="$(mktemp -d)"
trap 'sudo rm -rf -- "$WORK"' EXIT
mkdir -p "$OUT"
fetch() {
  curl --fail --location --retry 2 --max-time 120 "$1" -o "$WORK/$2"
  echo "$3  $WORK/$2" | sha256sum -c
}
fetch https://ffmpeg.org/releases/ffmpeg-7.1.5.tar.xz ffmpeg.tar.xz de668509caf9e35e3cd162473441fdb29538c6d96ed080292b3cf9e6fc5d558f
fetch https://bellard.org/quickjs/quickjs-2026-06-04.tar.xz quickjs.tar.xz b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a
fetch https://github.com/yt-dlp/yt-dlp/releases/download/2026.11.23/yt-dlp yt-dlp e8665ed64d6b9172773e812f891fb707a0cb1ee8d9ef4fc1acb00cabee4c5256
# Use a clean build environment with musl and no dependency on the car's glibc.
# The yt-dlp application is the official Python executable zip, not a Bube binary.
docker run --rm -v "$WORK:/work" -v "$OUT:/out" -w /work alpine:3.22 sh -euxc '
  apk add --no-cache build-base linux-headers nasm xz python3
  # Read the installed package database, not apk info output (format differs by version).
  sed -n "/^P:musl-dev$/,/^$/p" /lib/apk/db/installed | sed -n "s/^V://p" > /out/MUSL-BUILD-VERSION.txt
  cat /out/MUSL-BUILD-VERSION.txt
  grep -Eq "^1[.]2[.]5-r[0-9]+$" /out/MUSL-BUILD-VERSION.txt || { echo "Unexpected musl build version"; exit 1; }
  tar xf ffmpeg.tar.xz
  cd ffmpeg-7.1.5
  ./configure --disable-everything --disable-autodetect --disable-network \
    --disable-doc --disable-debug --disable-ffplay --disable-ffprobe \
    --enable-static --disable-shared --extra-ldflags="-static" \
    --enable-protocol=pipe,file --enable-demuxer=mov --enable-decoder=h264 \
    --enable-parser=h264 --enable-filter=fps,scale,pad,format \
    --enable-encoder=rawvideo --enable-muxer=rawvideo
  make -j"$(nproc)" ffmpeg
  strip ffmpeg
  cp ffmpeg /out/tubehaus-ffmpeg
  cat COPYING.LGPLv2.1 > /out/LICENSES.txt
  cd /work
  tar xf quickjs.tar.xz
  cd quickjs-2026-06-04
  make -j"$(nproc)" qjs LDFLAGS="-static"
  strip qjs
  cp qjs /out/tubehaus-qjs
  printf "\n\nQuickJS license:\n" >> /out/LICENSES.txt
  cat LICENSE >> /out/LICENSES.txt
  cd /work
  cp yt-dlp /out/yt-dlp
  chown '"$(id -u):$(id -g)"' /out/*
'
# Retain the exact upstream musl 1.2.5 license independently of Alpine's doc subpackage.
grep -Eq '^1[.]2[.]5-r[0-9]+
printf '\n\nmusl license:\n' >> "$OUT/LICENSES.txt"
cat "$ROOT/native/tubehaus-player/MUSL-COPYRIGHT.txt" >> "$OUT/LICENSES.txt"
rm "$OUT/MUSL-BUILD-VERSION.txt"
# Exact yt-dlp license, and bundled component notices retained in its official zip.
curl --fail --location --max-time 45 https://raw.githubusercontent.com/yt-dlp/yt-dlp/2026.11.23/LICENSE >> "$OUT/LICENSES.txt"
cp "$ROOT/native/tubehaus-player/component.json" "$OUT/component.json"
cat > "$OUT/BUILD-SOURCES.txt" <<'EOF'
FFmpeg 7.1.5 (LGPL 2.1 or later), complete corresponding source:
https://ffmpeg.org/releases/ffmpeg-7.1.5.tar.xz
SHA256 de668509caf9e35e3cd162473441fdb29538c6d96ed080292b3cf9e6fc5d558f
QuickJS 2026-06-04 (MIT), source:
https://bellard.org/quickjs/quickjs-2026-06-04.tar.xz
SHA256 b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a
yt-dlp 2026.11.23, source and license:
https://github.com/yt-dlp/yt-dlp/tree/2026.11.23
https://github.com/yt-dlp/yt-dlp/releases/tag/2026.11.23
musl and build environment: Alpine Linux 3.22, see installed package versions in build log.
Build/configuration script: tools/build-player-deps.sh in the corresponding development revision.
No Bube binaries or source are included.
EOF
chmod 755 "$OUT/tubehaus-ffmpeg" "$OUT/tubehaus-qjs"
# Both binaries must have no ELF interpreter; they do not depend on host glibc.
for f in tubehaus-ffmpeg tubehaus-qjs; do
  file "$OUT/$f"
  if readelf -l "$OUT/$f" | grep -q 'Requesting program interpreter'; then exit 1; fi
done
"$OUT/tubehaus-ffmpeg" -hide_banner -version
"$OUT/tubehaus-qjs" -e 'if(1+1!==2)throw Error("bad runtime")'
python3 "$OUT/yt-dlp" --version
 "$OUT/MUSL-BUILD-VERSION.txt"
printf '\n\nmusl license:\n' >> "$OUT/LICENSES.txt"
cat "$ROOT/native/tubehaus-player/MUSL-COPYRIGHT.txt" >> "$OUT/LICENSES.txt"
rm "$OUT/MUSL-BUILD-VERSION.txt"
# Exact yt-dlp license, and bundled component notices retained in its official zip.
curl --fail --location --max-time 45 https://raw.githubusercontent.com/yt-dlp/yt-dlp/2026.11.23/LICENSE >> "$OUT/LICENSES.txt"
cp "$ROOT/native/tubehaus-player/component.json" "$OUT/component.json"
cat > "$OUT/BUILD-SOURCES.txt" <<'EOF'
FFmpeg 7.1.5 (LGPL 2.1 or later), complete corresponding source:
https://ffmpeg.org/releases/ffmpeg-7.1.5.tar.xz
SHA256 de668509caf9e35e3cd162473441fdb29538c6d96ed080292b3cf9e6fc5d558f
QuickJS 2026-06-04 (MIT), source:
https://bellard.org/quickjs/quickjs-2026-06-04.tar.xz
SHA256 b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a
yt-dlp 2026.11.23, source and license:
https://github.com/yt-dlp/yt-dlp/tree/2026.11.23
https://github.com/yt-dlp/yt-dlp/releases/tag/2026.11.23
musl and build environment: Alpine Linux 3.22, see installed package versions in build log.
Build/configuration script: tools/build-player-deps.sh in the corresponding development revision.
No Bube binaries or source are included.
EOF
chmod 755 "$OUT/tubehaus-ffmpeg" "$OUT/tubehaus-qjs"
# Both binaries must have no ELF interpreter; they do not depend on host glibc.
for f in tubehaus-ffmpeg tubehaus-qjs; do
  file "$OUT/$f"
  if readelf -l "$OUT/$f" | grep -q 'Requesting program interpreter'; then exit 1; fi
done
"$OUT/tubehaus-ffmpeg" -hide_banner -version
"$OUT/tubehaus-qjs" -e 'if(1+1!==2)throw Error("bad runtime")'
python3 "$OUT/yt-dlp" --version
