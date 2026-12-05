# The head unit's userland: glibc 2.27 (as in Ubuntu 18.04), loader /lib/ld-linux-x86-64.so.2 (the unit has no /lib64). The
# same base as mgu-render's target image. The link lets binaries built for that loader run here: ffmpeg's configure and
# QuickJS's build both run what they build. nasm: without its SIMD, H.264 at 720p will not decode on the Atom.
FROM ubuntu:18.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        gcc libc6-dev make binutils nasm pkg-config libssl-dev xz-utils curl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && ln -s /lib64/ld-linux-x86-64.so.2 /lib/ld-linux-x86-64.so.2
