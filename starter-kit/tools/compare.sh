#!/usr/bin/env bash
# Side-by-side review sheet: our cut (left) vs the reference (right) at evenly spaced moments,
# plus a 1 fps contact sheet of our cut. Open both and judge them against the standard.
# Usage: tools/compare.sh ours.mp4 [reference.mp4] [out_dir] [rows]
set -euo pipefail
OURS="${1:?usage: compare.sh ours.mp4 [reference.mp4] [out_dir] [rows]}"
REF="${2:-${TMPDIR:-/tmp}/encore-reference/reference-1080p60.mp4}"
OUT="${3:-${TMPDIR:-/tmp}/encore-compare}"
ROWS="${4:-6}"
mkdir -p "$OUT"
[[ -s "$REF" ]] || "$(dirname "$0")/fetch-reference.sh" "$(dirname "$REF")"
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
DO=$(dur "$OURS"); DR=$(dur "$REF")
inputs=(); filters=""; i=0
for r in $(seq 0 $((ROWS - 1))); do
  to=$(python3 -c "print(($r + 0.5) * $DO / $ROWS)")
  tr=$(python3 -c "print(($r + 0.5) * $DR / $ROWS)")
  ffmpeg -v error -y -ss "$to" -i "$OURS" -frames:v 1 "$OUT/o_$r.png"
  ffmpeg -v error -y -ss "$tr" -i "$REF" -frames:v 1 "$OUT/r_$r.png"
  inputs+=(-i "$OUT/o_$r.png" -i "$OUT/r_$r.png")
  filters+="[$i]scale=960:540[a$r];[$((i + 1))]scale=960:540[b$r];[a$r][b$r]hstack[row$r];"
  i=$((i + 2))
done
stack=""; for r in $(seq 0 $((ROWS - 1))); do stack+="[row$r]"; done
ffmpeg -v error -y "${inputs[@]}" -filter_complex "${filters}${stack}vstack=inputs=$ROWS" "$OUT/side_by_side.png"
ffmpeg -v error -y -i "$OURS" -vf "fps=1,scale=480:-1,tile=5x4:padding=4:color=white" -frames:v 3 "$OUT/ours_contact_%02d.png"
rm -f "$OUT"/o_*.png "$OUT"/r_*.png
echo "side by side (ours | reference): $OUT/side_by_side.png"
echo "our contact sheets: $OUT/ours_contact_*.png"
