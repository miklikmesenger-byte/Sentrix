#!/usr/bin/env bash
set -euo pipefail
mkdir -p dist/icons
for n in 16 24 32 48 64 128 256 512; do
  rsvg-convert -w "$n" -h "$n" packaging/linux/sentrix-eclipse.svg -o "dist/icons/$n"x"$n.png"
done
electron-builder --linux AppImage --x64 --publish never
bash scripts/package-deb.sh
