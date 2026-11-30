"""Ollo, the sunstone courier, as a fennec fox: the SDF sculpt (geometry and colour only, no Blender).

Design: an original mascot hero in the reference's family. One simple, iconic, seamless form with a warm
dominant colour that pops against the green and blue world, readable at gameplay size. Signature
silhouette: giant cupped fennec ears, a pointed muzzle, cheek fluff and a bushy, dark-tipped tail.
Mascot proportions (~3.2 heads without the ears); A-pose arms so the rig and auto-weights stay clean.
Axes: Z up, faces -Y, feet on z = 0. About 1.47 m to the ear tips.
"""
import math
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lib"))
from sdf import Sculpt, ellipsoid, round_cone, sphere, chain, frame  # noqa: E402

PAL = dict(
    fur="#EA7A24",       # rich fennec orange: the hero colour, complementary to the world's greens and blues
    furDark="#B85020",   # ear tips, paws
    cream="#FFF0D8",     # muzzle, cheeks, chest, inner tail
    earIn="#FFC9B0",     # inner ear
    tailTip="#4A3328",   # fennec tail tip
)

HEAD_C = (0.0, 0.0, 0.985)
HEAD_R = (0.198, 0.18, 0.178)
MUZZLE = ((0.0, -0.1, 0.935), (0.0, -0.238, 0.903), 0.08, 0.033)
NOSE_C = (0.0, -0.268, 0.912)
EAR = dict(base=(0.095, 0.012, 1.08), tip=(0.215, 0.04, 1.425), rb=0.1, rt=0.032, thick=0.55)
SHOULDER, ELBOW, WRIST, PAW = (0.118, 0.0, 0.725), (0.235, 0.0, 0.628), (0.322, -0.018, 0.548), (0.345, -0.03, 0.512)
HIP, KNEE, ANKLE = (0.086, 0.0, 0.445), (0.092, -0.028, 0.252), (0.092, 0.022, 0.075)
FOOT_C = (0.094, -0.045, 0.047)
TAIL = [(0.0, 0.105, 0.47), (0.0, 0.205, 0.5), (0.0, 0.3, 0.6), (0.0, 0.345, 0.745), (0.0, 0.318, 0.875), (0.0, 0.27, 0.94)]
TAIL_R = [0.045, 0.078, 0.108, 0.104, 0.075, 0.03]
EYE_C = (0.088, None, 1.02)   # eye centres (x, -, z): decals placed by the Blender script


def mirror(p, s):
    return (s * p[0], p[1], p[2])


def ear_fns(s):
    """A flattened, cupped ear: round cone in a local frame, squashed front-to-back, cup carved from the front."""
    base, tip = mirror(EAR["base"], s), mirror(EAR["tip"], s)
    ax = [t - b for t, b in zip(tip, base)]
    L = math.sqrt(sum(a * a for a in ax))
    up = [a / L for a in ax]
    # local x = across the ear (outward), local y = ear normal (front-back), local z = along the ear
    fwd = (0.0, -1.0, 0.0)
    across = [fwd[1] * up[2] - fwd[2] * up[1], fwd[2] * up[0] - fwd[0] * up[2], fwd[0] * up[1] - fwd[1] * up[0]]  # fwd x up: local z = up
    shape = round_cone((0, 0, 0), (0, 0, L), EAR["rb"], EAR["rt"])
    outer = frame(shape, base, across, fwd, scale=(1.0, EAR["thick"], 1.0))
    cup_shape = round_cone((0, 0, 0.045), (0, 0, L - 0.045), EAR["rb"] * 0.74, EAR["rt"] * 0.55)
    cup_origin = [base[0], base[1] - 0.034, base[2]]
    cup = frame(cup_shape, cup_origin, across, fwd, scale=(1.0, EAR["thick"] * 0.7, 1.0))
    return outer, cup, tip


def build():
    S = Sculpt()
    F, FD, CR = PAL["fur"], PAL["furDark"], PAL["cream"]

    # ---- head + muzzle + fluff (one blend group: the face melts together)
    S.add(ellipsoid(HEAD_C, HEAD_R), k=0.03, color=F, group="body")
    S.add(round_cone(*MUZZLE), k=0.055, color=F, group="body")
    for s in (-1, 1):
        # cheek fluff: two soft spikes per side
        S.add(round_cone(mirror((0.14, -0.04, 0.92), s), mirror((0.222, -0.02, 0.86), s), 0.058, 0.018), k=0.035, color=CR, group="body")
        S.add(round_cone(mirror((0.125, -0.035, 0.885), s), mirror((0.19, -0.02, 0.815), s), 0.048, 0.015), k=0.035, color=CR, group="body")
    # crown tuft between the ears
    S.add(round_cone((0.0, -0.05, 1.12), (0.0, -0.105, 1.175), 0.04, 0.014), k=0.03, color=F, group="body")
    # neck, chest, belly, hips
    S.add(round_cone((0, 0.0, 0.74), (0, -0.005, 0.87), 0.082, 0.09), k=0.05, color=F, group="body")
    S.add(ellipsoid((0, -0.004, 0.7), (0.122, 0.106, 0.105)), k=0.06, color=F, group="body")
    S.add(ellipsoid((0, 0.004, 0.56), (0.172, 0.152, 0.158)), k=0.07, color=F, group="body")   # round, pear-shaped belly
    S.add(ellipsoid((0, 0.014, 0.462), (0.152, 0.13, 0.1)), k=0.05, color=F, group="body")
    # legs (blend with the hips; feet as soft paws)
    for s in (-1, 1):
        S.add(round_cone(mirror(HIP, s), mirror(KNEE, s), 0.08, 0.058), k=0.035, color=F, group="body")
        S.add(round_cone(mirror(KNEE, s), mirror(ANKLE, s), 0.057, 0.042), k=0.015, color=F, group="body")
        S.add(ellipsoid(mirror(FOOT_C, s), (0.064, 0.1, 0.05)), k=0.025, color=FD, group="body")
    # tail: bushy chain off the lower back
    S.add(chain(TAIL, TAIL_R), k=0.045, color=F, group="body")

    # ---- arms: their own blend groups (never glue onto the torso), joined by shoulder fillets
    for s, g in ((-1, "arm_r"), (1, "arm_l")):
        S.add(round_cone(mirror(SHOULDER, s), mirror(ELBOW, s), 0.051, 0.04), k=0.02, color=F, group=g)
        S.add(round_cone(mirror(ELBOW, s), mirror(WRIST, s), 0.04, 0.034), k=0.012, color=F, group=g)
        S.add(ellipsoid(mirror(PAW, s), (0.047, 0.05, 0.056)), k=0.02, color=FD, group=g)
        S.add(sphere(mirror((0.322, -0.068, 0.53), s), 0.018), k=0.012, color=FD, group=g)  # thumb
        S.fillet(ellipsoid(mirror((0.1, 0.0, 0.73), s), (0.055, 0.06, 0.05)), k=0.035)

    # ---- ears: outer shell, cupped inside
    ear_tips = []
    for s in (-1, 1):
        outer, cup, tip = ear_fns(s)
        S.add(outer, k=0.04, color=F, group="body")
        S.carve(cup, k=0.012)
        ear_tips.append(tip)
        S.paint(cup, PAL["earIn"], soft=0.012)
        S.paint(sphere(tip, 0.075), FD, soft=0.03)

    # ---- colour regions (paint only)
    S.paint(ellipsoid((0, -0.2, 0.888), (0.085, 0.1, 0.05)), CR, soft=0.014)          # muzzle underside
    S.paint(ellipsoid((0, -0.13, 0.9), (0.15, 0.075, 0.055)), CR, soft=0.016)         # lower face
    S.paint(ellipsoid((0, -0.11, 0.63), (0.095, 0.06, 0.15)), CR, soft=0.02)          # chest + belly
    S.paint(sphere(TAIL[-1], 0.1), PAL["tailTip"], soft=0.03)                         # tail tip
    for s in (-1, 1):
        S.paint(sphere(mirror(ANKLE, s), 0.06), FD, soft=0.025)                      # socks
        S.paint(sphere(mirror(WRIST, s), 0.045), FD, soft=0.02)
    return S


BBOX = dict(lo=(-0.44, -0.33, -0.02), hi=(0.44, 0.48, 1.49))


if __name__ == "__main__":
    import time
    t0 = time.time()
    S = build()
    V, Fc = S.mesh(**BBOX, h=0.006)
    print("verts", len(V), "faces", len(Fc), "%.1fs" % (time.time() - t0))
