# The people: the robber (player), a male and a female civilian, the clerk and a guy in a hoodie.
# Every body part is lofted from rings of points (shaped cross-sections: calf, bicep, jaw, nose...), so there are no
# spheres, ball hands or cone limbs anywhere. Built straight in the game frame at the male 1.70 m scale (x = the body's
# left, y up, z forward); the game scales the female model by her body type's k.
# Objects are named  part-role[-variant]:  part = the body part it moves with (pelvis, belly, chest, head, thighL ...),
# role = what colours it in the game (skin, shirt, pants, shoe, hair ...), variant = when it's shown
# (S short sleeves, L long sleeves, P long pants, H shorts, or a hair / hat style).
#   blender -b --factory-startup --python models/people_blend.py [-- render]
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blend_lib import reset, mat

TAU = math.tau
ROLE_COL = {'skin': 0xd9a47c, 'hand': 0xd9a47c, 'shirt': 0x2e86c1, 'pants': 0x34495e, 'shoe': 0x2a2a2a, 'sole': 0xe6e6e6,
            'hair': 0x3a2616, 'brow': 0x2a1c10, 'eye': 0x1c1714, 'hat': 0x8b1e1e, 'jacket': 0x3b4250, 'vest': 0x1d2024,
            'mask': 0xece9e2, 'hole': 0x0b0b0b, 'fix': 0x8a8a8a, 'belt': 0x2b2018, 'tag': 0xf4f4f4, 'string': 0xeeeeee,
            'buckle': 0xb8b8b8, 'pouch': 0x24282d, 'lace': 0xf0f0f0}

# ---------- mesh building: everything is accumulated per object key, then turned into objects ----------
ACC = {}
def put(key, V, F):
    v0, f0 = ACC.setdefault(key, ([], []))
    b = len(v0); v0.extend(V); f0.extend(tuple(b + i for i in f) for f in F)

def loft(key, rings, cap0=True, cap1=True):
    n = len(rings[0]); V = [Vector(p) for r in rings for p in r]; F = []
    for j in range(len(rings) - 1):
        a, b = j * n, (j + 1) * n
        for i in range(n): F.append((a + i, a + (i + 1) % n, b + (i + 1) % n, b + i))
    if cap0: F.append(tuple(range(n))[::-1])
    if cap1: F.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    put(key, V, F)

def slab(key, outer, inner):  # closed solid between two grids [row][col] of the same size
    R, C = len(outer), len(outer[0]); V = [p for g in (outer, inner) for row in g for p in row]; F = []
    ix = lambda g, r, c: g * R * C + r * C + c
    for r in range(R - 1):
        for c in range(C - 1):
            F.append((ix(0, r, c), ix(0, r, c + 1), ix(0, r + 1, c + 1), ix(0, r + 1, c)))
            F.append((ix(1, r, c), ix(1, r + 1, c), ix(1, r + 1, c + 1), ix(1, r, c + 1)))
    for c in range(C - 1):
        for r in (0, R - 1): F.append((ix(0, r, c), ix(1, r, c), ix(1, r, c + 1), ix(0, r, c + 1)))
    for r in range(R - 1):
        for c in (0, C - 1): F.append((ix(0, r, c), ix(0, r + 1, c), ix(1, r + 1, c), ix(1, r, c)))
    put(key, [Vector(p) for p in V], F)

def boxy(key, c, hx, hy, hz, rot=None):  # a small box (gear only, never a body part)
    c = Vector(c); m = rot or Matrix.Identity(3)
    V = [c + m @ Vector((sx * hx, sy * hy, sz * hz)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    put(key, V, F)

def sell(e, c, s):  # superellipse: e = 2 ellipse, higher = boxier
    return math.copysign(abs(c) ** (2 / e), c), math.copysign(abs(s) ** (2 / e), s)

def ring_h(y, rx, zf, zb, cx=0.0, cz=0.0, e=2.0, n=14):  # horizontal ring (trunk, neck, hair)
    out = []
    for i in range(n):
        th = TAU * i / n; c, s = math.cos(th), math.sin(th); X, Z = sell(e, c, s)
        out.append(Vector((cx + rx * X, y, cz + (zf if s > 0 else zb) * Z)))
    return out

def ring_l(a, b, t, rx, zf, zb, out=0.0, fwd=0.0, e=2.0, n=8, sx=1):  # ring across the limb a→b at fraction t
    a, b = Vector(a), Vector(b); d = (b - a).normalized()
    f = Vector((0, 0, 1)); f = (f - d * f.dot(d)).normalized(); side = f.cross(d)
    c = a + (b - a) * t + side * (out * sx) + f * fwd
    pts = []
    for i in range(n):
        th = TAU * i / n; cc, ss = math.cos(th), math.sin(th); X, Z = sell(e, cc, ss)
        pts.append(c + side * (rx * X) + f * ((zf if ss > 0 else zb) * Z))
    return pts

def interp(rows, t):
    for r0, r1 in zip(rows, rows[1:]):
        if r0[0] <= t <= r1[0]:
            u = (t - r0[0]) / (r1[0] - r0[0]) if r1[0] > r0[0] else 0.0
            return tuple(a + (b - a) * u for a, b in zip(r0, r1))
    return rows[0] if t < rows[0][0] else rows[-1]

def span(rows, t0, t1):
    return [interp(rows, t) for t in [t0] + [r[0] for r in rows if t0 < r[0] < t1] + [t1]]

def limb(key, a, b, rows, L=1.0, g=0.0, n=8, e=2.0, sx=1, hem1=None, hem0=None, cap0=True, cap1=True):
    """rows (t, rx, zf, zb, out, fwd): radii scaled by L then grown by g (cloth). hem = (dt, inset) adds a lip."""
    R = [(t, rx * L + g, zf * L + g, zb * L + g, o * L, f * L) for (t, rx, zf, zb, o, f) in rows]
    rings = [ring_l(a, b, t, rx, zf, zb, o, f, e, n, sx) for (t, rx, zf, zb, o, f) in R]
    if hem1:
        t, rx, zf, zb, o, f = R[-1]; dt, k = hem1; rings.append(ring_l(a, b, t - dt, rx - k, zf - k, zb - k, o, f, e, n, sx))
    if hem0:
        t, rx, zf, zb, o, f = R[0]; dt, k = hem0; rings.insert(0, ring_l(a, b, t + dt, rx - k, zf - k, zb - k, o, f, e, n, sx))
    loft(key, rings, cap0, cap1)

def trunk(key, rows, g=0.0, n=14, hem0=None, hem1=None):
    """rows (y, rx, zf, zb, cz, e), grown by g. hem0 = (dy, inset): a lip at the bottom edge (shirt hem)."""
    R = [(y, rx + g, zf + g, zb + g, cz, e) for (y, rx, zf, zb, cz, e) in rows]
    rings = [ring_h(y, rx, zf, zb, 0, cz, e, n) for (y, rx, zf, zb, cz, e) in R]
    if hem0:
        y, rx, zf, zb, cz, e = R[0]; dy, k = hem0; rings.insert(0, ring_h(y + dy, rx - k, zf - k, zb - k, 0, cz, e, n))
    if hem1:
        y, rx, zf, zb, cz, e = R[-1]; dy, k = hem1; rings.append(ring_h(y - dy, rx - k, zf - k, zb - k, 0, cz, e, n))
    loft(key, rings)

def trunk_pt(rows, th, y, off=0.0):  # a point on a trunk surface (same parametrisation as its rings)
    _, rx, zf, zb, cz, e = interp(rows, y); X, Z = sell(e, math.cos(th), math.sin(th))
    return Vector(((rx + off) * X, y, cz + ((zf if math.sin(th) > 0 else zb) + off) * Z))

def path_loft(key, pts, rad, n=6, cap=True):  # rings of radius rad[i] around a polyline (straps, tails, hood roll)
    pts = [Vector(p) for p in pts]; rings = []
    D = (pts[-1] - pts[0]).normalized(); ref = Vector((0, 1, 0)) if abs(D.y) < 0.7 else Vector((1, 0, 0))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = d.cross(ref).normalized(); v = d.cross(u)
        r = rad[i] if isinstance(rad, list) else rad
        rx, ry = (r if not isinstance(r, tuple) else r[0]), (r if not isinstance(r, tuple) else r[1])
        rings.append([p + u * (rx * math.cos(TAU * k / n)) + v * (ry * math.sin(TAU * k / n)) for k in range(n)])
    loft(key, rings, cap, cap)

# ---------- body tables (clothed, fitted), male and female, at the 1.70 m scale ----------
# trunk rows: (y, rx, z front, z back, cz, superellipse e)
CHEST = {
 'm': [(1.215, 0.150, 0.100, 0.098, 0.000, 2.6), (1.280, 0.158, 0.110, 0.102, 0.002, 2.6), (1.340, 0.166, 0.118, 0.104, 0.004, 2.7),
       (1.390, 0.174, 0.116, 0.104, 0.003, 2.8), (1.414, 0.198, 0.102, 0.098, 0.000, 2.6), (1.434, 0.186, 0.091, 0.091, -0.002, 2.7),
       (1.452, 0.168, 0.080, 0.084, -0.005, 2.8), (1.468, 0.138, 0.071, 0.077, -0.007, 2.6), (1.482, 0.112, 0.065, 0.072, -0.008, 2.4),
       (1.496, 0.088, 0.062, 0.069, -0.008, 2.3), (1.508, 0.076, 0.062, 0.070, -0.008, 2.2), (1.518, 0.071, 0.059, 0.067, -0.009, 2.1)],
 'f': [(1.215, 0.128, 0.092, 0.090, 0.000, 2.4), (1.280, 0.136, 0.100, 0.094, 0.003, 2.5), (1.340, 0.145, 0.107, 0.096, 0.005, 2.5),
       (1.390, 0.152, 0.103, 0.096, 0.003, 2.6), (1.414, 0.174, 0.092, 0.091, 0.000, 2.6), (1.434, 0.163, 0.083, 0.084, -0.002, 2.6),
       (1.452, 0.148, 0.074, 0.077, -0.005, 2.7), (1.468, 0.122, 0.065, 0.070, -0.007, 2.5), (1.482, 0.099, 0.059, 0.065, -0.008, 2.4),
       (1.496, 0.080, 0.056, 0.062, -0.008, 2.3), (1.508, 0.070, 0.056, 0.063, -0.008, 2.2), (1.518, 0.065, 0.053, 0.060, -0.009, 2.1)]}
BELLY = {
 'm': [(1.035, 0.178, 0.108, 0.116, 0.000, 2.7), (1.060, 0.170, 0.104, 0.110, 0.000, 2.6), (1.120, 0.152, 0.100, 0.099, 0.002, 2.6),
       (1.190, 0.148, 0.102, 0.097, 0.003, 2.6), (1.260, 0.154, 0.108, 0.100, 0.002, 2.6), (1.310, 0.158, 0.112, 0.102, 0.002, 2.6)],
 'f': [(1.070, 0.164, 0.100, 0.110, 0.000, 2.6), (1.095, 0.152, 0.096, 0.104, 0.000, 2.5), (1.150, 0.130, 0.090, 0.092, 0.002, 2.4),
       (1.200, 0.124, 0.090, 0.088, 0.003, 2.4), (1.260, 0.128, 0.094, 0.090, 0.002, 2.4), (1.310, 0.134, 0.100, 0.093, 0.002, 2.4)]}
PELVIS = {
 'm': [(0.835, 0.060, 0.040, 0.045, -0.002, 2.2), (0.855, 0.120, 0.070, 0.085, -0.004, 2.6), (0.900, 0.176, 0.090, 0.114, -0.006, 2.8),
       (0.960, 0.177, 0.097, 0.116, -0.004, 2.8), (1.020, 0.168, 0.099, 0.107, -0.002, 2.7), (1.080, 0.155, 0.098, 0.100, 0.000, 2.6),
       (1.125, 0.150, 0.096, 0.096, 0.000, 2.6)],
 'f': [(0.835, 0.062, 0.040, 0.046, -0.002, 2.2), (0.855, 0.126, 0.070, 0.088, -0.004, 2.6), (0.900, 0.178, 0.088, 0.116, -0.006, 2.8),
       (0.960, 0.181, 0.095, 0.121, -0.004, 2.8), (1.020, 0.166, 0.096, 0.112, -0.002, 2.7), (1.080, 0.148, 0.094, 0.100, 0.000, 2.6),
       (1.125, 0.132, 0.090, 0.092, 0.000, 2.5)]}
NECK = [(1.455, 0.058, 0.052, 0.058, -0.010, 2.0), (1.500, 0.056, 0.050, 0.056, -0.010, 2.0), (1.540, 0.054, 0.048, 0.056, -0.012, 2.0),
        (1.580, 0.054, 0.044, 0.062, -0.016, 2.0), (1.605, 0.046, 0.036, 0.054, -0.020, 2.0)]
# limb rows: (t along the bone, rx across, z front, z back, outward offset, forward offset)
UPPER = [(-0.12, 0.024, 0.028, 0.028, -0.020, 0.0), (-0.07, 0.039, 0.043, 0.043, -0.010, 0.0), (0.0, 0.047, 0.049, 0.048, -0.003, 0.0), (0.08, 0.048, 0.050, 0.048, 0.0, 0.0),
         (0.25, 0.046, 0.048, 0.044, 0.0, 0.0), (0.45, 0.041, 0.046, 0.043, 0.0, 0.0), (0.65, 0.039, 0.047, 0.042, 0.0, 0.002),
         (0.85, 0.037, 0.041, 0.040, 0.0, 0.0), (1.00, 0.036, 0.037, 0.039, 0.0, 0.0), (1.10, 0.026, 0.028, 0.030, 0.0, 0.0)]
FORE = [(-0.10, 0.030, 0.032, 0.032, 0.0, 0.0), (0.00, 0.037, 0.038, 0.040, 0.0, 0.0), (0.15, 0.042, 0.043, 0.040, 0.002, 0.002),
        (0.35, 0.038, 0.038, 0.036, 0.0, 0.0), (0.60, 0.031, 0.031, 0.029, 0.0, 0.0), (0.85, 0.024, 0.027, 0.025, 0.0, 0.0),
        (1.00, 0.021, 0.027, 0.025, 0.0, 0.0), (1.08, 0.018, 0.022, 0.020, 0.0, 0.0)]
THIGH = [(-0.20, 0.056, 0.064, 0.074, 0.0, -0.005), (-0.05, 0.071, 0.078, 0.090, 0.002, -0.004), (0.10, 0.076, 0.079, 0.085, 0.002, 0.0),
         (0.35, 0.074, 0.077, 0.070, 0.002, 0.002), (0.60, 0.066, 0.068, 0.060, 0.0, 0.002), (0.85, 0.056, 0.058, 0.050, 0.0, 0.0),
         (1.00, 0.052, 0.056, 0.046, 0.0, 0.002), (1.10, 0.044, 0.044, 0.042, 0.0, 0.0)]
SHIN = [(-0.12, 0.044, 0.046, 0.044, 0.0, 0.0), (0.00, 0.050, 0.052, 0.048, 0.0, 0.0), (0.12, 0.047, 0.044, 0.052, 0.0, -0.004),
        (0.28, 0.050, 0.040, 0.066, 0.0, -0.008), (0.45, 0.045, 0.037, 0.058, 0.0, -0.006), (0.65, 0.036, 0.033, 0.040, 0.0, -0.002),
        (0.85, 0.029, 0.029, 0.029, 0.0, 0.0), (1.00, 0.033, 0.034, 0.030, 0.0, 0.0), (1.10, 0.026, 0.026, 0.026, 0.0, 0.0)]
JEANS_SHIN = [(-0.12, 0.058, 0.060, 0.058, 0.0, 0.0), (0.00, 0.062, 0.064, 0.060, 0.0, 0.0), (0.28, 0.060, 0.056, 0.074, 0.0, -0.008),
              (0.60, 0.056, 0.054, 0.062, 0.0, -0.004), (0.92, 0.054, 0.056, 0.056, 0.0, 0.0)]

BODY = {'m': dict(sho=0.19, legX=0.09, L=1.0, TH=1.0, foot=1.0),
        'f': dict(sho=0.168, legX=0.088, L=0.88, TH=1.03, foot=0.9)}

def joints(B, s):
    x, h = s * B['legX'], B['sho']
    return dict(HIP=(x, 0.92, 0.0), KNEE=(x, 0.50, 0.01), ANKLE=(x, 0.08, 0.0),
                SHO=(s * h, 1.40, 0.0), ELB=(s * (h + 0.03), 1.12, -0.01), WRI=(s * (h + 0.05), 0.86, 0.01))

# ---------- the head: rows of a superellipse plus features (nose, eye sockets, brow, cheekbones) ----------
# the 16 angles round the head: dense at the front so the nose and eyes get their own columns (0 = left side, 90 = front)
A16 = [0, 30, 55, 72, 82, 90, 98, 108, 125, 150, 180, 210, 240, 270, 300, 330]
# (y, cz, half-width, front, back, e, nose, socket, brow, cheek)
HEAD = {
 'm': [(1.497, 0.025, 0.040, 0.058, 0.030, 2.2, 0, 0, 0, 0), (1.512, 0.012, 0.052, 0.082, 0.050, 2.2, 0, 0, 0, 0),
       (1.535, 0.000, 0.060, 0.098, 0.075, 2.3, 0, 0, 0, 0), (1.555, -0.003, 0.065, 0.101, 0.085, 2.4, 0.007, 0, 0, 0),
       (1.575, -0.005, 0.069, 0.094, 0.093, 2.5, 0.032, 0, 0, 0.002), (1.592, -0.005, 0.071, 0.095, 0.097, 2.5, 0.017, 0, 0, 0.004),
       (1.612, -0.005, 0.073, 0.096, 0.100, 2.5, 0.006, -0.008, 0, 0), (1.632, -0.005, 0.075, 0.097, 0.101, 2.5, 0.002, 0, 0.004, 0),
       (1.655, -0.006, 0.076, 0.094, 0.100, 2.4, 0, 0, 0, 0), (1.680, -0.008, 0.073, 0.087, 0.094, 2.3, 0, 0, 0, 0),
       (1.700, -0.010, 0.064, 0.073, 0.080, 2.2, 0, 0, 0, 0), (1.716, -0.012, 0.047, 0.052, 0.058, 2.1, 0, 0, 0, 0),
       (1.726, -0.012, 0.025, 0.027, 0.030, 2.0, 0, 0, 0, 0)]}
HEAD['f'] = [(y, cz, w * (0.93 if y < 1.56 else 0.98), fr * 0.985, bk * 0.99, e, n * 0.6, so * 0.9, br * 0.3, ch)
             for (y, cz, w, fr, bk, e, n, so, br, ch) in HEAD['m']]
HEAD_TOP = 1.731

def head_r(row, th):  # radius of a head row in direction th (degrees)
    y, cz, w, fr, bk, e, nose, sock, brow, cheek = row
    a = th % 360; a = 180 - a if 90 < a <= 270 else (a - 360 if a > 270 else a)  # fold onto -90..90 (left half)
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    d = fr if s > 0 else bk
    r = 1 / ((abs(c) / w) ** e + (abs(s) / d) ** e) ** (1 / e)
    g = lambda mu, sd: math.exp(-((a - mu) / sd) ** 2)
    return r + nose * g(90, 7) + sock * g(72, 8) + brow * g(70, 16) + cheek * g(52, 12), cz

def head_pt(T, th, y, off=0.0):
    if y >= T[-1][0]:  # above the last row: close towards the crown
        r, cz = head_r(T[-1], th); u = min(1, (y - T[-1][0]) / (HEAD_TOP - T[-1][0])); r *= (1 - u) ** 0.5
    else:
        y = max(y, T[0][0])
        for r0, r1 in zip(T, T[1:]):
            if r0[0] <= y <= r1[0]: break
        u = (y - r0[0]) / (r1[0] - r0[0]); ra, ca = head_r(r0, th); rb, cb = head_r(r1, th)
        r, cz = ra + (rb - ra) * u, ca + (cb - ca) * u
    t = math.radians(th)
    return Vector(((r + off) * math.cos(t), y, cz + (r + off) * math.sin(t)))

def head(B, T, key, P):
    rings = [[head_pt(T, a, row[0]) for a in A16] for row in T]
    rings.append([head_pt(T, a, HEAD_TOP - 0.001) for a in A16])
    loft(key, rings)
    trunk(key, NECK, n=12)  # neck: same object, same colour

def ears(T, key):
    for s in (1, -1):
        rings = []
        for (y, x, z, rx, rz) in [(1.568, 0.071, -0.006, 0.005, 0.007), (1.582, 0.077, -0.010, 0.009, 0.013), (1.606, 0.080, -0.013, 0.011, 0.017),
                                  (1.630, 0.078, -0.016, 0.009, 0.014), (1.641, 0.073, -0.016, 0.004, 0.006)]:
            rings.append([Vector((s * (x + rx * math.cos(TAU * k / 6)), y, z + rz * math.sin(TAU * k / 6))) for k in range(6)])
        loft(key, rings)

def face(T, fem):
    for th in (72, 108):  # eyes: tiny flat pyramids sitting in the sockets
        c = head_pt(T, th, 1.612, 0.002); t = math.radians(th)
        tan, n, up = Vector((-math.sin(t), 0, math.cos(t))), Vector((math.cos(t), 0, math.sin(t))), Vector((0, 1, 0))
        w, h = (0.0125, 0.0058) if fem else (0.012, 0.005)
        V = [c + tan * w, c + up * h, c - tan * w, c - up * h, c + n * 0.0022]
        put(('head', 'eye'), V, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (3, 2, 1, 0)])
    for side in (1, -1):  # brows: thin strips along the brow ridge
        ths = [58, 67, 76, 84] if side > 0 else [122, 113, 104, 96]
        pts = [head_pt(T, th, 1.634 + (0.003 if 63 < th < 117 else 0), 0.0028) for th in ths]
        path_loft(('head', 'brow'), pts, [(0.0026, 0.0032 if fem else 0.0042)] * 4, n=4)

# ---------- hair and hats: shells that follow the head (with a hairline), plus long hair / ponytail / bun ----------
def hairline(spec, th):  # spec: {angle(-90..90): y}; folded and interpolated
    a = th % 360; a = 180 - a if 90 < a <= 270 else (a - 360 if a > 270 else a)
    ks = sorted(spec)
    for k0, k1 in zip(ks, ks[1:]):
        if k0 <= a <= k1: return spec[k0] + (spec[k1] - spec[k0]) * (a - k0) / (k1 - k0)
    return spec[ks[0]] if a < ks[0] else spec[ks[-1]]

def shell(key, T, line, off, top=None, rows=7, hang=None, lumps=0.0):
    """A closed shell over the head down to `line` (a hairline spec). off: thickness (or fn(th, u)), top: extra lift on
    the crown, hang: (y, extra) makes it hang straight below y instead of following the narrowing jaw."""
    top = off if top is None else top
    outer, inner = [], []
    for k in range(rows):
        u = k / (rows - 1)
        ring_o, ring_i = [], []
        for th in A16:
            y = HEAD_TOP - 0.004 - (HEAD_TOP - 0.004 - hairline(line, th)) * u ** 1.15
            o = off(th, u) if callable(off) else off
            if lumps: o += lumps * (0.5 + 0.5 * math.sin(math.radians(th) * 5 + u * 7)) * (0.4 + 0.6 * (1 - u))
            if hang and y < hang[0]:
                ref = head_pt(T, th, hang[0], o); p = head_pt(T, th, y, o)
                rr = max(Vector((p.x, 0, p.z - head_r(interp_row(T, y), th)[1])).length, Vector((ref.x, 0, ref.z - head_r(interp_row(T, hang[0]), th)[1])).length + hang[1] * (hang[0] - y) / 0.08)
                cz = head_r(interp_row(T, y), th)[1]; t = math.radians(th)
                p = Vector((rr * math.cos(t), y, cz + rr * math.sin(t)))
            else: p = head_pt(T, th, y, o)
            lift = top * max(0.0, min(1.0, (y - 1.655) / 0.06)) if top else 0
            ring_o.append(p + Vector((0, lift, 0))); ring_i.append(head_pt(T, th, y, -0.003))
        outer.append(ring_o); inner.append(ring_i)
    loft(key, outer + inner[::-1])

def interp_row(T, y):
    y = min(max(y, T[0][0]), T[-1][0])
    for r0, r1 in zip(T, T[1:]):
        if r0[0] <= y <= r1[0]:
            u = (y - r0[0]) / (r1[0] - r0[0]); return tuple(a + (b - a) * u for a, b in zip(r0, r1))
    return T[-1]

SHORT_LINE = {-90: 1.566, -60: 1.576, -30: 1.600, 0: 1.640, 30: 1.618, 55: 1.664, 72: 1.671, 82: 1.674, 90: 1.675}
def hair(T, style):
    key = ('head', 'hair', style)
    if style == 'short': shell(key, T, SHORT_LINE, lambda th, u: 0.012 - 0.006 * u, top=0.006)
    elif style == 'buzz': shell(key, T, SHORT_LINE, 0.0035, top=0.0)
    elif style == 'curly': shell(key, T, {**SHORT_LINE, 0: 1.630, -30: 1.590}, lambda th, u: 0.03 - 0.012 * u, top=0.014, lumps=0.008)
    elif style in ('long', 'pony', 'bun'):
        line = {-90: 1.555, -60: 1.560, -30: 1.575, 0: 1.590, 30: 1.640, 55: 1.668, 72: 1.674, 82: 1.678, 90: 1.680} if style == 'long' else \
               {-90: 1.570, -60: 1.580, -30: 1.605, 0: 1.632, 30: 1.640, 55: 1.668, 72: 1.674, 82: 1.678, 90: 1.680}
        shell(key, T, line, lambda th, u: 0.011 - 0.004 * u, top=0.004)
        if style == 'long':  # the length: a curtain down the back to the shoulder blades
            rows = [(1.640, 0.088, 0.044, 0.056, -0.058, 2.4), (1.600, 0.093, 0.046, 0.061, -0.060, 2.5), (1.550, 0.092, 0.042, 0.060, -0.064, 2.6),
                    (1.500, 0.094, 0.036, 0.054, -0.070, 2.8), (1.450, 0.104, 0.030, 0.042, -0.084, 3.0), (1.400, 0.110, 0.024, 0.030, -0.094, 3.0),
                    (1.360, 0.104, 0.016, 0.020, -0.100, 3.0)]
            trunk(key, rows, n=12)
        elif style == 'pony':
            path_loft(key, [(0, 1.655, -0.095), (0, 1.630, -0.118), (0, 1.585, -0.132), (0, 1.530, -0.136), (0, 1.480, -0.130), (0, 1.445, -0.122)],
                      [0.024, 0.028, 0.031, 0.027, 0.018, 0.006], n=7)
            path_loft(('head', 'fix', style), [(0, 1.662, -0.090), (0, 1.645, -0.106)], [0.020, 0.020], n=7)  # hair tie
        else:
            path_loft(key, [(0, 1.655, -0.082), (0, 1.678, -0.100), (0, 1.703, -0.106), (0, 1.722, -0.098), (0, 1.732, -0.088)],
                      [(0.024, 0.02), (0.040, 0.034), (0.044, 0.036), (0.034, 0.028), (0.012, 0.01)], n=8)
    elif style == 'bob':
        line = {-90: 1.530, -60: 1.530, -30: 1.532, 0: 1.535, 30: 1.540, 55: 1.552, 72: 1.655, 82: 1.660, 90: 1.662}
        shell(key, T, line, lambda th, u: 0.012 + 0.004 * u, top=0.006, rows=9, hang=(1.600, 0.004))

def hat(T, style):
    key = ('head', 'hat', style)
    if style == 'cap':
        line = {-90: 1.628, -30: 1.640, 0: 1.648, 30: 1.660, 90: 1.668}
        shell(key, T, line, 0.019, top=0.012, rows=6)
        cols = [40, 55, 72, 82, 90, 98, 108, 125, 140]; outer, inner = [], []
        for edge in (0.0, 1.0):
            ro, ri = [], []
            for th in cols:
                base = head_pt(T, th, hairline(line, th), 0.019); t = math.radians(th)
                reach = 0.078 * math.sin(t) ** 2.2 * edge
                p = base + Vector((math.cos(t), 0, math.sin(t))) * reach + Vector((0, -0.010 * edge - 0.004 * (1 - math.sin(t)) * edge, 0))
                ro.append(p + Vector((0, 0.002, 0))); ri.append(p + Vector((0, -0.006, 0)))
            outer.append(ro); inner.append(ri)
        slab(key, outer, inner)
    elif style == 'beanie':
        line = {-90: 1.600, -30: 1.612, 0: 1.622, 30: 1.636, 90: 1.645}
        shell(key, T, line, 0.017, top=0.028, rows=6)
        band = {k: v + 0.036 for k, v in line.items()}
        outer = [[head_pt(T, th, hairline(band, th), 0.024) for th in A16], [head_pt(T, th, hairline(line, th), 0.024) for th in A16]]
        inner = [[head_pt(T, th, hairline(band, th), 0.012) for th in A16], [head_pt(T, th, hairline(line, th), 0.012) for th in A16]]
        loft(key, outer + inner[::-1])

def robber_mask(T):
    cols = [30, 55, 72, 82, 90, 98, 108, 125, 150]
    ys = [1.505, 1.520, 1.535, 1.555, 1.575, 1.592, 1.612, 1.632, 1.655, 1.675, 1.692]
    outer = [[head_pt(T, th, y, 0.008 + 0.002 * math.sin(math.radians(th))) for th in cols] for y in ys]
    inner = [[head_pt(T, th, y, 0.0015) for th in cols] for y in ys]
    slab(('head', 'mask'), outer, inner)
    for th in (72, 108):  # eye holes
        c = head_pt(T, th, 1.613, 0.0105); t = math.radians(th)
        tan, up = Vector((-math.sin(t), 0, math.cos(t))), Vector((0, 1, 0)); n = Vector((math.cos(t), 0, math.sin(t)))
        V = [c + tan * 0.017 + up * 0.001, c + tan * 0.004 + up * 0.009, c - tan * 0.014 + up * 0.004, c - tan * 0.012 - up * 0.006, c + tan * 0.008 - up * 0.006]
        if th > 90: V = [c + (v - c).reflect(tan) for v in V][::-1]  # mirror for the right eye
        put(('head', 'hole'), V + [c + n * 0.0015], [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5), (4, 3, 2, 1, 0)])
    pts = [head_pt(T, th, 1.538, 0.0098) for th in (80, 86, 90, 94, 100)]  # mouth slit
    path_loft(('head', 'hole'), pts, [(0.0018, 0.0025)] * 5, n=4)

# ---------- hands and feet ----------
def hand(B, j, s, key):
    wx, wy, wz = j['WRI']
    rows = [(0.868, 0.000, 0.000, 0.017, 0.022, 2.2), (0.850, 0.001, 0.002, 0.020, 0.030, 2.6), (0.820, 0.002, 0.003, 0.019, 0.040, 3.0),
            (0.786, 0.001, 0.003, 0.017, 0.040, 3.2), (0.764, -0.001, 0.002, 0.015, 0.039, 3.2), (0.734, -0.006, 0.000, 0.013, 0.037, 3.0),
            (0.706, -0.013, -0.002, 0.012, 0.036, 2.6), (0.688, -0.019, -0.004, 0.010, 0.030, 2.2), (0.680, -0.022, -0.005, 0.006, 0.018, 2.0)]
    k = B['L'] ** 0.5
    rot = Matrix.Rotation(-s * 0.45, 3, 'Y'); W = Vector((wx, 0, wz))
    tw = lambda p: W + rot @ (p - W)  # pronate about the wrist's vertical axis
    rings = [[tw(p) for p in ring_h(wy + (y - 0.86) * k, (rx + 0.002) * k, rz * k, rz * k, wx + s * dx * 0.55 * k, wz + dz * k, e, 10)] for (y, dx, dz, rx, rz, e) in rows]
    loft(key, rings)
    th = [(wx - s * 0.006 * k, wy - 0.024 * k, wz + 0.034 * k), (wx - s * 0.011 * k, wy - 0.058 * k, wz + 0.050 * k),
          (wx - s * 0.015 * k, wy - 0.082 * k, wz + 0.054 * k), (wx - s * 0.017 * k, wy - 0.094 * k, wz + 0.052 * k)]
    path_loft(key, [tw(Vector(p)) for p in th], [0.012 * k, 0.0105 * k, 0.0085 * k, 0.004 * k], n=6)

def shoe(B, j, s, P, boot=False, shin=None):
    x = j['ANKLE'][0]; f = B['foot']
    up = [(-0.068, 0.026, 0.020, 0.075), (-0.058, 0.040, 0.016, 0.100), (-0.030, 0.047, 0.014, 0.112), (0.010, 0.049, 0.014, 0.110),
          (0.050, 0.051, 0.014, 0.088), (0.090, 0.053, 0.014, 0.068), (0.130, 0.050, 0.014, 0.056), (0.160, 0.043, 0.016, 0.050),
          (0.180, 0.032, 0.018, 0.044), (0.190, 0.016, 0.022, 0.038)]
    def sec(z, hw, y0, y1, e=3.0, n=10):
        cy, ry = (y0 + y1) / 2, (y1 - y0) / 2
        return [Vector((x + s * 0.004 * (z / 0.19) + hw * f * sell(e, math.cos(TAU * i / n), math.sin(TAU * i / n))[0], cy + ry * sell(e, math.cos(TAU * i / n), math.sin(TAU * i / n))[1], z * (0.92 + 0.08 * f) + 0.0)) for i in range(n)]
    loft((P, 'shoe'), [sec(z, hw, y0, y1 + (0.012 if boot else 0)) for (z, hw, y0, y1) in up])
    sole = [(-0.072, 0.030), (-0.060, 0.046), (-0.020, 0.050), (0.040, 0.054), (0.100, 0.057), (0.150, 0.051), (0.180, 0.038), (0.196, 0.018)]
    loft((P, 'sole'), [sec(z, hw, 0.0, 0.024 if boot else 0.02, e=4.0, n=10) for (z, hw) in sole])
    if boot:  # the shaft up round the ankle: on the shin, so it bends with the leg and doesn't swing off it with the foot
        loft((shin or P, 'shoe'), [ring_h(y, 0.050 * f, 0.054 * f, 0.050 * f, x, -0.006, 2.4, 10) for y in (0.06, 0.12, 0.17, 0.195)])
    else:  # laces: a few bars across the instep
        for i, z in enumerate((0.022, 0.044, 0.066)):
            yy = 0.110 - i * 0.012 + 0.003
            boxy((P, 'lace'), (x + s * 0.002, yy, z * (0.92 + 0.08 * f)), 0.018 * f, 0.003, 0.004, Matrix.Rotation(-0.35, 3, 'X'))

# ---------- outfits ----------
def build(name, body, top, sleeves=('S', 'L'), legs=('P', 'H'), hairs=(), hats=(), robber=False):
    ACC.clear(); B = BODY[body]; T = HEAD[body]; L, TH = B['L'], B['TH']
    multi_s, multi_l = len(sleeves) > 1, len(legs) > 1
    vs = lambda v: v if multi_s else None
    vl = lambda v: v if multi_l else None
    K = lambda p, r, v=None: (p, r, v) if v else (p, r)
    # head, neck, face
    skin = 'skin'
    head(B, T, ('head', skin), 'head'); ears(T, ('head', skin))
    if robber: robber_mask(T)
    else:
        face(T, body == 'f')
        for h in hairs: hair(T, h)
        for h in hats: hat(T, h)
    # trunk
    C, Bl, Pv = CHEST[body], BELLY[body], PELVIS[body]
    g = {'tee': 0.0, 'polo': 0.004, 'jacket': 0.012, 'hoodie': 0.017}[top]
    role = 'jacket' if top == 'jacket' else 'shirt'
    trunk(('chest', role), C, g, hem1=(0.004, 0.012))
    if top == 'polo':  # tucked in: the shirt ends inside the waistband, a belt shows
        rows = [(1.095, 0.146, 0.093, 0.094, 0.0, 2.6), (1.130, 0.153, 0.101, 0.100, 0.002, 2.6)] + [r for r in Bl if r[0] > 1.15]
        trunk(('belly', role), rows, g)
    elif top == 'hoodie':
        rows = [(1.000, 0.164, 0.104, 0.110, 0.0, 2.6), (1.050, 0.160, 0.102, 0.106, 0.0, 2.6)] + [r for r in Bl if r[0] > 1.07]
        trunk(('belly', role), rows, g, hem0=(0.012, 0.006))
    elif top == 'jacket':
        rows = [(1.000, 0.170, 0.106, 0.116, 0.0, 2.7)] + [r for r in Bl if r[0] > 1.02]
        trunk(('belly', role), rows, g, hem0=(0.014, 0.008))
    else: trunk(('belly', role), Bl, g, hem0=(0.012, 0.007))
    trunk(('pelvis', 'pants'), Pv, 0.004 if robber else 0.0)
    if top == 'polo' or robber:  # belt round the waistband
        rows = [(y, rx + 0.006, zf + 0.006, zb + 0.006, cz, e) for (y, rx, zf, zb, cz, e) in [interp(Pv, 1.095), interp(Pv, 1.122)]]
        trunk(('pelvis', 'belt'), rows)
        p = trunk_pt(Pv, math.pi / 2, 1.108, 0.012); boxy(('pelvis', 'buckle'), p, 0.022, 0.014, 0.004)
    # top details
    if top == 'polo':
        trunk(('chest', role), [(1.492, 0.084, 0.074, 0.082, -0.008, 2.3), (1.530, 0.066, 0.058, 0.066, -0.010, 2.2)], hem1=(0.004, 0.008))  # collar
        for y in (1.455, 1.485): boxy(('chest', 'fix'), trunk_pt(C, math.pi / 2, y, g + 0.003), 0.004, 0.004, 0.002)
        outer = [[trunk_pt(C, math.radians(a), y, g + 0.004) for a in (52, 62, 72)] for y in (1.352, 1.378)]
        inner = [[trunk_pt(C, math.radians(a), y, g - 0.002) for a in (52, 62, 72)] for y in (1.352, 1.378)]
        slab(('chest', 'tag'), outer, inner)
    if top == 'hoodie':
        # hood lying round the back of the neck, a pouch pocket, drawstrings
        pts, rad = [], []
        for a in (55, 25, -10, -50, -90, -130, -170, 155, 125):
            t = math.radians(a); back = max(0.0, -math.sin(t))
            r = 0.082 + 0.024 * back; pts.append((r * math.cos(t), 1.492 + 0.03 * back, -0.012 + r * math.sin(t))); rad.append(0.022 + 0.022 * back)
        path_loft(('chest', role), pts, rad, n=7)
        outer = [[trunk_pt(Bl, math.radians(a), y, g + 0.010) for a in (52, 66, 80, 90, 100, 114, 128)] for y in (1.075, 1.13, 1.19)]
        inner = [[trunk_pt(Bl, math.radians(a), y, g - 0.002) for a in (52, 66, 80, 90, 100, 114, 128)] for y in (1.075, 1.13, 1.19)]
        slab(('belly', role), outer, inner)
        for sx in (1, -1):
            pts = [(sx * 0.032, 1.50, 0.058), (sx * 0.035, 1.44, 0.104 + g), (sx * 0.037, 1.37, 0.124 + g)]
            path_loft(('chest', 'string'), pts, 0.0035, n=4)
    if robber:
        trunk(('chest', role), [(1.488, 0.080, 0.074, 0.082, -0.010, 2.2), (1.565, 0.070, 0.064, 0.072, -0.012, 2.2)], hem1=(0.004, 0.008))  # collar
        for front in (True, False):  # plate carrier: front and back panels, straps over the shoulders, pouches
            a0, a1 = (36, 144) if front else (216, 324)
            cols = [math.radians(a0 + (a1 - a0) * i / 6) for i in range(7)]; ys = [1.205, 1.27, 1.34, 1.40, 1.435]
            outer = [[trunk_pt(C if y > 1.25 else Bl, a, y, g + 0.02) for a in cols] for y in ys]
            inner = [[trunk_pt(C if y > 1.25 else Bl, a, y, g + 0.002) for a in cols] for y in ys]
            slab(('chest', 'vest'), outer, inner)
        for sx in (1, -1):
            pts = [(sx * 0.10, 1.425, 0.104), (sx * 0.10, 1.468, 0.07), (sx * 0.10, 1.488, 0.0), (sx * 0.10, 1.468, -0.075), (sx * 0.10, 1.425, -0.102)]
            path_loft(('chest', 'vest'), pts, (0.024, 0.008), n=4)
        for x in (-0.072, 0.0, 0.072):
            p = trunk_pt(Bl, math.pi / 2, 1.27, g + 0.02) + Vector((x, 0, 0.012 - abs(x) * 0.15))
            boxy(('chest', 'pouch'), p, 0.028, 0.038, 0.014)
            boxy(('chest', 'pouch'), p + Vector((0, 0.04, 0.002)), 0.03, 0.006, 0.0155)  # flap
    # arms (both sides), sleeves by variant
    for S, s in (('L', 1), ('R', -1)):
        j = joints(B, s); sho, elb, wri = j['SHO'], j['ELB'], j['WRI']
        up, fo = 'upper' + S, 'fore' + S
        if 'S' in sleeves:  # short sleeves: bare arm + a sleeve over the top
            limb(K(up, 'skin', vs('S')), sho, elb, UPPER, L, 0.003, sx=s)
            limb(K(fo, 'skin', vs('S')), elb, wri, FORE, L, 0.003, sx=s)
            limb(K(up, role, vs('S')), sho, elb, span(UPPER, -0.12, 0.46), L, 0.009 + g, sx=s, hem1=(0.025, 0.006))
        if 'L' in sleeves:
            gs = {'tee': 0.009, 'polo': 0.010, 'jacket': 0.017, 'hoodie': 0.018}[top]
            limb(K(up, role, vs('L')), sho, elb, UPPER, L, gs, sx=s)
            cuff = [(t, rx, zf, zb, o, f) for (t, rx, zf, zb, o, f) in span(FORE, -0.10, 0.95)]
            if top == 'hoodie':  # ribbed cuff: gathered in at the wrist
                cuff = [r for r in cuff if r[0] < 0.8] + [(0.86, 0.024, 0.028, 0.026, 0, 0), (0.95, 0.023, 0.028, 0.026, 0, 0)]
            limb(K(fo, role, vs('L')), elb, wri, cuff, L, gs * (0.8 if top == 'hoodie' else 1), sx=s, hem1=(0.03, 0.008))
        hand(B, j, s, (fo, 'hand'))
    # legs, pants by variant
    for S, s in (('L', 1), ('R', -1)):
        j = joints(B, s); hip, knee, ank = j['HIP'], j['KNEE'], j['ANKLE']
        th_, sh_, ft = 'thigh' + S, 'shin' + S, 'foot' + S
        pg = 0.02 if robber else (0.016 if top == 'hoodie' else 0.012)
        if 'P' in legs:
            limb(K(th_, 'pants', vl('P')), hip, knee, THIGH, TH, pg, sx=s)
            if top == 'hoodie':  # joggers: taper to a cuff at the ankle
                rows = [r for r in JEANS_SHIN if r[0] < 0.7] + [(0.84, 0.044, 0.046, 0.046, 0, 0), (0.94, 0.042, 0.044, 0.044, 0, 0)]
                limb(K(sh_, 'pants', vl('P')), knee, ank, rows, L, 0.0, sx=s, hem1=(0.02, 0.006))
            else:
                limb(K(sh_, 'pants', vl('P')), knee, ank, JEANS_SHIN, L, 0.012 if robber else 0.0, sx=s, hem1=(0.025, 0.007))
            if robber:  # cargo pocket on the outside of the thigh
                a, b = Vector(hip), Vector(knee); c = a + (b - a) * 0.5 + Vector((s * (0.07 * TH + pg + 0.006), 0, 0.004))
                boxy((th_, 'pants'), c, 0.012, 0.055, 0.042); boxy((th_, 'pants'), c + Vector((s * 0.001, 0.05, 0)), 0.0135, 0.008, 0.044)
        if 'H' in legs:
            limb(K(th_, 'skin', vl('H')), hip, knee, THIGH, TH, 0.002, sx=s)
            limb(K(sh_, 'skin', vl('H')), knee, ank, SHIN, L, 0.002, sx=s)
            limb(K(th_, 'pants', vl('H')), hip, knee, span(THIGH, -0.2, 0.42), TH, 0.016, sx=s, hem1=(0.03, 0.008))
        shoe(B, j, s, ft, boot=robber, shin=sh_)
    return make(name)

# ---------- objects, export ----------
FLAT, SHARP = False, 52  # styles_blend.py changes these (flat facets for the low-poly style, harder creases for comic)
def make(name):
    objs = []
    for key, (V, F) in ACC.items():
        part, role = key[0], key[1]; var = key[2] if len(key) > 2 else None
        oname = f'{part}-{role}' + (f'-{var}' if var else '')
        bm = bmesh.new(); vs = [bm.verts.new(v) for v in V]
        for f in F:
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass  # duplicate face (degenerate cap)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(oname); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(oname, me); bpy.context.scene.collection.objects.link(o)
        m = mat(ROLE_COL.get(role, 0xff00ff)); m.diffuse_color = m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
        me.materials.append(m)
        for p in me.polygons: p.use_smooth = not FLAT
        me.set_sharp_from_angle(angle=math.radians(SHARP))
        objs.append(o)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    out = os.path.join(HERE, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=False, use_selection=True, export_apply=False,
                              export_texcoords=False, export_normals=True, export_materials='EXPORT')
    print('MODEL', name, 'objects', len(objs), 'tris', tris, '->', out)
    for o in objs: o.name = o.data.name = f'{name}~{o.name}'  # Blender names are global: free them for the next model
    return objs

MODELS = [
    ('robber', dict(body='m', top='jacket', sleeves=('L',), legs=('P',), robber=True)),
    ('civ_m', dict(body='m', top='tee', hairs=('short', 'buzz', 'curly'), hats=('cap', 'beanie'))),
    ('civ_f', dict(body='f', top='tee', hairs=('long', 'pony', 'bun', 'bob', 'curly'), hats=('cap', 'beanie'))),
    ('clerk', dict(body='m', top='polo', sleeves=('S',), legs=('P',), hairs=('short', 'buzz'), hats=('cap',))),
    ('hoodie', dict(body='m', top='hoodie', sleeves=('L',), legs=('P',), hairs=('short', 'buzz', 'curly'), hats=('beanie',))),
]

if __name__ == '__main__':  # (styles_blend.py imports this file for its builders)
    reset()
    groups = [(n, build(n, **kw)) for n, kw in MODELS]

    if 'render' in sys.argv:  # a lineup for checking shapes: front, three-quarter and side
        a = sys.argv[sys.argv.index('render') + 1:]
        view, osc, ty, cx = a[0], float(a[1]), float(a[2]), float(a[3]); hide = a[4].split(',') if len(a) > 5 else []
        pick = a[5] if len(a) > 6 and a[5] != 'x' else ''  # variant overrides, e.g. L,H,long
        for i, (n, objs) in enumerate(groups):
            for o in objs:
                o.location.x = (i - 2) * 0.75
                parts = o.name.split('~')[-1].split('-')
                # show one variant set: short sleeves + long pants, first hair style, no hats
                v = parts[2] if len(parts) > 2 else None
                first_hair = next((p.name.split('~')[-1].split('-')[2] for p in objs if '~head-hair-' in p.name), None)
                want = pick.split(',') if pick else ['S', 'P']
                o.hide_render = bool(v) and not (v in want or (parts[1] == 'hair' and (v == first_hair and not any(w in want for w in ('long','pony','bun','bob','curly','short','buzz'))) or (parts[1] == 'hair' and v in want))) or (parts[1] == 'hat' and v not in want) or n in hide
        sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
        sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
        sc.display.shading.show_cavity = True
        sc.render.resolution_x, sc.render.resolution_y = 1600, 760
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
        cam.data.type = 'ORTHO'; cam.data.ortho_scale = osc
        tgt = Vector((cx, ty, 0))
        eye = tgt + {'front': Vector((0, 0.03, 6)), 'q': Vector((4.2, 0.6, 4.2)), 'side': Vector((6, 0.03, 0)), 'back': Vector((0, 0.03, -6)), 'qb': Vector((-4.2, 0.6, -4.2))}[view]
        f = (tgt - eye).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f)
        cam.matrix_world = Matrix(((r.x, u.x, -f.x, eye.x), (r.y, u.y, -f.y, eye.y), (r.z, u.z, -f.z, eye.z), (0, 0, 0, 1)))
        sc.render.filepath = os.path.join(sys.argv[-1] if sys.argv[-1].endswith('.png') else os.path.join(HERE, 'lineup.png'))
        bpy.ops.render.render(write_still=True)
        print('RENDER', sc.render.filepath)
