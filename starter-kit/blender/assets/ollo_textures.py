"""Hand-drawn-style textures for Ollo, painted in code (Pillow, 4x supersampled, Lanczos down).

- Eye atlas  (4x2 cells): open, half, closed, happy, surprised, determined, sparkle, look-left
- Mouth atlas (4x2 cells): smile, open, o, grin, small, determined, cat, wobbly
- Poncho weave (wraps around the cape; bands near the hem), bedroll stripes

Cells are laid out so three.js can flip expressions by texture offset (repeat 1/4, 1/2).
The eye cell spans the face decal region x in [-0.25, 0.25] m, z in [1.10, 1.36] m (aspect ~1.92:1).
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

SS = 4  # supersampling factor

INK = (35, 22, 40, 255)
WHITE = (255, 255, 255, 255)
IRIS_TOP = (122, 52, 14, 255)
IRIS_BOTTOM = (255, 178, 74, 255)
PUPIL = (44, 20, 30, 255)
BROW = (118, 50, 26, 255)
BLUSH = (255, 128, 150, 140)
MOUTH = (110, 36, 52, 255)
TONGUE = (255, 132, 150, 255)
TEETH = (255, 252, 246, 255)

EYE_CELL = (512, 266)
MOUTH_CELL = (320, 180)


def _canvas(w, h):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def _down(img, w, h):
    return img.resize((w, h), Image.LANCZOS)


def _ellipse(d, cx, cy, rx, ry, fill=None, outline=None, width=0):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill, outline=outline, width=width)


def _arc_points(cx, cy, rx, ry, a0, a1, n=48):
    return [(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in [a0 + (a1 - a0) * i / (n - 1) for i in range(n)]]


def _thick_polyline(d, pts, width, fill):
    d.line(pts, fill=fill, width=int(width), joint="curve")
    r = width / 2
    for p in (pts[0], pts[-1]):
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=fill)


def _vertical_gradient(w, h, top, bottom):
    g = Image.new("RGBA", (w, h))
    px = g.load()
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(4))
        for x in range(w):
            px[x, y] = c
    return g


def _draw_eye(img, cx, cy, ew, eh, mirror, mode):
    """One eye centred at (cx, cy) in supersampled pixels. mirror=-1 for the character's right eye."""
    d = ImageDraw.Draw(img)
    rx, ry = ew / 2, eh / 2
    lash = max(3, int(eh * 0.085))
    if mode in ("closed",):
        pts = _arc_points(cx, cy - ry * 0.05, rx * 1.05, ry * 0.32, math.pi * 0.05, math.pi * 0.95)
        _thick_polyline(d, pts, lash * 1.1, INK)
        # small outer lash flick
        ox = cx + mirror * rx * 1.02
        _thick_polyline(d, [(ox, cy + ry * 0.05), (ox + mirror * rx * 0.28, cy - ry * 0.12)], lash * 0.7, INK)
        return
    if mode == "happy":
        pts = _arc_points(cx, cy + ry * 0.25, rx * 1.0, ry * 0.55, math.pi * 1.08, math.pi * 1.92)
        _thick_polyline(d, pts, lash * 1.25, INK)
        return
    scale = 1.18 if mode == "surprised" else 1.0
    rx2, ry2 = rx * scale, ry * scale
    # Eye shape mask (slightly flattened top for determined, lid for half)
    eye = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ed = ImageDraw.Draw(eye)
    _ellipse(ed, cx, cy, rx2, ry2, fill=WHITE)
    # Iris with vertical gradient
    look = -0.28 if mode == "look" else 0.0
    irx, iry = rx2 * (0.62 if mode == "surprised" else 0.8), ry2 * (0.64 if mode == "surprised" else 0.8)
    icx, icy = cx + mirror * 0 + look * rx2, cy + ry2 * 0.08
    grad = _vertical_gradient(int(irx * 2) + 2, int(iry * 2) + 2, IRIS_TOP, IRIS_BOTTOM)
    mask = Image.new("L", grad.size, 0)
    ImageDraw.Draw(mask).ellipse([0, 0, grad.size[0] - 1, grad.size[1] - 1], fill=255)
    eye.paste(grad, (int(icx - irx), int(icy - iry)), mask)
    # iris ring
    _ellipse(ed, icx, icy, irx, iry, outline=(90, 38, 16, 255), width=max(2, int(irx * 0.08)))
    # pupil
    prx, pry = irx * (0.32 if mode == "surprised" else 0.46), iry * (0.38 if mode == "surprised" else 0.52)
    _ellipse(ed, icx, icy + iry * 0.04, prx, pry, fill=PUPIL)
    # highlights
    if mode == "sparkle":
        for (hx, hy, s) in [(0.32, -0.38, 0.34), (-0.36, 0.34, 0.16), (0.42, 0.22, 0.1)]:
            _star(ed, icx + hx * irx, icy + hy * iry, irx * s)
    else:
        _ellipse(ed, icx + irx * 0.32, icy - iry * 0.38, irx * 0.27, iry * 0.25, fill=WHITE)
        _ellipse(ed, icx - irx * 0.34, icy + iry * 0.36, irx * 0.11, iry * 0.1, fill=WHITE)
    # Clip everything to the eye white shape
    shape = Image.new("L", img.size, 0)
    sd = ImageDraw.Draw(shape)
    _ellipse(sd, cx, cy, rx2, ry2, fill=255)
    lid_y = None
    if mode == "half":
        lid_y = cy - ry2 * 0.05
    elif mode == "determined":
        lid_y = cy - ry2 * 0.62
    if lid_y is not None:
        sd.rectangle([0, 0, img.size[0], lid_y], fill=0)
    img.paste(eye, (0, 0), shape)
    d = ImageDraw.Draw(img)
    # Lower lid thin line
    pts = _arc_points(cx, cy, rx2 * 0.98, ry2 * 0.98, math.pi * 0.2, math.pi * 0.8)
    _thick_polyline(d, pts, lash * 0.45, INK)
    # Upper lash line (follows the lid), thick, with an outer wing
    if lid_y is None:
        pts = _arc_points(cx, cy, rx2 * 1.03, ry2 * 1.02, math.pi * 1.1, math.pi * 1.9)
    else:
        half_w = rx2 * math.sqrt(max(0.0, 1 - ((lid_y - cy) / ry2) ** 2))
        pts = [(cx - half_w * 1.04, lid_y + lash * 0.2), (cx, lid_y - lash * 0.25), (cx + half_w * 1.04, lid_y + lash * 0.2)]
    _thick_polyline(d, pts, lash * 1.15, INK)
    end = pts[-1] if mirror > 0 else pts[0]
    _thick_polyline(d, [end, (end[0] + mirror * rx2 * 0.32, end[1] - ry2 * 0.16)], lash * 0.8, INK)
    # two little lashes
    for k in (0.15, 0.32):
        base = pts[int((1 - k) * (len(pts) - 1))] if mirror > 0 else pts[int(k * (len(pts) - 1))]
        _thick_polyline(d, [base, (base[0] + mirror * rx2 * 0.18, base[1] - ry2 * 0.2)], lash * 0.45, INK)


def _star(d, cx, cy, r):
    pts = []
    for i in range(8):
        a = -math.pi / 2 + i * math.pi / 4
        rr = r if i % 2 == 0 else r * 0.32
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=WHITE)


def _draw_brow(img, cx, cy, w, mirror, mode):
    d = ImageDraw.Draw(img)
    th = w * 0.16
    if mode == "surprised":
        cy -= w * 0.28
        pts = _arc_points(cx, cy + w * 0.25, w * 0.5, w * 0.32, math.pi * 1.15, math.pi * 1.85)
    elif mode == "determined":
        inner = (cx - mirror * w * 0.48, cy + w * 0.12)
        outer = (cx + mirror * w * 0.48, cy - w * 0.14)
        pts = [inner, ((inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2 - w * 0.04), outer]
    elif mode == "happy":
        pts = _arc_points(cx, cy + w * 0.2, w * 0.48, w * 0.28, math.pi * 1.12, math.pi * 1.88)
    else:
        pts = _arc_points(cx, cy + w * 0.22, w * 0.5, w * 0.26, math.pi * 1.12, math.pi * 1.88)
    # taper: thicker at inner end
    n = len(pts)
    for i in range(n - 1):
        t = i / (n - 1)
        inner_side = (1 - t) if mirror > 0 else t
        width = th * (0.55 + 0.6 * inner_side)
        d.line([pts[i], pts[i + 1]], fill=BROW, width=int(width))
        r = width / 2
        d.ellipse([pts[i][0] - r, pts[i][1] - r, pts[i][0] + r, pts[i][1] + r], fill=BROW)


def _draw_blush(img, cx, cy, w):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    _ellipse(d, cx, cy, w * 0.5, w * 0.24, fill=BLUSH)
    layer = layer.filter(ImageFilter.GaussianBlur(w * 0.08))
    img.alpha_composite(layer)
    d = ImageDraw.Draw(img)
    for k in (-1, 0, 1):
        x = cx + k * w * 0.22
        _thick_polyline(d, [(x + w * 0.06, cy - w * 0.08), (x - w * 0.06, cy + w * 0.08)], w * 0.035, (232, 96, 120, 220))


EYE_MODES = ["open", "half", "closed", "happy", "surprised", "determined", "sparkle", "look"]


def eye_atlas(path):
    cw, ch = EYE_CELL
    atlas = Image.new("RGBA", (cw * 4, ch * 2), (0, 0, 0, 0))
    for i, mode in enumerate(EYE_MODES):
        cell = _canvas(cw, ch)
        W, H = cw * SS, ch * SS
        for mirror, u in ((-1, 0.30), (1, 0.70)):
            # u is image-space left->right; image left = character's right (viewed from the front)
            _draw_blush(cell, W * (0.13 if mirror < 0 else 0.87), H * (1 - 0.17), W * 0.13)
            _draw_eye(cell, W * u, H * (1 - 0.42), W * 0.182, H * 0.52, mirror if u > 0.5 else -1, mode)
            brow_mode = {"happy": "happy", "surprised": "surprised", "determined": "determined", "sparkle": "happy"}.get(mode, "normal")
            _draw_brow(cell, W * u, H * (1 - 0.84), W * 0.15, 1 if u > 0.5 else -1, brow_mode)
        atlas.paste(_down(cell, cw, ch), ((i % 4) * cw, (i // 4) * ch))
    atlas.save(path)
    return path


MOUTH_MODES = ["smile", "open", "o", "grin", "small", "determined", "cat", "wobbly"]


def mouth_atlas(path):
    cw, ch = MOUTH_CELL
    atlas = Image.new("RGBA", (cw * 4, ch * 2), (0, 0, 0, 0))
    for i, mode in enumerate(MOUTH_MODES):
        img = _canvas(cw, ch)
        d = ImageDraw.Draw(img)
        W, H = cw * SS, ch * SS
        cx, cy = W / 2, H * 0.45
        lw = H * 0.075
        if mode == "smile":
            _thick_polyline(d, _arc_points(cx, cy - H * 0.12, W * 0.14, H * 0.2, math.pi * 0.18, math.pi * 0.82), lw, INK)
        elif mode == "small":
            _thick_polyline(d, _arc_points(cx, cy - H * 0.05, W * 0.07, H * 0.1, math.pi * 0.2, math.pi * 0.8), lw * 0.9, INK)
        elif mode == "determined":
            _thick_polyline(d, [(cx - W * 0.09, cy + H * 0.02), (cx + W * 0.09, cy - H * 0.01)], lw * 0.9, INK)
        elif mode in ("open", "grin"):
            wide = 0.2 if mode == "grin" else 0.14
            top = cy - H * (0.14 if mode == "grin" else 0.1)
            shape = [(cx - W * wide, top)] + _arc_points(cx, top, W * wide, H * (0.42 if mode == "grin" else 0.36), 0, math.pi)[::-1] + [(cx + W * wide, top)]
            d.polygon(shape, fill=MOUTH)
            m = Image.new("L", img.size, 0)
            ImageDraw.Draw(m).polygon(shape, fill=255)
            t = Image.new("RGBA", img.size, (0, 0, 0, 0))
            _ellipse(ImageDraw.Draw(t), cx, top + H * (0.42 if mode == "grin" else 0.34), W * wide * 0.7, H * 0.16, fill=TONGUE)
            if mode == "grin":
                ImageDraw.Draw(t).rectangle([cx - W * wide, top, cx + W * wide, top + H * 0.08], fill=TEETH)
            img.paste(t, (0, 0), Image.composite(m, Image.new("L", img.size, 0), m))
            d = ImageDraw.Draw(img)
            d.line(shape + [shape[0]], fill=INK, width=int(lw * 0.7), joint="curve")
        elif mode == "o":
            _ellipse(d, cx, cy, W * 0.06, H * 0.2, fill=MOUTH, outline=INK, width=int(lw * 0.7))
            _ellipse(d, cx, cy + H * 0.1, W * 0.035, H * 0.07, fill=TONGUE)
        elif mode == "cat":
            pts = _arc_points(cx - W * 0.06, cy - H * 0.06, W * 0.06, H * 0.14, math.pi * 0.1, math.pi * 0.9) + \
                  _arc_points(cx + W * 0.06, cy - H * 0.06, W * 0.06, H * 0.14, math.pi * 0.1, math.pi * 0.9)
            _thick_polyline(d, pts[:48], lw * 0.85, INK)
            _thick_polyline(d, pts[48:], lw * 0.85, INK)
        elif mode == "wobbly":
            pts = [(cx - W * 0.12 + W * 0.24 * k / 30, cy + H * 0.06 * math.sin(k / 30 * math.pi * 3)) for k in range(31)]
            _thick_polyline(d, pts, lw * 0.85, INK)
        atlas.paste(_down(img, cw, ch), ((i % 4) * cw, (i // 4) * ch))
    atlas.save(path)
    return path


def poncho_weave(path, w=1024, h=512, reps=8):
    """u wraps around the cape (seam-free with `reps` motif repeats), v=0 at the hem."""
    base = (108, 92, 231, 255)
    img = Image.new("RGBA", (w * 2, h * 2), base)
    d = ImageDraw.Draw(img)
    W, H = w * 2, h * 2
    # weave grain
    for y in range(0, H, 6):
        d.line([(0, y), (W, y)], fill=(96, 80, 214, 255), width=1)
    for x in range(0, W, 10):
        d.line([(x, 0), (x, H)], fill=(116, 100, 236, 255), width=1)

    def band(v0, v1):  # v from hem (bottom of image) upward
        return H * (1 - v1), H * (1 - v0)

    y0, y1 = band(0.0, 0.2)
    d.rectangle([0, y0, W, y1], fill=(255, 241, 214, 255))
    n = reps * 3
    for i in range(n + 1):  # coral zigzag
        x = W * i / n
        d.polygon([(x - W / n / 2, y1), (x, y0 + (y1 - y0) * 0.22), (x + W / n / 2, y1)], fill=(255, 111, 97, 255))
    y0, y1 = band(0.205, 0.235)
    d.rectangle([0, y0, W, y1], fill=(255, 201, 60, 255))
    y0, y1 = band(0.3, 0.46)
    d.rectangle([0, y0, W, y1], fill=(88, 72, 208, 255))
    n = reps * 2
    for i in range(n):
        cx, cy, rw, rh = W * (i + 0.5) / n, (y0 + y1) / 2, W / n * 0.42, (y1 - y0) * 0.42
        col = (60, 200, 180, 255) if i % 2 == 0 else (255, 201, 60, 255)
        d.polygon([(cx, cy - rh), (cx + rw, cy), (cx, cy + rh), (cx - rw, cy)], fill=col)
        d.ellipse([cx - rw * 0.22, cy - rh * 0.22, cx + rw * 0.22, cy + rh * 0.22], fill=(88, 72, 208, 255))
    y0, y1 = band(0.53, 0.55)
    d.rectangle([0, y0, W, y1], fill=(255, 241, 214, 255))
    y0, y1 = band(0.9, 1.0)
    d.rectangle([0, y0, W, y1], fill=(84, 68, 196, 255))
    n = reps * 6
    for i in range(n):
        cx, cy = W * (i + 0.5) / n, (y0 + y1) / 2
        d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=(255, 201, 60, 255))
    img.resize((w, h), Image.LANCZOS).save(path)
    return path


def stripes(path, colors, w=128, h=32):
    img = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(img)
    n = len(colors)
    for i, c in enumerate(colors):
        d.rectangle([w * i / n, 0, w * (i + 1) / n, h], fill=c)
    img.save(path)
    return path


def build_all(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    return {
        "eyes": eye_atlas(os.path.join(out_dir, "T_Ollo_Eyes_BC.png")),
        "mouth": mouth_atlas(os.path.join(out_dir, "T_Ollo_Mouth_BC.png")),
        "poncho": poncho_weave(os.path.join(out_dir, "T_Ollo_Poncho_BC.png")),
        "bedroll": stripes(os.path.join(out_dir, "T_Ollo_Bedroll_BC.png"),
                           [(47, 168, 154, 255), (47, 168, 154, 255), (255, 241, 214, 255), (31, 127, 117, 255)]),
    }


if __name__ == "__main__":
    import sys
    print(build_all(sys.argv[1] if len(sys.argv) > 1 else "out"))
