#!/usr/bin/env python3
"""Reference match: measure a cut against the goal reference and fail what is out of band.

Editing and motion are measured the way animate's shot log does it (cth9191/animate,
tools/measure/shotlog.py, MIT): frame differences on a 270x270 grey proxy. Loudness comes from ffmpeg
ebur128. Brightness (spectral centroid) and onsets come from 100 ms windows.

  python3 tools/refmatch.py out/clip.mp4 --ref /tmp/encore-reference/reference-1080p60.mp4 [--json out/refmatch.json] [--no-fail]

Without --ref, the stored reference numbers below are used (measured 2026-11-30 from the 40 s reference).
Bands are relative to the reference, except loudness and true peak, which follow the delivery spec.
Exit 1 if any band fails, unless --no-fail is given.
"""
import json, re, subprocess, sys
import numpy as np

S = 270
REF_STORED = {"duration": 39.97, "fps": 60, "cuts": 9, "cuts_per_10s": 2.25, "motion": 5.75, "static_pct": 2.6, "held_pct": 11.3,
              "first_second_motion": 9.22, "lufs": -15.1, "lra": 3.1, "true_peak": -1.4, "centroid_hz": 1586,
              "onsets_per_s": 2.77, "loudest_s": 29.3, "dip_before_loudest_db": 14.9}


def frames(v):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", v, "-vf", f"scale={S}:{S}:flags=area,format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, S, S).astype(np.int16)


def fps_of(v):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", v],
                       capture_output=True, text=True).stdout.strip().splitlines()[0].strip(", ")
    a, b = (r.split("/") + ["1"])[:2]
    return max(1, round(float(a) / float(b or 1)))


def ebur128(v):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", v, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    tail = err[err.rfind("Summary:"):]
    get = lambda k: float(re.search(k + r":\s*(-?[\d.]+)", tail).group(1))
    return get("I"), get("LRA"), get("Peak")


def audio(v, sr=16000):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", v, "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768, sr


def measure(v):
    fps = fps_of(v)
    F = frames(v)
    n = len(F)
    d = np.zeros(n)
    for f in range(1, n):
        d[f] = np.abs(F[f] - F[f - 1]).mean()
    med = np.array([np.median(d[max(1, f - 12):f + 13]) for f in range(n)])
    cuts = [f for f in range(1, n) if d[f] > max(8, 4 * med[f]) and d[f] >= d[f - 1] and d[f] >= d[min(n - 1, f + 1)]]
    secs = max(1, n // fps)
    per_sec = np.array([d[s * fps:(s + 1) * fps].mean() for s in range(secs)])
    m = {"duration": round(n / fps, 2), "fps": fps, "cuts": len(cuts), "cuts_per_10s": round(len(cuts) / (n / fps) * 10, 2),
         "motion": round(float(np.median(per_sec)), 2), "static_pct": round(float((per_sec < 1.0).mean() * 100), 1),
         "held_pct": round(float((d < 0.8).mean() * 100), 1), "first_second_motion": round(float(per_sec[0]), 2)}
    x, sr = audio(v)
    if len(x) < sr:
        m.update(lufs=None, lra=None, true_peak=None, centroid_hz=None, onsets_per_s=None)
        return m
    m["lufs"], m["lra"], m["true_peak"] = ebur128(v)
    win = sr // 10
    nw = len(x) // win
    rms = np.array([np.sqrt((x[i * win:(i + 1) * win] ** 2).mean() + 1e-12) for i in range(nw)])
    db = 20 * np.log10(rms + 1e-9)
    flux = np.maximum(0, np.diff(rms, prepend=rms[0]))
    onsets = (flux > 2.5 * (np.median(flux) + 1e-6)) & (flux > 0.01)
    cen, wts = [], []
    for s in range(len(x) // sr):
        seg = x[s * sr:(s + 1) * sr]
        spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
        fr = np.fft.rfftfreq(len(seg), 1 / sr)
        cen.append((spec * fr).sum() / (spec.sum() + 1e-9))
        wts.append((seg ** 2).mean())
    loud = int(db.argmax())
    pre = db[max(0, loud - 30):max(1, loud - 2)]  # the 3 s before the loudest moment
    m.update(centroid_hz=round(float(np.average(cen, weights=np.array(wts) + 1e-12))), onsets_per_s=round(float(onsets.sum() / (nw / 10)), 2),
             loudest_s=round(loud / 10, 1), dip_before_loudest_db=round(float(np.median(db) - pre.min()), 1) if len(pre) else 0.0)
    return m


def bands(c, r):
    """(metric, candidate, target text, pass)"""
    rel = lambda k, lo, hi: (k, c.get(k), f"{r[k] * lo:.4g}..{r[k] * hi:.4g} (ref {r[k]})", c.get(k) is not None and r[k] * lo <= c[k] <= r[k] * hi)
    rows = [rel("motion", 0.6, 1.6),
            ("static_pct", c["static_pct"], f"<= {r['static_pct'] + 10:.4g} (ref {r['static_pct']})", c["static_pct"] <= r["static_pct"] + 10),
            ("first_second_motion", c["first_second_motion"], "> 1.0 (opens on gameplay)", c["first_second_motion"] > 1.0)]
    if c.get("lufs") is not None:
        rows += [("lufs", c["lufs"], "-15.5..-13.5 (spec -14.5)", -15.5 <= c["lufs"] <= -13.5),
                 ("true_peak", c["true_peak"], "<= -1.0 dBTP (spec)", c["true_peak"] <= -1.0),
                 rel("centroid_hz", 0.75, 1.25), rel("onsets_per_s", 0.7, 1.3),
                 ("dip_before_loudest_db", c["dip_before_loudest_db"], ">= 6 dB (silence before the payoff)", c["dip_before_loudest_db"] >= 6)]
    return rows


def main():
    a = sys.argv[1:]
    ref_path = a[a.index("--ref") + 1] if "--ref" in a else None
    out_json = a[a.index("--json") + 1] if "--json" in a else None
    no_fail = "--no-fail" in a
    files = [x for i, x in enumerate(a) if not x.startswith("--") and (i == 0 or a[i - 1] not in ("--ref", "--json"))]
    if not files:
        sys.exit(__doc__)
    ref = measure(ref_path) if ref_path else REF_STORED
    report, failed = {"reference": ref, "candidates": {}}, False
    for v in files:
        c = measure(v)
        rows = bands(c, ref)
        report["candidates"][v] = {"metrics": c, "bands": [dict(metric=k, value=val, target=t, ok=ok) for k, val, t, ok in rows]}
        print(f"\n### {v}  ({c['duration']} s @ {c['fps']} fps, {c['cuts']} hard cuts, {c['cuts_per_10s']}/10 s; ref {ref['cuts_per_10s']}/10 s)")
        print("| metric | this cut | target | |\n|---|---|---|---|")
        for k, val, t, ok in rows:
            print(f"| {k} | {val} | {t} | {'PASS' if ok else 'FAIL'} |")
            failed |= not ok
    if out_json:
        json.dump(report, open(out_json, "w"), indent=1)
    sys.exit(1 if failed and not no_fail else 0)


if __name__ == "__main__":
    main()
