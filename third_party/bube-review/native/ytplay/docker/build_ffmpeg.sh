#!/bin/sh
# The player's ffmpeg in $1: everything off but what it uses, OpenSSL linked in, glibc the only shared library.
set -eu
VERSION=7.1.5
SHA256=de668509caf9e35e3cd162473441fdb29538c6d96ed080292b3cf9e6fc5d558f
OUT=$(cd "$1" && pwd)
WORK=$OUT/../ffmpeg-work
STAMP=ffmpeg.$VERSION.sound2
[ -x "$OUT/ffmpeg" ] && [ -f "$OUT/$STAMP" ] && exit 0
mkdir -p "$WORK"
cd "$WORK"
TARBALL=ffmpeg-$VERSION.tar.xz
[ -f "$TARBALL" ] || curl -fsSL -o "$TARBALL" "https://ffmpeg.org/releases/$TARBALL"
echo "$SHA256  $TARBALL" | sha256sum -c -
rm -rf "ffmpeg-$VERSION"
tar xf "$TARBALL"
# The unit has no libssl of this version. A folder holding only the static libraries, searched first, makes -lssl take them.
rm -rf static-libs
mkdir static-libs
ln -s /usr/lib/x86_64-linux-gnu/libssl.a /usr/lib/x86_64-linux-gnu/libcrypto.a static-libs/
STATIC=$(pwd)/static-libs
cd "ffmpeg-$VERSION"
# Decoding raw frames to a pipe needs more than the decoders: the rawvideo encoder and muxer and the pipe protocol.
# hls and mpegts play live streams; mjpeg and image_jpeg_pipe make the thumbnails. Sound is AAC to raw 16-bit samples on a
# pipe, for ytaudio: the pcm_s16le muxer and encoder (ffmpeg calls the format s16le), and aresample for the rate and channels. VP9 and AV1 stay out: the
# Atom cannot decode them at 720p in software.
./configure \
    --disable-everything --disable-autodetect --disable-doc --disable-debug --disable-ffplay --disable-ffprobe \
    --enable-static --disable-shared --enable-network --enable-openssl --pkg-config-flags=--static \
    --extra-ldflags="-L$STATIC -Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2" \
    --enable-protocol=file,pipe,tcp,tls,http,https,crypto \
    --enable-demuxer=mov,matroska,hls,mpegts,image_jpeg_pipe \
    --enable-decoder=h264,aac,mjpeg \
    --enable-parser=h264,aac,mjpeg \
    --enable-filter=fps,scale,pad,format,aresample,aformat,anull \
    --enable-encoder=rawvideo,pcm_s16le \
    --enable-muxer=rawvideo,pcm_s16le
make -j"$(nproc)" ffmpeg
strip ffmpeg
cp ffmpeg "$OUT/ffmpeg"
touch "$OUT/$STAMP"
