#!/usr/bin/env bash
# Download the quality-bar reference into a temp folder (never commit it: it belongs to its author)
# and build 1 fps contact sheets for side-by-side review.
# Usage: tools/fetch-reference.sh [out_dir]      (default: $TMPDIR/encore-reference)
set -euo pipefail
OUT="${1:-${TMPDIR:-/tmp}/encore-reference}"
mkdir -p "$OUT"
REF="$OUT/reference-1080p60.mp4"
# x.com itself may not resolve from cloud containers; the media CDN and the fxtwitter API do.
DIRECT="https://video.twimg.com/amplify_video/2126783841021186048/vid/avc1/1920x1080/HJLh5pSCjfA6M9Ml.mp4?tag=29"
if [[ ! -s "$REF" ]]; then
  if ! curl -fsSL -o "$REF" "$DIRECT"; then
    URL=$(curl -fsSL "https://api.fxtwitter.com/Rubzem/status/2126786146789396689" | grep -o 'https://video.twimg.com/[^"]*1920x1080[^"]*\.mp4[^"]*' | head -1)
    curl -fsSL -o "$REF" "$URL"
  fi
fi
ffmpeg -v error -y -i "$REF" -vf "fps=1,scale=480:-1,tile=5x4:padding=4:color=white" -frames:v 2 "$OUT/contact_%02d.png"
echo "reference: $REF"
echo "contact sheets: $OUT/contact_01.png $OUT/contact_02.png"
ffprobe -v error -show_entries format=duration:stream=width,height,r_frame_rate,codec_name -of default=nw=1 "$REF"
