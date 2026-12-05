#!/bin/sh
# QuickJS in $1: the JavaScript runtime yt-dlp solves YouTube's challenges with. The unit's Node 8 is too old for it, and
# a Deno would be about 100 MB. yt-dlp wants 2025-04-26 or newer for speed (yt_dlp/extractor/youtube/jsc/_builtin/quickjs.py).
set -eu
VERSION=2026-06-04
SHA256=b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a
OUT=$(cd "$1" && pwd)
WORK=$OUT/../qjs-work
[ -x "$OUT/qjs" ] && [ -f "$OUT/qjs.$VERSION" ] && exit 0
mkdir -p "$WORK"
cd "$WORK"
TARBALL=quickjs-$VERSION.tar.xz
[ -f "$TARBALL" ] || curl -fsSL -o "$TARBALL" "https://bellard.org/quickjs/$TARBALL"
echo "$SHA256  $TARBALL" | sha256sum -c -
rm -rf "quickjs-$VERSION"
tar xf "$TARBALL"
cd "quickjs-$VERSION"
make -j"$(nproc)" qjs LDFLAGS="-Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2"
strip qjs
cp qjs "$OUT/qjs"
touch "$OUT/qjs.$VERSION"
