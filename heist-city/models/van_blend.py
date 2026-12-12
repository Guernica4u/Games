# Builds the armored van's outside and its rear door, and exports models/van.glb.
#   blender -b --factory-startup --python models/van_blend.py
# Van frame = the car frame: +z forward, +x the driver's side, y up, origin at wheel-mount height (ground ~0.71 down).
# body_*: one solid body (side profile pushed across the width) with the cab, the cargo room, the door opening, the windows
# and the wheel arches cut out of it, so it reads as one piece; crisp small chamfers, no round "bubble" blocks.
# glass_*: windscreen and cab side windows. door_*: the rear door in its hinge frame (hinge at the origin on the floor's back
# edge, door standing up +y, outer face toward -z); it drops down into the ramp, so its inner face is tread plate.
# The inside (floor, liners, seats, rack, shelves) stays in the game's code. No mirrors.
import bpy, bmesh, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blend_lib import reset, obj, box, bar, cyl_x, cut, finish

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'van.glb')
reset()
BODY, TRIM, DARK, METAL, RED, LENS, TREAD, GROOVE = 0x4a5058, 0x15171a, 0x0c0e10, 0x55595e, 0x5a1012, 0x8a8f94, 0x2e3236, 0x1c1f22
HW = 1.17          # half width
FLOOR, ROOF_IN = 0.36, 2.36
DL = 1.84          # door height: the opening runs from the floor to 2.20

def prism(name, h, poly, x0, x1, bevel=0.02):  # a (z, y) outline pushed across x0..x1
    bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for z, y in poly]; b = [bm.verts.new((x1, y, z)) for z, y in poly]; n = len(poly)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    return obj(name, bm, h, bevel, 1)

# ---------- the body: side profile nose to tail ----------
WS_TOP, WS_BOT = (1.28, 2.40), (1.98, 1.32)   # the windscreen's slope, (z, y)
PROFILE = [(-3.22, 0.0), (3.30, 0.0), (3.30, 1.08), (3.20, 1.22), (WS_BOT[0], WS_BOT[1]), (WS_TOP[0], WS_TOP[1]), (1.12, 2.44), (-3.22, 2.44)]
body = prism('body_shell', BODY, PROFILE, -HW, HW, 0.03)
cut(body, box('cut_cargo', None, (2 * 1.08, ROOF_IN - FLOOR, 3.9), (0, (FLOOR + ROOF_IN) / 2, -1.16)))
cut(body, box('cut_door', None, (1.76, 2.20 - FLOOR, 0.5), (0, (FLOOR + 2.20) / 2, -3.2)))
cut(body, prism('cut_cab', None, [(0.87, FLOOR), (0.87, ROOF_IN), (1.22, ROOF_IN), (1.91, 1.30), (1.91, FLOOR)], -1.08, 1.08, 0))
def along(t, off):  # a point on the windscreen slope (t 0 top .. 1 bottom), pushed out along its normal by off
    dz, dy = WS_BOT[0] - WS_TOP[0], WS_BOT[1] - WS_TOP[1]; L = math.hypot(dz, dy); nz, ny = dy / L, -dz / L
    nz, ny = (-nz, -ny) if nz < 0 else (nz, ny)  # outward = forward/up
    return (WS_TOP[0] + dz * t + nz * off, WS_TOP[1] + dy * t + ny * off)
cut(body, prism('cut_screen', None, [along(0.07, 0.3), along(0.93, 0.3), along(0.93, -0.3), along(0.07, -0.3)], -1.0, 1.0, 0))
SIDE_WIN = [(0.95, 1.36), (0.95, 2.28), (1.24, 2.28), (1.82, 1.36)]
cut(body, prism('cut_sidewin', None, SIDE_WIN, -1.4, 1.4, 0))
for z in (2.2, -2.05):
    for s in (1, -1): cut(body, cyl_x('cut_arch', None, 0.6, 0.5, (s * 1.0, -0.27, z), seg=36))
for s in (1, -1):  # cab door seams
    for z in (0.92, 1.93): cut(body, box('cut_seam', None, (0.03, 1.22, 0.012), (s * HW, 0.7, z)))
    cut(body, box('cut_seam', None, (0.03, 0.012, 1.0), (s * HW, 0.09, 1.425)))

# ---------- outside details ----------
box('body_frame', TRIM, (1.44, 0.14, 6.0), (0, -0.06, 0), bevel=0.01)
box('body_bumperF', TRIM, (2.42, 0.32, 0.22), (0, 0.06, 3.40), bevel=0.025)
box('body_bumperR', TRIM, (2.38, 0.24, 0.22), (0, 0.0, -3.32), bevel=0.02)
box('body_step', METAL, (0.9, 0.025, 0.14), (0, 0.13, -3.36), bevel=0.006)
box('body_grille', DARK, (1.46, 0.62, 0.03), (0, 0.72, 3.30), bevel=0.006)
for k in range(5): box('body_bar', 0x3a3e43, (1.38, 0.035, 0.03), (0, 0.48 + k * 0.12, 3.315), bevel=0.004)
for s in (1, -1):
    box('body_lamp', DARK, (0.34, 0.22, 0.03), (s * 0.9, 0.86, 3.30), bevel=0.006)
    box('body_lens', LENS, (0.28, 0.16, 0.02), (s * 0.9, 0.86, 3.315), bevel=0.004)
    box('body_tail', RED, (0.14, 0.34, 0.03), (s * 1.02, 1.05, -3.23), bevel=0.006)
    box('body_handle', METAL, (0.03, 0.04, 0.18), (s * 1.18, 1.0, 1.2), bevel=0.008)
    for z in (-2.3, -0.9): box('body_slot', DARK, (0.03, 0.22, 0.52), (s * 1.17, 1.68, z), bevel=0.006)  # armored slits

# ---------- glass ----------
a, b = along(0.05, -0.03), along(0.95, -0.03)
bar('glass_screen', 0x182029, (0, a[1], a[0]), (0, b[1], b[0]), 2.04, 0.012, bevel=0)
for s in (1, -1): prism('glass_side', 0x182029, SIDE_WIN, s * 1.13 - 0.006, s * 1.13 + 0.006, 0)

# ---------- the rear door (hinge frame) ----------
box('door_panel', BODY, (1.72, DL, 0.06), (0, DL / 2, -0.035), bevel=0.012)
for y in (0.55, 1.25): box('door_rib', BODY, (1.56, 0.05, 0.02), (0, y, -0.072), bevel=0.006)
box('door_handle', METAL, (0.3, 0.05, 0.035), (0, 0.92, -0.085), bevel=0.01)
box('door_plate', TREAD, (1.62, DL - 0.1, 0.01), (0, DL / 2, 0.0), bevel=0)
for k in range(10): box('door_groove', GROOVE, (1.5, 0.03, 0.012), (0, 0.12 + k * 0.17, 0.008), bevel=0)
finish(OUT)
