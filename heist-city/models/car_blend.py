# Builds the player's car and exports models/car.glb.
#   blender -b --factory-startup --python models/car_blend.py
# A mid-size sedan at real scale (4.75 m long, 1.86 m wide, 1.46 m tall) for the game's 1.8 m characters.
# Car frame: origin at wheel-mount height (ground is y = -0.563), +z forward, +x the driver's (left) side.
# Object prefixes the game reads: body_* (one static mesh), glass, lid_* (trunk lid, hinged at LID_HINGE),
# steer (steering wheel, keeps its own transform: it spins about its local z), wheel_* (one wheel at the origin).
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blend_lib import reset, obj, box, box_m, bar, cyl_x, loft, cut, finish

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'car.glb')
reset()
PAINT, TRIM, DARK, SEAT, DASH, CARPET = 0x2d3e55, 0x1c1c1e, 0x111113, 0x2b2b2d, 0x1f1f21, 0x19191a

# ---------- body: lofted sections nose to tail, cabin and trunk hollowed out, wheel arches cut ----------
def sect(hw, yb, yt):  # cross-section: tucked-in sill, straight flank, rounded shoulder
    return [(hw * 0.95, yb), (hw, yb + 0.14), (hw, yt - 0.1), (hw - 0.06, yt), (-hw + 0.06, yt), (-hw, yt - 0.1), (-hw, yb + 0.14), (-hw * 0.95, yb)]
SECTIONS = [(-2.36, 0.86, -0.36, 0.20), (-2.28, 0.91, -0.40, 0.27), (-1.5, 0.93, -0.42, 0.28), (1.05, 0.93, -0.42, 0.26),
            (1.9, 0.91, -0.42, 0.18), (2.3, 0.86, -0.38, 0.10), (2.38, 0.80, -0.32, 0.04)]
body = loft('body_shell', PAINT, [[(x, y, z) for x, y in sect(hw, yb, yt)] for z, hw, yb, yt in SECTIONS], 0.02)
cut(body, box('cut_cabin', None, (1.72, 1.2, 2.38), (0, 0.22, -0.19)))     # floor at y -0.38, open above the beltline
cut(body, box('cut_trunk', None, (1.68, 1.1, 0.72), (0, 0.25, -1.88)))     # trunk well, floor at y -0.30
for z in (1.4, -1.4):
    for s in (1, -1): cut(body, cyl_x('cut_arch', None, 0.4, 0.4, (s * 0.82, -0.22, z), seg=32))
# rear wheel tubs: the rear arches break into the trunk well and the back of the cabin, so close them with a block whose
# underside follows the arch (5 mm clear of it) and whose top is the hump you see in the trunk
for s in (1, -1):
    tub = box('body_tub', 0x5a5a5e, (0.26, 0.56, 0.84), (s * 0.73, -0.12, -1.40), bevel=0.0)  # top at 0.16, just over the tyre
    cut(tub, cyl_x('cut_tub', None, 0.405, 0.40, (s * 0.87, -0.22, -1.40), seg=32))  # from x 0.67 out: leaves an inner wall over the tyre (inner face 0.69)

# ---------- greenhouse: roof, pillars, glass ----------
loft('body_roof', PAINT, [[(x, y, z) for x, y in [(0.71, 0.855), (0.70, 0.895), (0.66, 0.91), (-0.66, 0.91), (-0.70, 0.895), (-0.71, 0.855)]]
                          for z in (0.24, -0.78)], 0.012)
for s in (1, -1):
    bar('body_pillarA', PAINT, (s * 0.86, 0.25, 1.03), (s * 0.70, 0.87, 0.24), 0.07, 0.06)
    bar('body_pillarB', PAINT, (s * 0.885, 0.26, -0.28), (s * 0.71, 0.87, -0.28), 0.06, 0.09)
    bar('body_pillarC', PAINT, (s * 0.855, 0.27, -1.41), (s * 0.695, 0.87, -0.755), 0.06, 0.07)
bm = bmesh.new()
P = lambda x, y, z: bm.verts.new((x, y, z))
WB = [P(s * 0.85, 0.25, 1.02) for s in (1, -1)]; WT = [P(s * 0.69, 0.865, 0.24) for s in (1, -1)]
RT = [P(s * 0.69, 0.865, -0.76) for s in (1, -1)]; RB = [P(s * 0.85, 0.27, -1.42) for s in (1, -1)]
bm.faces.new((WB[0], WB[1], WT[1], WT[0])); bm.faces.new((RT[0], RT[1], RB[1], RB[0]))
for i in (0, 1): bm.faces.new((WB[i], WT[i], RT[i], RB[i]))
obj('glass', bm, 0x1d2a33, 0)

# ---------- outside details ----------
box('body_bumperF', TRIM, (1.84, 0.18, 0.14), (0, -0.30, 2.37), bevel=0.05)
box('body_bumperR', TRIM, (1.82, 0.18, 0.12), (0, -0.28, -2.37), bevel=0.05)
box('body_grille', DARK, (0.80, 0.13, 0.03), (0, -0.10, 2.385), bevel=0.01)
for s in (1, -1):
    box('body_headlight', 0xfff3c8, (0.34, 0.08, 0.06), (s * 0.58, 0.02, 2.385), bevel=0.02)
    box('body_taillight', 0xc0262b, (0.36, 0.09, 0.05), (s * 0.60, 0.12, -2.35), bevel=0.015)
    for z in (0.2, -0.75): box('body_handle', TRIM, (0.025, 0.03, 0.14), (s * 0.935, 0.17, z), bevel=0.01)
box('body_plate', 0xe8e8e0, (0.32, 0.10, 0.01), (0, 0.0, -2.365), bevel=0.0)

# ---------- interior ----------
box('body_carpet', CARPET, (1.70, 0.012, 2.34), (0, -0.374, -0.19), bevel=0.0)
for s in (1, -1):  # front seats (driver on +x)
    box('body_seatBase', DARK, (0.40, 0.12, 0.40), (s * 0.40, -0.32, -0.12), bevel=0.02)
    box('body_seatCushion', SEAT, (0.48, 0.12, 0.52), (s * 0.40, -0.21, -0.12), rx=-0.08, bevel=0.04)
    box('body_seatBack', SEAT, (0.48, 0.66, 0.12), (s * 0.40, 0.14, -0.45), rx=-0.22, bevel=0.04)
    box('body_headrest', SEAT, (0.26, 0.16, 0.09), (s * 0.40, 0.57, -0.55), rx=-0.22, bevel=0.03)
    box('body_doorTrim', 0x262628, (0.03, 0.30, 2.2), (s * 0.845, 0.02, -0.2), bevel=0.01)
    box('body_armrest', SEAT, (0.07, 0.05, 0.42), (s * 0.82, 0.04, -0.1), bevel=0.015)
box('body_rearCushion', SEAT, (1.50, 0.14, 0.50), (0, -0.25, -1.02), bevel=0.04)
box('body_rearBack', SEAT, (1.50, 0.54, 0.12), (0, 0.02, -1.27), rx=-0.25, bevel=0.04)   # top stays under the rear glass
box('body_parcelShelf', DASH, (1.62, 0.02, 0.18), (0, 0.275, -1.36), bevel=0.0)
box('body_dash', DASH, (1.70, 0.30, 0.36), (0, 0.06, 0.84), bevel=0.04)
box('body_dashTop', DASH, (1.70, 0.07, 0.30), (0, 0.22, 0.93), rx=0.12, bevel=0.03)
box('body_cluster', 0x3a3f46, (0.34, 0.12, 0.02), (0.40, 0.14, 0.655), bevel=0.005)
box('body_clusterHood', DASH, (0.42, 0.05, 0.14), (0.40, 0.225, 0.69), bevel=0.02)
box('body_console', DASH, (0.24, 0.30, 1.0), (0, -0.23, 0.10), bevel=0.03)
box('body_stack', DASH, (0.30, 0.32, 0.18), (0, -0.06, 0.62), bevel=0.03)
box('body_screen', 0x2f4a5c, (0.20, 0.10, 0.01), (0, 0.06, 0.712), rx=0.15, bevel=0.0)
bar('body_column', DARK, (0.40, 0.16, 0.70), (0.40, 0.27, 0.36), 0.06, 0.06, bevel=0.02)

# steering wheel: ring, three spokes, hub; local z points down the column so it spins about z
bm = bmesh.new(); R, r, U, V = 0.18, 0.017, 32, 8
ring = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
         for b in (2 * math.pi * j / V for j in range(V))] for a in (2 * math.pi * i / U for i in range(U))]
for i in range(U):
    for j in range(V): bm.faces.new((ring[i][j], ring[(i + 1) % U][j], ring[(i + 1) % U][(j + 1) % V], ring[i][(j + 1) % V]))
for a in (0, math.pi, -math.pi / 2): box_m(bm, (0.16, 0.035, 0.018), Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0.09, 0, 0.01)))
bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.05, radius2=0.045, depth=0.05, matrix=Matrix.Translation((0, 0, 0.015)))
steer = obj('steer', bm, DARK, 0.004, 2)
steer.location = (0.40, 0.30, 0.30); steer.rotation_euler = (0.37, 0, 0)

TRUNK_C = 0x5a5a5e  # mid-grey trunk carpet, so the black duffel reads against it
# ---------- trunk lining: carpet floor (top at y -0.288, the duffel sits on it), side and back panels ----------
box('body_trunkFloor', TRUNK_C, (1.66, 0.012, 0.70), (0, -0.294, -1.88), bevel=0.0)
for s in (1, -1): box('body_trunkSide', TRUNK_C, (0.012, 0.50, 0.70), (s * 0.832, -0.05, -1.88), bevel=0.0)
box('body_trunkBack', TRUNK_C, (1.66, 0.50, 0.012), (0, -0.05, -2.232), bevel=0.0)

# ---------- trunk lid (hinged at its front edge, LID_HINGE = (0, 0.28, -1.51)) ----------
box('lid_panel', PAINT, (1.70, 0.032, 0.74), (0, 0.266, -1.88), bevel=0.01)  # sits flush on the deck, just over the opening

# ---------- one wheel at the origin, axle along x ----------
def tube_x(name, h, ro, ri, w, seg=28, bevel=0.0):  # a ring along x: outer radius ro, inner ri (open in the middle)
    bm = bmesh.new(); n = seg
    ring = lambda r, x: [bm.verts.new((x, r * math.cos(math.tau * i / n), r * math.sin(math.tau * i / n))) for i in range(n)]
    oA, oB, iA, iB = ring(ro, w / 2), ring(ro, -w / 2), ring(ri, w / 2), ring(ri, -w / 2)
    for i in range(n):
        j = (i + 1) % n
        for a, b in ((oA, oB), (oB, iB), (iB, iA), (iA, oA)): bm.faces.new((a[i], a[j], b[j], b[i]))
    return obj(name, bm, h, bevel, 2)
tube_x('wheel_tyre', 0x161616, 0.34, 0.215, 0.22, seg=28, bevel=0.035)     # sidewalls at x +-0.11
tube_x('wheel_lip', 0x9a9a9a, 0.225, 0.20, 0.19, seg=28, bevel=0.006)       # the rim's outer edge, just inside the tyre
cyl_x('wheel_rim', 0x2a2a2c, 0.205, 0.10, seg=28, bevel=0.0)                # dark barrel face deep inside (x +-0.05)
cyl_x('wheel_hub', 0x6a6a6a, 0.065, 0.17, seg=12, bevel=0.01)               # hub face at x +-0.085
bm = bmesh.new()
for i in range(5): box_m(bm, (0.15, 0.04, 0.15), Matrix.Rotation(i * 2 * math.pi / 5, 4, 'X') @ Matrix.Translation((0, 0, 0.125)))
obj('wheel_spokes', bm, 0x9a9a9a, 0.006)                                     # spoke faces at x +-0.075, 0.035 behind the tyre

# ---------- detail pass: panel seams, trim, lamps, plates, wipers, exhaust, arch trim; brakes and tread on the wheel ----------
SEAM, CHROME, AMBER, BLACK = 0x0d0f12, 0xb8bcc2, 0xe08a1e, 0x0b0b0c
def cyl_z(name, h, r, length, center, seg=12, bevel=0.0):  # cylinder along z
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=length,
                          matrix=Matrix.Translation(center))
    return obj(name, bm, h, bevel, 2)
FL = 0.932  # the flank's half width between the arches (sections: hw 0.93)
for s in (1, -1):
    x = s * (FL + 0.002)
    # door seams: front door's leading edge, the B-pillar line, the rear door's trailing edge, and along the sills
    for z0, y0, y1 in ((1.0, -0.30, 0.24), (-0.28, -0.34, 0.25), (-1.0, -0.02, 0.26)):
        box('body_seam', SEAM, (0.006, y1 - y0, 0.007), (x, (y0 + y1) / 2, z0), bevel=0.0)
    box('body_seam', SEAM, (0.006, 0.007, 2.0), (x, -0.31, 0.0), bevel=0.0)
    # belt-line trim under the side windows, rocker panel along the bottom
    box('body_rocker', BLACK, (0.03, 0.07, 1.96), (s * (FL - 0.02), -0.39, 0.0), bevel=0.01)
    # hood edges: a seam each side from the windscreen down to the nose
    bar('body_seam', SEAM, (s * 0.80, 0.262, 1.06), (s * 0.80, 0.183, 1.9), 0.006, 0.006, bevel=0.0)
    bar('body_seam', SEAM, (s * 0.80, 0.183, 1.9), (s * 0.74, 0.105, 2.3), 0.006, 0.006, bevel=0.0)
    # headlamp: dark housing round the lens; fog lamp in the bumper
    box('body_lampHousing', 0x23262b, (0.37, 0.10, 0.05), (s * 0.58, 0.02, 2.37), bevel=0.012)
    # windscreen wipers resting along the bottom of the glass
    bar('body_wiper', BLACK, (s * 0.06 - 0.12, 0.27, 1.0), (s * 0.06 + 0.42, 0.30, 0.94), 0.025, 0.012, bevel=0.0)
    # sun visors
    box('body_visor', 0x3a3a3c, (0.5, 0.02, 0.2), (s * 0.36, 0.84, 0.16), rx=0.25, bevel=0.01)
# grille: chrome surround, horizontal slats, a badge
box('body_grilleFrame', CHROME, (0.84, 0.16, 0.02), (0, -0.10, 2.378), bevel=0.01)
# bumpers: lower intake, front plate, rear plate frame with characters
box('body_plateFrame', BLACK, (0.35, 0.125, 0.008), (0, 0.0, -2.361), bevel=0.0)
# roof antenna, fuel door on the right rear quarter
box('body_fuelDoor', PAINT, (0.006, 0.14, 0.14), (-(FL + 0.003), 0.10, -1.95), bevel=0.0)
box('body_fuelSeam', SEAM, (0.004, 0.155, 0.155), (-(FL + 0.001), 0.10, -1.95), bevel=0.0)
# interior: gear lever (no rear-view mirror: it blocked the view from inside)
bar('body_shifter', DARK, (0, -0.08, 0.28), (0, 0.06, 0.24), 0.02, 0.02, bevel=0.0)
box('body_shiftKnob', 0x2c2c2e, (0.045, 0.05, 0.05), (0, 0.08, 0.235), bevel=0.015)
# wheel: tread blocks round the tyre, lug nuts, a brake disc and a red caliper behind the spokes
bm = bmesh.new()
for i in range(5):
    m = Matrix.Rotation(i * math.tau / 5 + 0.3, 4, 'X') @ Matrix.Translation((0.086, 0.0, 0.045))
    box_m(bm, (0.014, 0.018, 0.018), m)
obj('wheel_lugs', bm, 0xc8c8c8, 0.0)
cyl_x('wheel_disc', 0x8d8f92, 0.16, 0.024, center=(0.02, 0, 0), seg=20, bevel=0.0)
bm = bmesh.new(); box_m(bm, (0.06, 0.13, 0.07), Matrix.Rotation(-0.6, 4, 'X') @ Matrix.Translation((0.035, 0.0, 0.15)))
obj('wheel_caliper', bm, 0xa3231f, 0.008)

# trunk details: two tie-down loops on the back panel, a lamp under the rear lip of the opening
for s in (1, -1): box('body_tieDown', CHROME, (0.05, 0.035, 0.012), (s * 0.5, -0.25, -2.224), bevel=0.0)
box('body_trunkLamp', 0xfff3d0, (0.12, 0.015, 0.03), (0, 0.205, -2.215), bevel=0.0)

finish(OUT, crisp=(0.05, 0.05))  # one bevel segment: soft edges at a quarter of the triangles
