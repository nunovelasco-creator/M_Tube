#!/bin/sh
# The pinned yt-dlp in $1: its zipapp, which holds yt-dlp-ejs and which Python imports from directly. fetch_python.sh then makes the
# yt-dlp.zip that ships from this one. It updates with the tool: a new VERSION and SHA256 here (SHA2-256SUMS of the release) is a new
# tool release.
set -eu
VERSION=2026.10.26
SHA256=e51e69e89489f199530f13d32a4342da3ddb2cf34842f364603a066db05afbf3
OUT=$(cd "$1" && pwd)
[ -f "$OUT/yt-dlp-source.zip" ] && [ -f "$OUT/yt-dlp-source.$VERSION" ] && exit 0
curl -fsSL -o "$OUT/yt-dlp-source.zip" "https://github.com/yt-dlp/yt-dlp/releases/download/$VERSION/yt-dlp"
echo "$SHA256  $OUT/yt-dlp-source.zip" | sha256sum -c -
touch "$OUT/yt-dlp-source.$VERSION"
