#!/usr/bin/env bash
# Re-mix the rendered picture with the music.
# Music: "Minimal Ambiance Technology" by WarmWolf (AudioJungle licence), not checked in.
# Unzip minimal-ambiance-technology-*.zip into ./audio first.
# 128 BPM, first downbeat 0.23 s into the track, track starts at scene second 0 (see BPM/MUSIC_AT in scene.html).
set -euo pipefail
cd "$(dirname "$0")"
S="${PRODVID_SCRIPTS:-$HOME/.claude/skills/prodvid/scripts}"
node "$S/mix.mjs" picture.mp4 --out labeleur.mp4 \
  --music "audio/Minimal Ambiance Technology (full).wav" --music-at 0 --music-vol 0.75 --fade-in 0.1 --fade-out 1.5
