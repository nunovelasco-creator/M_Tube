#!/bin/sh
# Compiles what the resolver loads (compile_zips.py), with the very Python mgu-store's native/mgu-python ships: its pinned release, so the
# standard library's code comes from the same sources as on the unit. A new mgu-python means new values here, the new name in component.json,
# and a release. Until then resolve.py says so in the player's log, and runs as it did without.
set -eu
VERSION=3.12.15
RELEASE=20261003
SHA256=731af898886c5f821890dc901eca3c651cca8e51fa7308c159d12a1194aeac91
OUT=$(cd "$1" && pwd)
if [ ! -x "$OUT/python/bin/python3" ] || [ ! -f "$OUT/python.$VERSION" ]; then
    rm -rf "$OUT/python"
    curl -fsSL -o "$OUT/python.tgz" "https://github.com/astral-sh/python-build-standalone/releases/download/$RELEASE/cpython-$VERSION%2B$RELEASE-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz"
    echo "$SHA256  $OUT/python.tgz" | sha256sum -c -
    tar -xzf "$OUT/python.tgz" -C "$OUT"
    rm "$OUT/python.tgz"
    touch "$OUT/python.$VERSION"
fi
"$OUT/python/bin/python3" -I docker/compile_zips.py "$OUT/yt-dlp-source.zip" src/resolve.py "$OUT"
