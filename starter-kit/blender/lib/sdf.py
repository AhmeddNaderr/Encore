"""Signed-distance sculpting for characters and organic props.

Smooth-blended primitives are melted into ONE seamless surface (marching cubes), the way a clay sculpt or a
vinyl toy is a single form. This replaces the old intersecting-primitive look. Colour comes from soft
"paint" volumes evaluated at the final vertices, so regions (muzzle, belly, inner ears, socks, tail tip)
have clean, sculpted edges.

numpy + scikit-image only. Blender wraps the result (see assets/ollo_fox.py).

    S = Sculpt()
    S.add(ellipsoid((0, 0, 1), (0.2, 0.18, 0.17)), k=0.04, color="#F3963F")   # k = blend radius (m)
    S.carve(round_cone(a, b, 0.05, 0.01), k=0.01)                             # smooth subtraction
    S.paint(sphere((0, -0.2, 0.9), 0.08), "#FFF1D6", soft=0.015)               # colour only
    verts, faces = S.mesh(lo=(-.5, -.5, 0), hi=(.5, .5, 1.5), h=0.005)
    rgba = S.colors(verts)

Parts can belong to blend groups: parts in the same group melt together with their own k. Groups are joined
to each other with a hard union plus an optional fillet, so arms never glue onto the torso.
"""
import numpy as np
from skimage.measure import marching_cubes


def _v(x):
    return np.asarray(x, dtype=np.float32)


def hex_rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


# ---------------------------------------------------------------- primitives (each returns fn(P) -> d)
def sphere(c, r):
    c = _v(c)
    return lambda P: np.linalg.norm(P - c, axis=-1) - r


def ellipsoid(c, radii):
    """Inigo Quilez's bound for an axis-aligned ellipsoid."""
    c, r = _v(c), _v(radii)

    def f(P):
        q = (P - c) / r
        k0 = np.linalg.norm(q, axis=-1)
        k1 = np.linalg.norm(q / r, axis=-1)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)
    return f


def round_cone(a, b, ra, rb):
    """Capsule with different radii at its ends (IQ sdRoundCone)."""
    a, b = _v(a), _v(b)
    ba = b - a
    l2 = float(ba @ ba)
    rr = ra - rb
    a2 = l2 - rr * rr
    il2 = 1.0 / l2

    def f(P):
        pa = P - a
        y = pa @ ba
        z = y - l2
        w = pa * l2 - y[..., None] * ba
        x2 = np.einsum("...i,...i->...", w, w)
        y2 = y * y * l2
        z2 = z * z * l2
        k = np.sign(rr) * rr * rr * x2
        d_mid = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - ra
        d_b = np.sqrt(x2 + z2) * il2 - rb
        d_a = np.sqrt(x2 + y2) * il2 - ra
        return np.where(np.sign(z) * a2 * z2 > k, d_b, np.where(np.sign(y) * a2 * y2 < k, d_a, d_mid))
    return f


def chain(points, radii):
    """Smoothly joined round cones through points (tails, tufts, curled forms)."""
    segs = [round_cone(points[i], points[i + 1], radii[i], radii[i + 1]) for i in range(len(points) - 1)]
    return lambda P: np.minimum.reduce([s(P) for s in segs])


def frame(fn, origin, x_axis, y_axis, scale=(1.0, 1.0, 1.0)):
    """Evaluate fn in a local frame (origin + orthonormal axes), with per-axis squash.
    fn is authored around the local origin. The distance is scaled by the smallest factor, which keeps it a
    conservative bound."""
    o = _v(origin)
    xa = _v(x_axis) / np.linalg.norm(x_axis)
    ya = _v(y_axis) - (_v(y_axis) @ xa) * xa
    ya /= np.linalg.norm(ya)
    za = np.cross(xa, ya)
    R = np.stack([xa, ya, za], axis=0)  # world -> local
    s = _v(scale)

    def f(P):
        q = ((P - o) @ R.T) / s
        return fn(q) * float(s.min())
    return f


# ---------------------------------------------------------------- operators
def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


class Sculpt:
    def __init__(self):
        self.groups = {}   # name -> list of (fn, k, color)
        self.order = []
        self.carves = []   # (fn, k)
        self.paints = []   # (fn, rgb, soft)
        self.fillets = []  # (fn, k): extra blobs melted into everything (joins between groups)

    def add(self, fn, k=0.02, color="#FFFFFF", group="body"):
        if group not in self.groups:
            self.groups[group] = []
            self.order.append(group)
        self.groups[group].append((fn, k, hex_rgb(color)))

    def carve(self, fn, k=0.01):
        self.carves.append((fn, k))

    def paint(self, fn, color, soft=0.01):
        self.paints.append((fn, hex_rgb(color), soft))

    def fillet(self, fn, k=0.03):
        self.fillets.append((fn, k))

    # -- fields
    def group_field(self, name, P):
        d = None
        for fn, k, _ in self.groups[name]:
            di = fn(P)
            d = di if d is None else smin(d, di, k)
        return d

    def field(self, P):
        d = None
        for g in self.order:
            dg = self.group_field(g, P)
            d = dg if d is None else np.minimum(d, dg)
        for fn, k in self.fillets:
            d = smin(d, fn(P), k)
        for fn, k in self.carves:
            d = smax(d, -fn(P), k)
        return d

    def mesh(self, lo, hi, h=0.005, chunk=48):
        lo, hi = _v(lo), _v(hi)
        n = np.ceil((hi - lo) / h).astype(int) + 1
        vol = np.empty(tuple(n), dtype=np.float32)
        ys = lo[1] + h * np.arange(n[1], dtype=np.float32)
        zs = lo[2] + h * np.arange(n[2], dtype=np.float32)
        for i0 in range(0, n[0], chunk):  # x slabs keep memory bounded
            xs = lo[0] + h * np.arange(i0, min(n[0], i0 + chunk), dtype=np.float32)
            P = np.stack(np.meshgrid(xs, ys, zs, indexing="ij"), axis=-1)
            vol[i0:i0 + len(xs)] = self.field(P)
        verts, faces, _, _ = marching_cubes(vol, level=0.0, spacing=(h, h, h))
        return verts + lo, faces

    def colors(self, V, softness=0.012):
        """Base colour = soft-min-weighted part colours (smooth at blend seams), then paint layers."""
        V = _v(V)
        ds, cs = [], []
        for g in self.order:
            for fn, _, c in self.groups[g]:
                ds.append(fn(V))
                cs.append(c)
        D = np.stack(ds, axis=0)
        W = np.exp(-(D - D.min(axis=0)) / softness)
        col = (W[..., None] * np.stack(cs, axis=0)[:, None, :]).sum(0) / W.sum(0)[:, None]
        for fn, c, soft in self.paints:
            t = smoothstep(soft, -soft, fn(V))[:, None]
            col = col * (1 - t) + c * t
        return np.concatenate([col, np.ones((len(V), 1), np.float32)], axis=1)
