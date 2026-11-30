#!/usr/bin/env bash
# Technical gate for Encore deliverables (see standards/VIDEO-AND-ART-STANDARD.md, section 2.7).
# Usage: tools/verify.sh file.mp4 [--vertical] [--no-audio]
# Exit code 0 only if every check passes.
set -uo pipefail
FILE="${1:?usage: verify.sh file.mp4 [--vertical] [--no-audio]}"
shift || true
VERTICAL=0; AUDIO=1
for a in "$@"; do
  [[ "$a" == "--vertical" ]] && VERTICAL=1
  [[ "$a" == "--no-audio" ]] && AUDIO=0
done
python3 -I - "$FILE" "$VERTICAL" "$AUDIO" <<'PY'
import json, os, re, struct, subprocess, sys
f, vertical, want_audio = sys.argv[1], sys.argv[2] == '1', sys.argv[3] == '1'
fails = 0
def check(name, ok, detail=''):
    global fails
    fails += 0 if ok else 1
    print(f"{'PASS' if ok else 'FAIL'}  {name:<34} {detail}")
def info(name, detail):
    print(f"INFO  {name:<34} {detail}")

probe = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', f], capture_output=True, text=True).stdout)
v = next((s for s in probe['streams'] if s['codec_type'] == 'video'), None)
a = next((s for s in probe['streams'] if s['codec_type'] == 'audio'), None)
W, H = (1080, 1920) if vertical else (1920, 1080)
check('video codec H.264 High', v and v['codec_name'] == 'h264' and v.get('profile') == 'High', f"{v and v['codec_name']} {v and v.get('profile')}")
check(f'resolution {W}x{H}', v and (v['width'], v['height']) == (W, H), f"{v and v['width']}x{v and v['height']}")
check('60 fps constant', v and v['r_frame_rate'] == '60/1' and v['avg_frame_rate'] == '60/1', f"r={v and v['r_frame_rate']} avg={v and v['avg_frame_rate']}")
check('pixel format yuv420p', v and v.get('pix_fmt') == 'yuv420p', v and v.get('pix_fmt'))
tags = (v.get('color_space'), v.get('color_primaries'), v.get('color_transfer')) if v else None
check('BT.709 colour tags', tags == ('bt709', 'bt709', 'bt709'), str(tags))
dur = float(probe['format']['duration'])
frames = int(subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip() or 0)
check('frame count matches duration', abs(frames - round(float(v['duration']) * 60)) <= 1 if v else False, f"{frames} frames / {float(v['duration']) if v else 0:.3f}s")
br = int(probe['format'].get('bit_rate', 0))
info('duration / bitrate', f"{dur:.3f}s, {br/1e6:.1f} Mbps, {os.path.getsize(f)/1e6:.1f} MB")
check('size under GitHub 100 MB limit', os.path.getsize(f) < 100e6, f"{os.path.getsize(f)/1e6:.1f} MB")

# faststart: moov atom must come before mdat.
order = []
with open(f, 'rb') as fh:
    pos, size_total = 0, os.path.getsize(f)
    while pos < size_total and len(order) < 20:
        fh.seek(pos)
        hdr = fh.read(16)
        if len(hdr) < 8: break
        size, typ = struct.unpack('>I4s', hdr[:8])
        if size == 1: size = struct.unpack('>Q', hdr[8:16])[0]
        if size == 0: size = size_total - pos
        order.append(typ.decode('latin1'))
        pos += size
check('faststart (moov before mdat)', 'moov' in order and 'mdat' in order and order.index('moov') < order.index('mdat'), ' '.join(order))

if want_audio:
    check('audio AAC 48 kHz stereo', a and a['codec_name'] == 'aac' and a.get('sample_rate') == '48000' and a.get('channels') == 2,
          f"{a and a['codec_name']} {a and a.get('sample_rate')} ch={a and a.get('channels')}")
    if a:
        out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
        summ = out[out.rfind('Summary:'):]
        I = float(re.search(r'I:\s+(-?[\d.]+) LUFS', summ).group(1))
        tp = float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', summ).group(1))
        check('loudness -14.5 +/- 0.5 LUFS', -15.0 <= I <= -14.0, f"{I} LUFS")
        check('true peak <= -1.0 dBTP', tp <= -1.0, f"{tp} dBTP")
else:
    info('audio', 'skipped (--no-audio)')

err = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'null', '-'], capture_output=True, text=True).stderr.strip()
check('full decode without errors', err == '', err[:120])
md = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-an', '-vf', 'scale=480:-1,mpdecimate', '-vsync', 'vfr', '-f', 'null', '-'], capture_output=True, text=True).stderr
m = re.findall(r'frame=\s*(\d+)', md)
if m and frames:
    info('unique frames (mpdecimate)', f"{int(m[-1])}/{frames} = {100*int(m[-1])/frames:.0f}% (reference: 91%)")
print(f"\n{'ALL CHECKS PASSED' if fails == 0 else f'{fails} CHECK(S) FAILED'}")
sys.exit(1 if fails else 0)
PY
