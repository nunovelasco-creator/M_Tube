#!/bin/sh
# Read-only diagnostic. No writes, network requests or service changes.
printf '\n=== OS / CPU ===\n'
uname -srm
printf '\n=== RUNTIMES ===\n'
for cmd in node ffmpeg python3; do
  command -v "$cmd" 2>/dev/null || true
done
printf '\n=== NODE VERSION ===\n'
if command -v node >/dev/null 2>&1; then node --version 2>/dev/null || true; fi
printf '\n=== STORAGE ===\n'
df -h / /var/opt 2>/dev/null || true
printf '\n=== MEMORY ===\n'
if [ -r /proc/meminfo ]; then grep -E '^(MemTotal|MemAvailable):' /proc/meminfo; fi
printf '\n=== INIT / PROCESS TOOLS ===\n'
for cmd in systemctl service ps; do command -v "$cmd" 2>/dev/null || true; done
printf '\n=== GPU DEVICE NAMES ===\n'
if [ -d /dev/dri ]; then ls /dev/dri; fi
