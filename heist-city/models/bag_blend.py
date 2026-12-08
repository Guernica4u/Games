# Builds the black tactical duffel and exports models/bag.glb.
#   blender -b --factory-startup --python models/bag_blend.py
# bag_*: the duffel, 62 x 30 x 30 cm, centred on the origin, long axis x, handles up (+y), back panel (against you) on +z, front pocket on -z.
# sling_* / gunsling_*: the duffel's cross-body strap and the shotgun's sling; harness_*: old backpack straps (unused). All built in the player's chest frame (x left, y up, z forward;
# chest is 35 cm wide, back at z -0.116, front at z 0.142, shoulders top out at y 0.256).
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blend_lib import reset, obj, box, bar, loft, finish

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bag.glb')
reset()
NYLON, POCKET, WEB, METAL, ZIP, BUCKLE = 0x1f2023, 0x26272b, 0x0e0e10, 0x44464b, 0x2a2b2e, 0x101011
STRAP, OLIVE = 0x1b1c1e, 0x4d5538  # duffel strap black like the bag; the shotgun sling olive
L, H, D = 0.62, 0.30, 0.30

def section(s, grow=0.0, n=24, e=0.38):  # rounded-square cross-section in (z, y): squarish but soft and stuffed
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n; c, si = math.cos(t), math.sin(t)
        pts.append(((D / 2 + grow) * s * math.copysign(abs(c) ** e, c), (H / 2 + grow) * s * math.copysign(abs(si) ** e, si)))
    return pts
ring = lambda x, s, grow=0.0: [(x, y, z) for z, y in section(s, grow)]
OUT_Z = -D / 2  # the face that shows when worn (the back panel, +z, rests against you)

# body: squarish and stuffed, the ends pulled in a little
loft('bag_body', NYLON, [ring(-L / 2, 0.84), ring(-L / 2 + 0.03, 0.97), ring(-0.1, 1.0), ring(0.1, 1.0), ring(L / 2 - 0.03, 0.97), ring(L / 2, 0.84)], 0.004)
for x in (-L / 2 + 0.03, L / 2 - 0.03):  # piping round each end seam
    loft('bag_piping', WEB, [ring(x - 0.005, 0.97, 0.004), ring(x + 0.005, 0.97, 0.004)], 0.002)
# top zip, end to end, with two pulls
box('bag_zip', ZIP, (0.54, 0.008, 0.024), (0, H / 2 + 0.002, 0), bevel=0.003)
for x in (-0.06, 0.06): box('bag_zipPull', METAL, (0.03, 0.012, 0.012), (x, H / 2 + 0.01, -0.016), bevel=0.003)

# big front pocket: a padded panel with bound edges and its own zip along the top
PK = OUT_Z - 0.016
box('bag_pocket', POCKET, (0.46, 0.19, 0.034), (0, -0.02, OUT_Z - 0.002), bevel=0.022)
for (w, h, x, y) in ((0.42, 0.012, 0, 0.075), (0.42, 0.012, 0, -0.115), (0.012, 0.15, 0.23, -0.02), (0.012, 0.15, -0.23, -0.02)):
    box('bag_binding', WEB, (w, h, 0.012), (x, y, PK - 0.002), bevel=0.003)
box('bag_pocketZip', ZIP, (0.4, 0.008, 0.008), (0, 0.058, PK - 0.003), bevel=0.002)
box('bag_pocketPull', METAL, (0.012, 0.026, 0.008), (0.17, 0.046, PK - 0.008), bevel=0.003)
box('bag_tag', 0x2c2e33, (0.045, 0.018, 0.004), (-0.07, 0.03, PK - 0.002), bevel=0.0015)

# two webbing straps round the girth, over the pocket, each with a side-release buckle
for x in (-0.17, 0.17):
    loft('bag_girth', WEB, [ring(x - 0.021, 1.0, 0.006), ring(x + 0.021, 1.0, 0.006)], 0.003)
    box('bag_strapFront', WEB, (0.042, 0.25, 0.008), (x, -0.01, PK - 0.008), bevel=0.003)
    box('bag_buckle', BUCKLE, (0.05, 0.05, 0.016), (x, -0.045, PK - 0.016), bevel=0.006)
    box('bag_buckleTab', BUCKLE, (0.03, 0.02, 0.012), (x, -0.008, PK - 0.016), bevel=0.004)

# end pockets: a zipped panel on each end, and a webbing tab at the top corner that the shoulder strap clips to
box('bag_endPocket', POCKET, (0.035, 0.17, 0.2), (L / 2 + 0.002, -0.02, 0), bevel=0.015)
box('bag_endZip', ZIP, (0.008, 0.008, 0.17), (L / 2 + 0.02, 0.05, 0), bevel=0.002)
for sx in (-1, 1):
    box('bag_endTab', WEB, (0.03, 0.05, 0.035), (sx * (L / 2 + 0.006), H / 2 - 0.03, 0), bevel=0.005)

# carry handles over the top, joined by a grip wrap
for z in (-0.055, 0.055):
    bar('bag_handle', WEB, (-0.17, H / 2, z), (-0.1, H / 2 + 0.06, z), 0.03, 0.012, bevel=0.004)
    bar('bag_handle', WEB, (-0.1, H / 2 + 0.06, z), (0.1, H / 2 + 0.06, z), 0.03, 0.012, bevel=0.004)
    bar('bag_handle', WEB, (0.1, H / 2 + 0.06, z), (0.17, H / 2, z), 0.03, 0.012, bevel=0.004)
box('bag_grip', WEB, (0.1, 0.03, 0.14), (0, H / 2 + 0.062, 0), bevel=0.012)

# worn: shoulder straps from the top of the bag, over the shoulders, down the chest, tucked under the arms
for s in (1, -1):
    pts = [(s * 0.09, 0.17, -0.15), (s * 0.095, 0.262, -0.07), (s * 0.1, 0.258, 0.06), (s * 0.105, 0.13, 0.152),
           (s * 0.12, 0.0, 0.152), (s * 0.16, -0.02, 0.08)]
    for a, b in zip(pts, pts[1:]): bar('harness_strap', WEB, a, b, 0.05, 0.016, bevel=0.005)
    bar('harness_buckle', METAL, (s * 0.103, 0.10, 0.162), (s * 0.106, 0.07, 0.162), 0.045, 0.01, bevel=0.003)
bar('harness_sternum', WEB, (0.11, 0.15, 0.158), (-0.11, 0.15, 0.158), 0.025, 0.012, bevel=0.004)

# ---------- slings (player's chest frame, as the harness): straps that lie flat on the body ----------
def ribbon(name, h, pts, w, t):  # a flat strap through pts; its face turned to the body (away from the torso's axis, up over the shoulders)
    pts = [Vector(p) for p in pts]; rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        o = Vector((p.x, max(0.0, p.y - 0.12) * 2.5, p.z)); o = (o - d * o.dot(d)).normalized(); s = d.cross(o).normalized()
        rings.append([p + s * (sx * w / 2) + o * (sy * t / 2) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
    return loft(name, h, rings, 0.0015, 2)
# duffel: resting flat on the back (bag top centre at (-0.05, 0.03, -0.26)), pitched -0.08 so its bottom tucks in against you, yawed 0.05,
# rolled 0.12 (left end a little up); the strap runs from its right end round the right flank, up across the chest, over the left
# shoulder and down the back to its left end
ribbon('sling_strap', STRAP, [(-0.357, -0.007, -0.242), (-0.25, 0.02, -0.165), (-0.205, 0.02, -0.06), (-0.18, 0.0, 0.075), (-0.1, 0.03, 0.145),
                             (-0.01, 0.1, 0.168), (0.07, 0.19, 0.15), (0.108, 0.25, 0.08), (0.115, 0.268, 0.0), (0.115, 0.235, -0.1),
                             (0.13, 0.15, -0.15), (0.17, 0.12, -0.165), (0.22, 0.09, -0.21), (0.257, 0.067, -0.278)], 0.042, 0.007)
box('sling_pad', NYLON, (0.05, 0.024, 0.13), (0.118, 0.268, -0.005), bevel=0.008)  # shoulder pad
for p in ((-0.357, -0.014, -0.242), (0.257, 0.06, -0.278)): box('sling_ring', METAL, (0.012, 0.034, 0.03), p, bevel=0.003)
# shotgun on the back, lying on its side (grip behind the right shoulder, muzzle at the left hip): its sling, stock swivel over the right shoulder,
# across the chest to the left hip, round to the swivel at the magazine cap
ribbon('gunsling_strap', OLIVE, [(-0.239, 0.313, -0.154), (-0.165, 0.29, -0.125), (-0.14, 0.268, -0.04), (-0.12, 0.235, 0.075), (-0.07, 0.15, 0.162),
                                (0.01, 0.04, 0.17), (0.085, -0.06, 0.15), (0.15, -0.14, 0.11), (0.2, -0.22, 0.02), (0.25, -0.3, -0.09),
                                (0.33, -0.40, -0.15), (0.383, -0.458, -0.156)], 0.032, 0.006)
finish(OUT)
