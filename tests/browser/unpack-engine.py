#!/usr/bin/env python3
"""Extract a pinned engine for an unprivileged bench only, not installation."""
import os
import pathlib
import sys
import tarfile

archive, destination, github_env = map(pathlib.Path, sys.argv[1:])
assert os.geteuid() != 0
destination.mkdir(mode=0o700, exist_ok=False)
with tarfile.open(archive, "r:gz") as package:
    members = package.getmembers()
    if len(members) > 16000 or sum(m.size for m in members) > 1200 * 1024 * 1024:
        raise ValueError("Engine archive exceeds bench resource limit")
    for m in members:
        # data filter rejects absolute/escaping paths and devices, and strips
        # setuid/setgid bits. Never run package hooks or change system libraries.
        if not (m.isfile() or m.isdir() or m.issym() or m.islnk()):
            raise ValueError("Unexpected archive member")
    package.extractall(destination, filter="data")
candidates = list(destination.rglob("engine/chromium"))
if len(candidates) != 1:
    raise ValueError("Expected one packaged Chromium wrapper: " + str(candidates))
binary = candidates[0]
if not binary.is_file() or not os.access(binary, os.X_OK):
    raise ValueError("Engine wrapper unavailable")
sandbox = binary.parent / "chrome-sandbox"
if sandbox.exists() and sandbox.stat().st_mode & 0o6000:
    raise ValueError("Bench must not run privileged archive binaries")
print("Qualified archive path:", binary)
with github_env.open("a", encoding="utf-8") as env:
    env.write("TUBEHAUS_CHROMIUM=" + str(binary) + "\n")
