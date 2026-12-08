# Builds the gas station's detail and exports models/store.glb.
#   blender -b --factory-startup --python models/store_blend.py [-- render <view> <out.png>]
# Everything is placed in WORLD coordinates (x, y up, z: the game's own frame, exported without the Y-up conversion), on
# top of the game's simple store shell (walls, roof, windows) and its colliders, which stay in index.html: same layout,
# same footprints, so the clerk's and shoppers' walking routes still fit. One object per colour; boxes flat-shaded,
# round things smooth. Products are mostly front faces on a backing, to keep the triangle count down.
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from blend_lib import reset, mat

reset(); R = random.Random(7)
BK = {}  # colour -> bmesh
def bmh(h): return BK.setdefault(h, bmesh.new())

def box(h, x0, y0, z0, x1, y1, z1):  # axis-aligned box between two corners
    bm = bmh(h); r = bmesh.ops.create_cube(bm, size=1.0)
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); s = Vector((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)))
    for v in r['verts']: v.co = c + Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z))
    for f in {f for v in r['verts'] for f in v.link_faces}: f.smooth = False

def cyl(h, x, y0, z, r, y1, seg=8, r1=None, axis='y'):  # cylinder (or cone) along y (or x / z), centred on (x, z)
    bm = bmh(h); res = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r1 is None else r1, depth=abs(y1 - y0))
    rot = {'y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'z': Matrix.Identity(4)}[axis]
    mid = {'y': (x, (y0 + y1) / 2, z), 'x': ((y0 + y1) / 2, x, z), 'z': (x, z, (y0 + y1) / 2)}[axis]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(mid) @ rot, verts=res['verts'])
    for f in {f for v in res['verts'] for f in v.link_faces}: f.smooth = len(f.verts) == 4

def quad(h, p0, p1, p2, p3, n):  # one face, wound to face direction n
    bm = bmh(h); ps = [Vector(p) for p in (p0, p1, p2, p3)]
    if (ps[1] - ps[0]).cross(ps[2] - ps[0]).dot(Vector(n)) < 0: ps.reverse()
    f = bm.faces.new([bm.verts.new(p) for p in ps]); f.smooth = False

def qx(h, x, y0, z0, y1, z1, s):  # face on a plane of constant x, facing +x (s=1) or -x
    quad(h, (x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0), (s, 0, 0))
def qz(h, z, x0, y0, x1, y1, s):
    quad(h, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), (0, 0, s))
def qy(h, y, x0, z0, x1, z1, s):
    quad(h, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), (0, s, 0))

def tube(h, pts, r, seg=6):  # a hose: rings along a polyline
    bm = bmh(h); pts = [Vector(p) for p in pts]; rings = []
    ref = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = d.cross(ref if abs(d.dot(ref)) < 0.9 else Vector((1, 0, 0))).normalized(); v = d.cross(u)
        rings.append([bm.verts.new(p + (u * math.cos(math.tau * k / seg) + v * math.sin(math.tau * k / seg)) * r) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg): f = bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k])); f.smooth = True

# ---------------- palette ----------------
CREAM, RED, WHITE, DARK, STEEL, CHROME = 0xe9e1cf, 0xb8352f, 0xf2f1ec, 0x2b2d31, 0x8b9096, 0xc4c8cc
TILE_A, TILE_B, TILE_C, GROUT = 0xdcd6c6, 0xcfc8b6, 0xd6cfbe, 0x9d968a
LAMINATE, WOOD, WOOD_D, BRICK, MORTAR = 0x3b3e42, 0x7a5236, 0x4e3524, 0x7f4e3c, 0xbdb5a5
GLOW, GLOW_B = 0xfffbf0, 0xeaf6fb

SX0, SX1, SZ0, SZ1, SH = -40.0, -28.0, 104.0, 126.0, 4.0
IX0, IX1, IZ0, IZ1 = SX0 + 0.3, SX1 - 0.3, SZ0 + 0.3, SZ1 - 0.3  # inside faces of the walls

# ================= the store, inside =================
# floor: 60 cm tiles in two tones (a few odd ones), on grout
qy(GROUT, 0.01, IX0, IZ0, IX1, IZ1, 1)
box(0x8d9196, SX1 - 0.3, 0.0, 113.8, SX1, 0.036, 116.2)  # door sill
nx, nz = round((IX1 - IX0) / 0.6), round((IZ1 - IZ0) / 0.6)
for i in range(nx):
    for k in range(nz):
        x0 = IX0 + (IX1 - IX0) * i / nx; x1 = IX0 + (IX1 - IX0) * (i + 1) / nx
        z0 = IZ0 + (IZ1 - IZ0) * k / nz; z1 = IZ0 + (IZ1 - IZ0) * (k + 1) / nz
        h = TILE_C if R.random() < 0.08 else (TILE_A if (i + k) % 2 else TILE_B)
        qy(h, 0.033, x0 + 0.006, z0 + 0.006, x1 - 0.006, z1 - 0.006, 1)
# entrance mat inside the door
qy(0x2f3236, 0.036, IX1 - 1.6, 113.9, IX1 - 0.05, 116.1, 1)
# baseboard and a red band round the walls; a door to the back room in the back wall
BD0, BD1 = 119.6, 120.6  # the back door (the door itself is in index.html: it opens)
for x0, z0, x1, z1 in ((IX0, IZ0, IX0 + 0.012, IZ1), (IX0, IZ0, IX1, IZ0 + 0.012), (IX0, IZ1 - 0.012, IX1, IZ1)):
    for a, b in (((z0, BD0), (BD1, z1)) if x1 - x0 < 0.1 else ((z0, z1),)):
        box(0x55575b, x0, 0.03, a, x1, 0.13, b)
    box(RED, x0, 2.5, z0, x1, 2.66, z1)
box(0x55575b, IX0, 2.15, 119.5, IX0 + 0.05, 2.22, 120.7)  # back door frame (the door: index.html)
for z in (119.5, 120.6): box(0x55575b, IX0, 0.03, z, IX0 + 0.05, 2.15, z + 0.1)
box(0x2d6a3f, IX0, 2.3, 120.0, IX0 + 0.03, 2.45, 120.3); box(WHITE, IX0 + 0.031, 2.33, 120.04, IX0 + 0.032, 2.42, 120.26)  # EXIT sign

# drop ceiling: panels on a T-bar grid, light panels where the lights are
qy(0xc4c2bb, 3.94, IX0, IZ0, IX1, IZ1, -1)
x = IX0
while x < IX1 - 0.01:
    box(0x8e8d87, x - 0.012, 3.925, IZ0, x + 0.012, 3.94, IZ1); x += 1.2
z = IZ0
while z < IZ1 - 0.01:
    box(0x8e8d87, IX0, 3.925, z - 0.012, IX1, 3.94, z + 0.012); z += 0.6
for z in (107, 112, 118, 123):
    for x in (-37, -32.5):
        box(0xb9b9b4, x - 0.62, 3.9, z - 0.32, x + 0.62, 3.925, z + 0.32); qy(GLOW, 3.899, x - 0.58, z - 0.28, x + 0.58, z + 0.28, -1)

# ---------- products ----------
PACK = [(0xb8473a, 0xf0e6d2), (0x2f5d8c, 0xf2f2f2), (0xd9a441, 0x6b3a1e), (0x3f7a4a, 0xf2efe6), (0x7b4b8a, 0xf1d36b), (0xe8e4da, 0xc0392b),
        (0x2c2c2c, 0xd9a441), (0xc96b2c, 0xf5ecd8), (0x8a9a5b, 0x3b2f2a), (0x4a6fa5, 0xf3c623), (0xa32f4a, 0xf6e7c8), (0x1f6f78, 0xe9f1f2)]
def product(x0, x1, y0, zf, s, kind, col):  # one facing on a shelf: x0..x1 wide, standing on y0, its front face at z = zf facing s
    main, acc = col; zb = zf - s * 0.3  # runs back toward the middle of the gondola
    if kind == 'box':      # cereal / crackers: tall box, a band and a logo patch on the front
        h = R.uniform(0.2, 0.3); box(main, x0, y0, min(zf, zb), x1, y0 + h, max(zf, zb))
        qz(acc, zf + s * 0.001, x0 + 0.01, y0 + h * 0.55, x1 - 0.01, y0 + h * 0.8, s); qz(WHITE, zf + s * 0.001, x0 + 0.015, y0 + h * 0.15, x0 + (x1 - x0) * 0.6, y0 + h * 0.35, s)
    elif kind == 'bag':    # chips: a pillow, wider at the bottom
        h = R.uniform(0.2, 0.27); box(main, x0, y0, min(zf, zf - s * 0.1), x1, y0 + h, max(zf, zf - s * 0.1))
        qz(acc, zf + s * 0.001, x0 + 0.02, y0 + h * 0.35, x1 - 0.02, y0 + h * 0.7, s); box(main, x0 + 0.01, y0 + h, min(zf, zf - s * 0.06), x1 - 0.01, y0 + h + 0.02, max(zf, zf - s * 0.06))
    elif kind == 'can':    # soup / beans: two cans across, stacked two high
        n = max(1, round((x1 - x0) / 0.075)); w = (x1 - x0) / n
        for i in range(n):
            for j in range(2):
                cx = x0 + w * (i + 0.5); cz = zf - s * 0.04; yb = y0 + j * 0.115
                cyl(main, cx, yb, cz, 0.034, yb + 0.11, 6); qz(acc, cz + s * 0.0345, cx - 0.022, yb + 0.03, cx + 0.022, yb + 0.08, s)
    elif kind == 'bottle': # sauces / drinks: bottles in a row, a cap each
        n = max(1, round((x1 - x0) / 0.07)); w = (x1 - x0) / n
        for i in range(n):
            cx = x0 + w * (i + 0.5); cz = zf - s * 0.04; hb = R.uniform(0.15, 0.2)
            cyl(main, cx, y0, cz, 0.03, y0 + hb, 6); cyl(main, cx, y0 + hb, cz, 0.03, y0 + hb + 0.05, 6, r1=0.012); cyl(acc, cx, y0 + hb + 0.05, cz, 0.013, y0 + hb + 0.07, 6)
            qz(WHITE, cz + s * 0.031, cx - 0.02, y0 + hb * 0.3, cx + 0.02, y0 + hb * 0.7, s)
    elif kind == 'case':   # bottom shelf: big cases (water, pet food)
        h = R.uniform(0.25, 0.36); box(main, x0, y0, min(zf, zb), x1, y0 + h, max(zf, zb))
        qz(acc, zf + s * 0.001, x0 + 0.02, y0 + 0.04, x1 - 0.02, y0 + h * 0.45, s)

def shelf_run(xa, xb, y0, zf, s, kinds):
    x = xa
    while x < xb - 0.12:
        kind = R.choice(kinds); w = {'box': R.uniform(0.17, 0.24), 'bag': R.uniform(0.2, 0.26), 'can': 0.15, 'bottle': 0.21, 'case': R.uniform(0.3, 0.42)}[kind]
        w = min(w, xb - x)
        col = R.choice(PACK); reps = R.randint(1, 3)  # the same product faced up two or three times, like a real shelf
        for _ in range(reps):
            if x + w > xb + 0.001: break
            product(x, x + w - 0.012, y0, zf, s, kind, col); x += w

# ---------- gondolas: two runs of shelving, same footprint as before (x -37.5..-32, z centre +-0.4) ----------
SHELVES = (0.12, 0.55, 0.98, 1.41)
for zc in (106.5, 109.5):
    box(0x45494f, -37.5, 0.03, zc - 0.4, -32.0, 0.12, zc + 0.4)                       # kick plinth
    box(0x8d9298, -37.5, 0.12, zc - 0.035, -32.0, 1.62, zc + 0.035)                    # back panel
    for x in (-37.5, -36.125, -34.75, -33.375, -32.0):
        box(0x6a6f75, x - 0.02, 0.03, zc - 0.05, x + 0.02, 1.66, zc + 0.05)              # uprights
    box(0x6a6f75, -37.5, 1.62, zc - 0.06, -32.0, 1.66, zc + 0.06)
    for s in (1, -1):
        zf = zc + s * 0.4
        for i, y in enumerate(SHELVES):
            if i: box(0xa4a9af, -37.5, y - 0.025, min(zc + s * 0.035, zf), -32.0, y, max(zc + s * 0.035, zf))
            box(0xf1e8a8, -37.5, y - 0.04, min(zf, zf + s * 0.008), -32.0, y + 0.005, max(zf, zf + s * 0.008))   # price strip
            for x in (-37.2, -36.6, -35.8, -35.1, -34.3, -33.6, -32.8):
                qz(WHITE, zf + s * 0.0085, x, y - 0.035, x + 0.07, y - 0.002, s)                                  # tags
            kinds = [['case'], ['can', 'bottle', 'box'], ['box', 'bag', 'box'], ['bag', 'can', 'bottle']][i]
            shelf_run(-37.45, -32.05, y, zf - s * 0.01, s, kinds)
    # end cap facing the door: a promo stack of one product under a sign
    box(0x6a6f75, -32.0, 0.03, zc - 0.4, -31.78, 0.12, zc + 0.4)
    col = PACK[int(zc) % len(PACK)]
    for j in range(4):
        for k in range(4):
            y0 = 0.12 + j * 0.25; z0 = zc - 0.38 + k * 0.19
            box(col[0], -31.98, y0, z0, -31.8, y0 + 0.24, z0 + 0.18); qx(col[1], -31.799, y0 + 0.08, z0 + 0.02, y0 + 0.17, z0 + 0.16, 1)
    box(RED, -31.92, 1.15, zc - 0.36, -31.88, 1.45, zc + 0.36); qx(WHITE, -31.879, 1.22, zc - 0.3, 1.38, zc + 0.3, 1)

# ---------- fridges along the back wall (x -39.7..-39.0, z 104.6..112.6): lit inside, drinks on wire shelves ----------
FX0, FX1, FZ0, FZ1 = -39.7, -39.0, 104.6, 112.6
box(GLOW_B, FX0, 0.25, FZ0, FX0 + 0.06, 2.1, FZ1)                                         # bright back panel
box(0x2a3038, FX0, 0.03, FZ0, FX1, 0.25, FZ1); box(0x2a3038, FX0, 2.1, FZ0, FX1, 2.32, FZ1)   # base, header
qx(RED, FX1 + 0.001, 2.14, FZ0 + 0.05, 2.28, FZ1 - 0.05, 1); qx(WHITE, FX1 + 0.002, 2.18, FZ0 + 0.6, 2.24, FZ1 - 0.6, 1)
box(GLOW, FX0 + 0.06, 2.05, FZ0, FX1 - 0.05, 2.1, FZ1)                                    # light strip under the header
for z in (FZ0, FZ1): box(0x2a3038, FX0, 0.03, z - 0.04, FX1 + 0.02, 2.32, z + 0.04)          # ends
for i in range(1, 5):
    z = FZ0 + i * 1.6; box(0x2a3038, FX1 - 0.04, 0.25, z - 0.03, FX1 + 0.01, 2.1, z + 0.03)   # door mullions
for i in range(5):
    z = FZ0 + i * 1.6; box(CHROME, FX1 + 0.012, 0.9, z + 1.45, FX1 + 0.035, 1.6, z + 1.5)     # handles
DRINK = [(0xc0392b, 0xf2f2f2), (0x2c7fb8, 0xffffff), (0x3a9d4a, 0xf1f1f1), (0xf39c12, 0x222222), (0x8e44ad, 0xf1f1f1), (0xe8e8e8, 0x2c7fb8), (0x111111, 0xd9a441)]
for li, y in enumerate((0.25, 0.75, 1.25, 1.7)):
    if li: box(0xa7adb3, FX0 + 0.06, y - 0.015, FZ0 + 0.04, FX1 - 0.06, y, FZ1 - 0.04)
    for d in range(5):
        za = FZ0 + d * 1.6 + 0.08; zb = za + 1.44; col = DRINK[(d * 3 + li) % len(DRINK)]
        if li == 0:   # 2-litre bottles on the bottom
            n = 10
            for k in range(n):
                cz = za + (zb - za) * (k + 0.5) / n; cyl(col[0], -39.42, y, cz, 0.05, y + 0.3, 6); cyl(col[0], -39.42, y + 0.3, cz, 0.05, y + 0.37, 6, r1=0.016)
                cyl(col[1], -39.42, y + 0.37, cz, 0.017, y + 0.39, 6); qx(col[1], -39.369, y + 0.08, cz - 0.03, y + 0.2, cz + 0.03, 1)
        elif li == 3:  # cans on top, stacked two high
            n = 18
            for k in range(n):
                cz = za + (zb - za) * (k + 0.5) / n
                for j in range(2): cyl(col[0], -39.42, y + j * 0.125, cz, 0.033, y + j * 0.125 + 0.12, 6); qx(col[1], -39.386, y + j * 0.125 + 0.035, cz - 0.02, y + j * 0.125 + 0.085, cz + 0.02, 1)
        else:          # bottles
            n = 16
            for k in range(n):
                cz = za + (zb - za) * (k + 0.5) / n; cyl(col[0], -39.42, y, cz, 0.033, y + 0.2, 6); cyl(col[0], -39.42, y + 0.2, cz, 0.033, y + 0.26, 6, r1=0.013)
                cyl(col[1], -39.42, y + 0.26, cz, 0.014, y + 0.28, 6); qx(col[1], -39.386, y + 0.06, cz - 0.022, y + 0.14, cz + 0.022, 1)

# ---------- the counter (x -33..-32.2, z 117..124) ----------
box(WOOD, -32.24, 0.1, 117.0, -32.2, 1.0, 124.0)                     # customer-side panel
box(WOOD_D, -32.24, 0.03, 117.0, -32.18, 0.1, 124.0)                  # kick
for z in (118.75, 120.5, 122.25): box(WOOD_D, -32.19, 0.12, z - 0.015, -32.18, 0.96, z + 0.015)  # panel grooves
box(0x5a3d29, -33.0, 0.1, 117.0, -32.24, 1.0, 117.04); box(0x5a3d29, -33.0, 0.1, 123.96, -32.24, 1.0, 124.0)  # ends
box(LAMINATE, -33.06, 1.0, 116.94, -32.1, 1.05, 124.06)              # top
box(0x8d9196, -32.1, 1.0, 116.94, -32.08, 1.05, 124.06)              # edge
box(0x55585c, -32.95, 0.6, 117.1, -32.3, 0.62, 123.9)                 # under-counter shelf (clerk side)
for z in (117.8, 118.4, 122.6, 123.1):                                 # bags and boxes under it
    box(R.choice((0xe9e4d8, 0xb08a5a, 0x2b2d31)), -32.9, 0.62, z, -32.6, 0.62 + R.uniform(0.12, 0.25), z + 0.4)
# lottery case on the counter, a card reader by the register, a gum stand, a donation jar
box(0x2b2d31, -32.75, 1.05, 122.9, -32.25, 1.15, 123.85); box(0xb7d3df, -32.7, 1.15, 122.95, -32.3, 1.155, 123.8)
for k in range(8):
    box(PACK[k % len(PACK)][0], -32.68 + (k % 4) * 0.095, 1.125, 122.97 + (k // 4) * 0.42, -32.6 + (k % 4) * 0.095, 1.151, 123.37 + (k // 4) * 0.42)
box(0x1d1f22, -32.32, 1.05, 119.35, -32.2, 1.07, 119.55); box(0x1d1f22, -32.3, 1.07, 119.4, -32.22, 1.17, 119.5); qx(0x5fc2e8, -32.219, 1.1, 119.41, 1.15, 119.49, 1)
box(0x8a8f95, -32.6, 1.05, 121.1, -32.22, 1.08, 121.9)
for k in range(10): box(PACK[(k + 3) % len(PACK)][0], -32.58 + (k % 5) * 0.07, 1.08, 121.12 + (k // 5) * 0.38, -32.52 + (k % 5) * 0.07, 1.12, 121.48 + (k // 5) * 0.38)
cyl(0xcfe3ea, -32.35, 1.05, 118.0, 0.06, 1.22, 8)
# candy rack hung off the customer side
box(STEEL, -32.17, 0.35, 117.6, -32.15, 0.95, 119.3)
for j in range(4):
    for k in range(8):
        col = PACK[(j * 8 + k) % len(PACK)]; y0 = 0.38 + j * 0.14; z0 = 117.65 + k * 0.205
        box(col[0], -32.15, y0, z0, -32.1, y0 + 0.11, z0 + 0.18); qx(col[1], -32.099, y0 + 0.03, z0 + 0.02, y0 + 0.07, z0 + 0.16, 1)

# ---------- cigarette wall behind the counter (x -36.6..-35.9, z 117.5..124), facing the counter ----------
CX = -35.9
box(0x26272b, -36.6, 0.03, 117.5, CX, 2.2, 124.0)
box(0x3a3b40, CX, 0.05, 117.55, CX + 0.01, 0.85, 123.95)                                # cabinet doors
for z in (119.1, 120.75, 122.4): box(0x1b1c1f, CX + 0.01, 0.07, z - 0.01, CX + 0.015, 0.83, z + 0.01)
for z in (118.3, 119.95, 121.6, 123.2): box(CHROME, CX + 0.012, 0.6, z, CX + 0.03, 0.75, z + 0.03)
box(RED, CX, 2.0, 117.5, CX + 0.04, 2.2, 124.0); qx(WHITE, CX + 0.041, 2.06, 118.0, 2.14, 123.5, 1)
BRAND = [(0xc0392b, WHITE), (0x2a5ea8, WHITE), (0xd4a017, WHITE), (0x2e7d4f, WHITE), (0x1a1a1a, 0xc9ccd0), (0xe9e5dc, 0xc0392b)]
y = 0.92
while y < 1.95:
    box(0x9da2a8, CX, y - 0.012, 117.55, CX + 0.06, y - 0.004, 123.95)                      # shelf lip
    z = 117.6
    while z < 123.88:
        b = BRAND[int((z - 117.6) / 0.52 + y * 7) % len(BRAND)]
        qx(b[1], CX + 0.012, y, z, y + 0.05, z + 0.058, 1); qx(b[0], CX + 0.012, y + 0.05, z, y + 0.09, z + 0.058, 1)
        z += 0.066
    y += 0.15

# ---------- coffee counter by the front windows (x -29.2..-28.3, z 104.4..107) ----------
box(WOOD, -29.2, 0.1, 104.4, -29.17, 0.92, 107.0); box(WOOD_D, -29.22, 0.03, 104.4, -29.15, 0.1, 107.0)
box(LAMINATE, -29.25, 0.92, 104.35, -28.3, 0.96, 107.05)
# brewer: body, the spout bay, a warmer plate with a carafe, the top display
box(0x232427, -29.05, 0.96, 104.75, -28.45, 1.5, 105.35); box(0x55595e, -29.06, 1.05, 104.85, -29.0, 1.35, 105.25)
cyl(0x1b1310, -29.0, 0.97, 105.05, 0.06, 1.12, 8); box(0x111111, -29.06, 1.12, 104.99, -28.94, 1.15, 105.11)
qx(0x7fe08a, -29.051, 1.4, 104.95, 1.46, 105.15, -1)
# cups and lids
for k, z in enumerate((105.62, 105.82)):
    cyl(WHITE, -28.75, 0.96, z, 0.045, 1.3 - k * 0.06, 8, r1=0.05); cyl(0x6b4a2b, -28.75, 1.3 - k * 0.06, z, 0.05, 1.31 - k * 0.06, 8)
box(0x6d7177, -29.0, 0.96, 106.02, -28.6, 1.02, 106.22)                                # stir sticks / sugar caddy
# slushie machine: base, two bowls of slush (cherry, blue raspberry), lit top
box(WHITE, -29.05, 0.96, 106.25, -28.45, 1.15, 106.95); box(RED, -29.06, 1.0, 106.27, -29.04, 1.12, 106.93)
for z, c in ((106.42, 0xd12b3a), (106.78, 0x2f7fd6)):
    cyl(c, -28.75, 1.15, z, 0.14, 1.45, 10, r1=0.12); cyl(0xd9eef5, -28.75, 1.45, z, 0.12, 1.55, 10, r1=0.11)
box(WHITE, -29.05, 1.55, 106.25, -28.45, 1.68, 106.95); qx(0x6fd0ff, -29.051, 1.58, 106.3, 1.65, 106.9, -1)

# ---------- ATM inside, by the door (new: collider in index.html) ----------
box(0x3d4f63, -28.95, 0.03, 111.6, -28.3, 1.55, 112.4); box(0x2b3a4a, -28.97, 0.03, 111.58, -28.9, 0.15, 112.42)
box(0x27323d, -29.0, 0.95, 111.68, -28.95, 1.4, 112.32); qx(0x3d8fd0, -29.001, 1.05, 111.78, 1.32, 112.22, -1)     # screen
box(0xa9b0b6, -29.08, 0.82, 111.75, -28.95, 0.9, 112.25)                                                   # keypad shelf
for i in range(3):
    for k in range(4): qy(0x4a4f55, 0.901, -29.06 + i * 0.035, 111.82 + k * 0.1, -29.035 + i * 0.035, 111.9 + k * 0.1, 1)
qx(0x111111, -28.951, 0.93, 112.05, 0.95, 112.2, -1)                                                       # card slot
box(0x1f6fb5, -28.95, 1.55, 111.6, -28.3, 1.75, 112.4); qx(WHITE, -28.951, 1.6, 111.75, 1.7, 112.25, -1)   # lit header

# ================= the store, outside =================
# brick wainscot with a cap, all round; pilasters at the corners; downspouts; a back door; a rooftop AC unit
def band(face, a0, a1, y0, y1, h, out):  # a thin slab on an outside face
    if face == 'x': box(h, out, y0, a0, out + (0.03 if out > SX1 - 1 else -0.03), y1, a1)
    else: box(h, a0, y0, out, a1, y1, out + (0.03 if out > SZ1 - 1 else -0.03))
for a, b in ((SZ0, BD0), (BD1, SZ1)): band('x', a, b, 0.0, 0.9, BRICK, SX0); band('x', a, b, 0.9, 0.96, MORTAR, SX0 - 0.01)
band('z', SX0, SX1, 0.0, 0.9, BRICK, SZ0); band('z', SX0, SX1, 0.9, 0.96, MORTAR, SZ0 - 0.01)
band('z', SX0, SX1, 0.0, 0.9, BRICK, SZ1); band('z', SX0, SX1, 0.9, 0.96, MORTAR, SZ1 + 0.01)
for z0, z1 in ((SZ0, 113.8), (116.2, SZ1)): band('x', z0, z1, 0.0, 0.9, BRICK, SX1); band('x', z0, z1, 0.9, 0.96, MORTAR, SX1 + 0.01)
for y in (0.2, 0.4, 0.6):                                                              # mortar courses
    for a, b in ((SZ0, BD0), (BD1, SZ1)): band('x', a, b, y, y + 0.012, MORTAR, SX0 - 0.005)
    band('z', SX0, SX1, y, y + 0.012, MORTAR, SZ0 - 0.005); band('z', SX0, SX1, y, y + 0.012, MORTAR, SZ1 + 0.005)
    for z0, z1 in ((SZ0, 113.8), (116.2, SZ1)): band('x', z0, z1, y, y + 0.012, MORTAR, SX1 + 0.005)
for x, z in ((SX0, SZ0), (SX0, SZ1), (SX1, SZ0), (SX1, SZ1)):
    box(0xcfc6b3, x - 0.08, 0.0, z - 0.08, x + 0.08, SH + 0.3, z + 0.08)
    box(0x8d8f91, x - (0.12 if x < -34 else -0.1) - 0.04, 0.0, z + (0.12 if z > 115 else -0.16), x - (0.12 if x < -34 else -0.1) + 0.04, SH + 0.25, z + (0.16 if z > 115 else -0.12))
box(0x4f5257, SX0 - 0.06, 2.15, 119.5, SX0, 2.25, 120.7)  # back door header (the door: index.html)
box(0x9a9ea3, -37.0, SH + 0.3, 108.0, -35.6, SH + 0.95, 109.6); cyl(0x55595e, -36.3, SH + 0.95, 108.8, 0.5, SH + 0.97, 12)
box(0x4a4a4a, SX0 - 0.2, SH + 0.3, SZ0 - 0.2, SX1 + 0.4, SH + 0.36, SZ0)                # parapet caps
box(0x4a4a4a, SX0 - 0.2, SH + 0.3, SZ1, SX1 + 0.4, SH + 0.36, SZ1 + 0.2)
box(0x4a4a4a, SX0 - 0.2, SH + 0.3, SZ0, SX0, SH + 0.36, SZ1)
# OPEN sign and posters' frames in the windows (the posters themselves are canvas textures in the game)
box(0x111111, SX1 - 0.2, 2.15, 111.4, SX1 - 0.18, 2.55, 112.6); box(0xff3b4e, SX1 - 0.17, 2.2, 111.5, SX1 - 0.165, 2.5, 112.5)
# bollards along the front (not in front of the door), an ice chest, the propane cage, a bin, the air machine
for z in (106.0, 109.0, 112.0, 118.0, 121.0, 124.0):                                    # bollards at the heads of the parking bays
    cyl(0xe1b51e, -27.0, 0.03, z, 0.1, 0.95, 10); cyl(0x222222, -27.0, 0.7, z, 0.101, 0.78, 10)
box(WHITE, -27.95, 0.03, 118.7, -27.3, 1.05, 120.3)                                    # ice chest, its front to the forecourt
box(0x2a6fb5, -27.3, 0.55, 118.7, -27.28, 0.85, 120.3); qx(WHITE, -27.279, 0.62, 118.95, 0.78, 120.05, 1)
box(0xd0d2d4, -27.97, 1.05, 118.68, -27.27, 1.1, 120.32)
xa, za, xw = -27.95, 104.4, 0.7                                                          # propane exchange cage
for x in (xa, xa + xw):
    for z in (za, za + 1.3): box(0x8d9298, x - 0.02, 0.03, z - 0.02, x + 0.02, 1.4, z + 0.02)
for y in (0.03, 0.7, 1.38): box(0x8d9298, xa, y, za - 0.02, xa + xw, y + 0.03, za + 1.32)
for x in (xa, xa + xw):
    for y in (0.35, 1.05): box(0x8d9298, x - 0.01, y, za, x + 0.01, y + 0.015, za + 1.3)
for k in range(3):
    cz, cx = za + 0.25 + k * 0.4, xa + xw / 2
    cyl(0xd8dadc, cx, 0.04, cz, 0.15, 0.6, 10); cyl(0xd8dadc, cx, 0.6, cz, 0.15, 0.68, 10, r1=0.05)
    cyl(0x5a7fa8, cx, 0.72, cz, 0.15, 0.95, 10); cyl(0x5a7fa8, cx, 0.95, cz, 0.15, 1.03, 10, r1=0.05)
cyl(0x2f4a3a, -27.5, 0.03, 112.95, 0.25, 0.95, 10); cyl(0x222222, -27.5, 0.95, 112.95, 0.26, 1.0, 10)  # bin by the door
box(0xc0392b, -26.8, 0.03, 98.5, -26.2, 1.3, 99.1); box(0x222222, -26.81, 0.9, 98.65, -26.79, 1.15, 98.95)   # air machine
tube(0x151515, [(-26.5, 1.0, 99.12), (-26.4, 0.6, 99.3), (-26.3, 0.35, 99.25), (-26.2, 0.6, 99.15)], 0.012)

# ================= the forecourt =================
# canopy: deck, a white band and a red band on the fascia, flush light panels underneath
box(0xc9c8c1, -24.0, 4.6, 104.0, -12.0, 4.64, 126.0)
box(RED, -24.05, 4.64, 103.95, -11.95, 5.25, 126.05)
for (x0, x1, z0, z1) in ((-24.06, -11.94, 103.94, 103.95), (-24.06, -11.94, 126.05, 126.06)):
    box(WHITE, x0, 4.68, z0, x1, 4.82, z1)
for x in (-24.06, -11.95):
    box(WHITE, x, 4.68, 103.94, x + 0.01, 4.82, 126.06)
for x in (-22.0, -18.0, -14.0):
    for z in (106.5, 112.0, 118.0, 123.5): box(0xb5b5ae, x - 0.7, 4.57, z - 0.45, x + 0.7, 4.6, z + 0.45); qy(GLOW, 4.569, x - 0.66, z - 0.41, x + 0.66, z + 0.41, -1)
# islands: concrete with yellow nosings; clad pillars; bollards at the island ends; a bin and a squeegee bucket each
for z in (109.0, 121.0):
    box(0xcfcdc4, -23.0, 0.025, z - 0.6, -13.0, 0.18, z + 0.6)
    for x0, x1 in ((-23.06, -22.6), (-13.4, -12.94)): box(0xe1b51e, x0, 0.025, z - 0.62, x1, 0.185, z + 0.62)
    for x in (-21.0, -15.0):
        box(0x8d8f91, x - 0.24, 0.18, z - 0.24, x + 0.24, 0.5, z + 0.24); box(0xe6e3da, x - 0.2, 0.5, z - 0.2, x + 0.2, 4.6, z + 0.2)
        box(RED, x - 0.205, 3.6, z - 0.205, x + 0.205, 3.8, z + 0.205)
    for x in (-23.4, -12.6): cyl(0xe1b51e, x, 0.025, z, 0.11, 1.0, 10); cyl(0x222222, x, 0.75, z, 0.111, 0.82, 10)
    cyl(0x2f4a3a, -22.2, 0.18, z, 0.2, 1.0, 10); cyl(0x2a2a2a, -22.2, 1.0, z, 0.21, 1.04, 10)
    box(0x2b5ca8, -13.95, 0.18, z - 0.15, -13.65, 0.6, z + 0.15); box(0x111111, -13.82, 0.6, z - 0.02, -13.78, 0.95, z + 0.02)
    # pumps: plinth, lower cabinet, the head with its screens and keypads, red crown, three nozzles a side on hoses
    for x in (-19.2, -16.8):
        box(0x8d8f91, x - 0.5, 0.18, z - 0.33, x + 0.5, 0.3, z + 0.33)
        box(0xe9e8e3, x - 0.45, 0.3, z - 0.28, x + 0.45, 1.15, z + 0.28)
        box(0xd2d1cb, x - 0.45, 1.15, z - 0.26, x + 0.45, 1.75, z + 0.26)
        box(RED, x - 0.47, 1.75, z - 0.3, x + 0.47, 2.02, z + 0.3); box(WHITE, x - 0.475, 1.84, z - 0.305, x + 0.475, 1.9, z + 0.305)
        for s in (1, -1):
            zf = z + s * 0.26
            qz(0x1b2a33, zf + s * 0.002, x - 0.36, 1.32, x - 0.04, 1.62, s); qz(0x9cff6a, zf + s * 0.003, x - 0.33, 1.52, x - 0.07, 1.58, s)   # screen, price line
            qz(0x5fd0ff, zf + s * 0.003, x - 0.33, 1.38, x - 0.07, 1.46, s)
            qz(0x2b2d31, zf + s * 0.002, x + 0.06, 1.25, x + 0.36, 1.66, s)                                          # card reader + keypad
            for i in range(3):
                for k in range(3): qz(0x9da2a8, zf + s * 0.003, x + 0.1 + k * 0.08, 1.3 + i * 0.07, x + 0.16 + k * 0.08, 1.35 + i * 0.07, s)
            qz(0x111111, zf + s * 0.003, x + 0.12, 1.55, x + 0.3, 1.58, s)
            qz(0xbcbab2, z + s * 0.281, x - 0.4, 0.38, x + 0.4, 1.08, s)                                           # cabinet panel line
            for i, gc in enumerate((0x2e7d4f, 0xd4a017, 0x222222)):   # grade buttons + nozzle boots, nozzles, hoses
                gx = x - 0.28 + i * 0.28
                qz(gc, zf + s * 0.003, gx - 0.06, 1.2, gx + 0.06, 1.26, s)
                box(0x3a3c40, gx - 0.06, 0.62, min(z + s * 0.28, z + s * 0.36), gx + 0.06, 0.82, max(z + s * 0.28, z + s * 0.36))      # boot
                box(0x161616, gx - 0.03, 0.66, min(z + s * 0.36, z + s * 0.46), gx + 0.03, 0.9, max(z + s * 0.36, z + s * 0.46))      # handle
                box(gc, gx - 0.032, 0.84, min(z + s * 0.37, z + s * 0.45), gx + 0.032, 0.9, max(z + s * 0.37, z + s * 0.45))          # grade colour on the handle
                cyl(0x9a9ea3, gx, z + s * 0.3, 0.7, 0.012, z + s * 0.44, 6, axis='z')                                             # spout
                tube(0x141414, [(gx, 1.78, z + s * 0.3), (gx + 0.02, 1.6, z + s * 0.42), (gx + 0.04, 1.2, z + s * 0.5), (gx + 0.03, 0.95, z + s * 0.48), (gx, 0.88, z + s * 0.43)], 0.014)
# parking bays in front of the store, oil stains by the pumps, the slab's expansion joints
for z in (106.0, 109.0, 112.0, 118.0, 121.0, 124.0): box(0xf2f2ee, -27.2, 0.026, z - 0.05, -23.8, 0.03, z + 0.05)
for (x, z, r) in ((-18.0, 110.6, 0.5), (-18.0, 107.6, 0.35), (-18.2, 122.4, 0.45), (-17.6, 119.5, 0.3), (-8.5, 115.0, 0.6)):
    cyl(0x85847e, x, 0.026, z, r, 0.0285, 10)

# ---------------- build: one object per colour ----------------
for h, bm in BK.items():
    me = bpy.data.meshes.new(f'c{h:06x}'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(f'c{h:06x}', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat(h))
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
print('MODEL tris', tris, 'objects', len(bpy.data.objects))
OUT = os.path.join(HERE, 'store.glb')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=False, export_apply=False, export_texcoords=False, export_normals=True, export_materials='EXPORT')
print('MODEL wrote', OUT)

if 'render' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    for m in bpy.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b: m.diffuse_color = b.inputs['Base Color'].default_value
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    view = sys.argv[sys.argv.index('render') + 1]
    eye, tgt, lens = {'inside': ((-29.0, 1.7, 113.0), (-36.0, 1.0, 109.0), 18), 'counter': ((-29.5, 1.8, 115.5), (-35.0, 1.2, 121.0), 20),
                      'pumps': ((-9.0, 2.6, 103.0), (-18.0, 1.2, 112.0), 22), 'front': ((-18.0, 2.5, 116.0), (-28.0, 1.5, 113.0), 20)}[view]
    eye, tgt = Vector(eye), Vector(tgt); cam.data.lens = lens
    f = (tgt - eye).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f)
    cam.matrix_world = Matrix(((r.x, u.x, -f.x, eye.x), (r.y, u.y, -f.y, eye.y), (r.z, u.z, -f.z, eye.z), (0, 0, 0, 1)))
    sc.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
