#!/usr/bin/env bash
# windows-dev-setup.sh — fork helper (OP#3634) for Windows + Node 26 + npm 12.
#
# npm 12 does not run dependency install scripts, and electron/install.js
# cannot extract under Node 26. This script finishes the two steps the build
# needs, using only files that are already on disk (no download, no install):
#   1. Electron binary: extract the cached zip into node_modules/electron/dist
#   2. 7-Zip for Squirrel: copy vendor/7z-x64.{exe,dll} to 7z.{exe,dll}
#
# Usage (Git Bash, from app/):  scripts/windows-dev-setup.sh [--check]
#   --check  only report what is missing, change nothing (exit 1 if missing)
set -euo pipefail

cd "$(dirname "$0")/.."
check_only=0
[ "${1:-}" = "--check" ] && check_only=1
missing=0

electron_version=$(node -p "require('./node_modules/electron/package.json').version")
dist=node_modules/electron/dist
if [ -f "$dist/electron.exe" ] && [ "$(cat "$dist/version" 2>/dev/null)" = "$electron_version" ]; then
  echo "ok      electron $electron_version binary"
else
  missing=1
  if [ "$check_only" = 1 ]; then
    echo "missing electron $electron_version binary ($dist)"
  else
    cache="${LOCALAPPDATA:-$HOME/AppData/Local}/electron/Cache"
    zip=$(ls "$cache"/*/"electron-v$electron_version-win32-x64.zip" 2>/dev/null | head -1 || true)
    if [ -z "$zip" ]; then
      echo "error   electron-v$electron_version-win32-x64.zip not in $cache" >&2
      echo "        (a forge package/make run downloads it once)" >&2
      exit 1
    fi
    rm -rf "$dist" && mkdir -p "$dist"
    tar_exe="${SYSTEMROOT:-C:\\Windows}\\System32\\tar.exe"
    "$tar_exe" -xf "$(cygpath -w "$zip")" -C "$(cygpath -w "$dist")"
    printf '%s' "$electron_version" > "$dist/version"
    printf 'electron.exe' > node_modules/electron/path.txt
    echo "fixed   electron $electron_version binary from cache"
  fi
fi

vendor=node_modules/electron-winstaller/vendor
if [ -f "$vendor/7z.exe" ] && [ -f "$vendor/7z.dll" ]; then
  echo "ok      squirrel 7z"
else
  missing=1
  if [ "$check_only" = 1 ]; then
    echo "missing squirrel 7z ($vendor/7z.exe)"
  else
    cp "$vendor/7z-x64.exe" "$vendor/7z.exe"
    cp "$vendor/7z-x64.dll" "$vendor/7z.dll"
    echo "fixed   squirrel 7z"
  fi
fi

[ "$check_only" = 1 ] && exit "$missing"
exit 0
