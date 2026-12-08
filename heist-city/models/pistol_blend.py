# Builds the game's pistol and exports models/pistol.glb.
#   blender -b --factory-startup --python models/pistol_blend.py
# Traced from refs/pistol-reference.jpg (a compact polymer striker pistol, side view). Modelled straight in the game's gun space
# (x = gun's left, y up, z forward, metres, origin at the grip) and exported without the Y-up conversion, so coordinates land in
# three.js unchanged. The eye line (front sight top, y 0.0935) and grip position match the game's hands and ADS offsets.
# Objects named slide_* move with the slide when firing; mag_* is the magazine; frame_* stay put. One material (= one colour) per object.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pistol.glb')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)

SL, FR, DK, MT, WH = 0x1b1c1f, 0x2a2b2f, 0x141416, 0x80848c, 0xf2f2f2  # matte black slide over a black-grey polymer frame
ST = 0x202124  # the grip's stippled panels: a shade off the frame, faked with flat inset plates

def lin(h):  # sRGB hex -> linear RGBA (glTF stores linear colour)
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (f((h >> 16 & 255) / 255), f((h >> 8 & 255) / 255), f((h & 255) / 255), 1.0)

MATS = {}
def mat(h):
    if h not in MATS:
        m = MATS[h] = bpy.data.materials.new(f'c{h:06x}')
        if m.node_tree is None: m.use_nodes = True
        nt = m.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None:
            out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
            bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(bsdf.outputs[0], out.inputs[0])
        bsdf.inputs['Base Color'].default_value = lin(h)
    return MATS[h]

BEVEL, CUTTERS = {}, []
def obj(name, bm, h, bevel, seg=3):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if h is None: CUTTERS.append(o); return o
    me.materials.append(mat(h))
    for p in me.polygons: p.use_smooth = True
    BEVEL[o.name] = (bevel, seg)
    return o

def box(name, h, size, center, rx=0.0, bevel=0.0012, seg=3):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(rx, 4, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return obj(name, bm, h, bevel, seg)

def cyl(name, h, r, z0, z1, x=0.0, y=0.0, seg=20, bevel=0.0006):  # along z (forward)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=z1 - z0)
    bmesh.ops.translate(bm, vec=Vector((x, y, (z0 + z1) / 2)), verts=bm.verts)
    return obj(name, bm, h, bevel, 2)

def loft(name, h, rings, bevel, seg=3):  # rings of 3D points, same count each, capped at both ends
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rings]; n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(vs[0]); bm.faces.new(list(reversed(vs[-1])))
    return obj(name, bm, h, bevel, seg)

def cut(target, cutter):
    m = target.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cutter; m.solver = 'EXACT'

def boxes(name, h, items, bevel=0.0007):  # several boxes in one object: items are (size, center, rx[, ry])
    bm = bmesh.new()
    for size, c, rx, *ry in items:
        m = Matrix.Translation(c) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry[0] if ry else 0.0, 4, 'Y')
        for v in bmesh.ops.create_cube(bm, size=1.0)['verts']: v.co = m @ Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    return obj(name, bm, h, bevel)

def prism(name, h, zy, hw, bevel=0.001):  # side-view outline (z, y) extruded across x
    return loft(name, h, [[(x, y, z) for z, y in zy] for x in (-hw, hw)], bevel)

def inset(pts, d):  # 2D polygon pulled in by d (rounds the grip's straps)
    n = len(pts); s = 1 if sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n)) > 0 else -1
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        out.append(tuple(p1 + s * (Vector((-e1.y, e1.x)) + Vector((-e2.y, e2.x))).normalized() * d))
    return out

# ---------- traced from refs/pistol-reference.jpg: a side view, muzzle to the left, 1 px = 0.2 mm ----------
# P(px, py) turns an image pixel into gun space (z, y). Anchored so the front sight's top is the eye line (y 0.0935)
# and the grip sits where the old one did (the hands, holster and ADS offsets in index.html assume it).
SC = 0.0002
def P(px, py): return (-0.012 + (816 - px) * SC, 0.0935 - (py - 14) * SC)
def PL(pts): return [P(*p) for p in pts]
SL, FR, DK, MT, WH, ST = 0x1c1d20, 0x27282c, 0x141416, 0x6d7078, 0xf2f2f2, 0x2e2f34
PLATE = 0x3a3c42

def prism_x(name, h, zy, x0, x1, bevel=0.0006):  # side outline (z, y) extruded from x0 to x1 (one side only)
    return loft(name, h, [[(x, y, z) for z, y in zy] for x in (x0, x1)], bevel)

def pin(name, h, r, px, py, hw):  # a cross pin through the frame (along x), its heads just proud of both sides
    z, y = P(px, py); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=r, radius2=r, depth=2 * hw)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector((0, y, z)), verts=bm.verts)
    return obj(name, bm, h, 0.0003)

# ---------- slide: flat sides, chamfered top, Gen5-style bevelled nose, front and rear serrations ----------
YT, YB, HW, CH = P(0, 33)[1], P(0, 148)[1], 0.0115, 0.0014  # slim and boxy (flush with the frame)
ZR, ZF = P(949, 0)[0], P(23, 0)[0]
def sprof(hw, top, bot, ch): return [(hw, bot), (hw, top - ch), (hw - ch, top), (-hw + ch, top), (-hw, top - ch), (-hw, bot)]
slide = loft('slide_body', SL, [[(x, y, z) for x, y in p] for z, p in [
    (ZR, sprof(HW - 0.0010, YT - 0.0012, YB, CH)),                       # back face, edges eased
    (ZR + 0.0012, sprof(HW, YT, YB, CH)),
    (P(60, 0)[0], sprof(HW, YT, YB, CH)),
    (P(36, 0)[0], sprof(HW - 0.0014, YT - 0.0006, YB, CH + 0.0006)),     # the nose bevel starts
    (ZF, sprof(0.0084, P(0, 51)[1], P(0, 125)[1], 0.0014))]], 0.0006)
# serrations: 7 front, 7 rear, straight up the sides to just under the top chamfer. Each groove skewed (sawtooth) so one wall faces
# out and catches the light.
SERR = [109, 136, 163, 190, 217, 244, 271, 731, 758, 785, 811, 838, 864, 891]
YS = P(0, 46)[1]
cut(slide, boxes('cut_serr', None, [((0.0022, YS - YB + 0.002, 0.0017), (s * HW, (YS + YB - 0.002) / 2, P(px, 0)[0]), 0.0, s * 0.55)
                                    for s in (1, -1) for px in SERR]))
# ejection port, top right; the barrel hood shows in it
cut(slide, box('cut_port', None, (0.0168, 0.015, 0.0296), (-0.00685, P(0, 98)[1] + 0.0075, (P(718, 0)[0] + P(570, 0)[0]) / 2)))
box('slide_hood', MT, (0.0118, 0.0132, 0.0292), (-0.0031, YT - 0.0071, (P(718, 0)[0] + P(570, 0)[0]) / 2), bevel=0.0008)
# extractor on the right side behind the port, with its loaded-chamber bump
box('slide_extractor', SL, (0.0009, 0.0052, 0.017), (-HW - 0.0002, P(0, 72)[1], P(748, 0)[0]), bevel=0.0003)
box('slide_lci', DK, (0.0008, 0.0016, 0.0042), (-HW - 0.0008, P(0, 66)[1], P(735, 0)[0]), bevel=0.0002)
# muzzle: the barrel's crown sits just inside the slide's face
YBORE = P(0, 80)[1]
cut(slide, cyl('cut_muzzle', None, 0.0058, ZF - 0.004, ZF + 0.002, y=YBORE))
cyl('slide_barrel', MT, 0.0057, ZF - 0.02, ZF - 0.0009, y=YBORE)
cyl('slide_bore', DK, 0.0045, ZF - 0.0012, ZF - 0.0008, y=YBORE, bevel=0.0)

# sights: front post with a big white dot facing you; the rear sight a wide block with a U notch outlined in white. The notch bottom
# and the front post's top are both on the eye line.
prism('slide_front_sight', DK, PL([(48, 36), (66, 8), (88, 8), (88, 36)]), 0.0019, 0.0004)
ZFS = P(88, 0)[0]
cyl('slide_front_dot', WH, 0.0012, ZFS - 0.0004, ZFS + 0.0001, y=P(0, 20)[1], seg=12, bevel=0.0)
# rear sight: the earlier steel block (as before the remake), a notch with two white dots either side and anti-glare grooves on its back
# face, raised with this slide's taller top so the front post still shows in the notch
ZRS = ZR + 0.0075
rear = box('slide_rear_sight', MT, (0.0125, 0.0063, 0.009), (0, YT + 0.00215, ZRS), bevel=0.0007)
cut(rear, box('cut_notch', None, (0.0052, 0.01, 0.014), (0, YT + 0.0065, ZRS)))
cut(rear, boxes('cut_rear_serr', None, [((0.02, 0.0005, 0.0012), (0, YT + 0.0001 + i * 0.0011, ZRS - 0.0045), 0.0) for i in range(4)]))
for s_ in (1, -1): cyl(f'slide_rear_dot{"L" if s_ > 0 else "R"}', WH, 0.0010, ZRS - 0.0049, ZRS - 0.0043, x=s_ * 0.0045, y=YT + 0.0031, seg=12, bevel=0.0)

# the back of the slide, the face you look at down the sights: plain, with a few light ridges up top
boxes('slide_back_serr', 0x303237, [((0.02, 0.0007, 0.0008), (0, YT - 0.0032 - i * 0.0016, ZR - 0.0003), 0.0) for i in range(3)], 0.0002)

# ---------- frame: dust cover with a rail groove, squared trigger guard, 22 degree grip with a beavertail, flared magwell ----------
frame = prism('frame_upper', FR, PL([(33, 151), (950, 151), (960, 167), (961, 177), (953, 185), (916, 192), (901, 200), (888, 212), (877, 230),
                                     (876, 245), (600, 262), (592, 284), (578, 280), (548, 268), (505, 241), (418, 232), (303, 230), (111, 227),
                                     (107, 216), (81, 216), (75, 224), (44, 223), (41, 211), (35, 210), (33, 205)]), 0.0116, 0.0012)
zg0, zg1 = P(240, 0)[0], P(46, 0)[0]   # the rail's groove along each side of the dust cover
cut(frame, boxes('cut_railgroove', None, [((0.0024, 0.002, zg1 - zg0), (s * 0.0116, P(0, 196)[1], (zg0 + zg1) / 2), 0.0) for s in (1, -1)]))
cut(frame, box('cut_stoprelief', None, (0.003, 0.0034, 0.0186), (0.0116, P(0, 185)[1], P(669, 0)[0])))  # under the slide stop

OPEN = PL([(418, 233), (505, 242), (548, 268), (578, 280), (586, 305), (584, 320), (573, 341), (555, 356), (532, 363), (419, 362), (404, 360),
           (389, 353), (377, 341), (369, 324), (367, 312), (368, 272), (374, 257), (387, 243), (400, 236)])
guard = prism('frame_guard', FR, PL([(300, 229), (322, 242), (330, 250), (339, 264), (341, 272), (342, 314), (340, 335), (329, 376), (330, 381),
                                     (336, 384), (527, 387), (564, 379), (589, 365), (602, 366), (613, 370), (625, 382), (640, 330), (600, 250),
                                     (420, 232)]), 0.0058, 0.0012)
cut(guard, prism('cut_open', None, OPEN, 0.03))
HG = 0.0145
GRIP_ZY = PL([(592, 250), (876, 242), (871, 255), (873, 287), (884, 317), (990, 531), (998, 564), (999, 588), (989, 599), (969, 612), (960, 622),
              (932, 629), (716, 646), (711, 639), (711, 614), (650, 446), (631, 388), (613, 370), (600, 366), (592, 330)])
gin = inset(GRIP_ZY, 0.0024)  # outer rings pulled in: rounded front and back straps
grip = loft('frame_grip', FR, [[(x, y, z) for z, y in (gin if abs(x) > HG - 0.001 else GRIP_ZY)] for x in (-HG, -HG + 0.002, HG - 0.002, HG)], 0.008)
cut(grip, prism('cut_open2', None, OPEN, 0.03))

# controls: takedown lever (both sides, slanted, ribbed), slide stop (left), magazine release (left), pins
prism('frame_takedown', DK, PL([(437, 160), (468, 158), (494, 212), (463, 214)]), 0.0122, 0.0004)
for a in (446, 457, 468): prism(f'frame_takedown_rib{a}', DK, PL([(a, 164), (a + 4, 164), (a + 27, 210), (a + 23, 210)]), 0.0126, 0.0002)
prism_x('frame_slide_stop', DK, PL([(640, 152), (704, 152), (704, 158), (692, 170), (657, 174), (642, 166)]), 0.0110, 0.0128)
for a in (668, 678, 688): prism_x(f'frame_stop_rib{a}', DK, PL([(a, 153), (a + 3, 153), (a + 3, 168), (a, 168)]), 0.0127, 0.0132, 0.0002)
prism_x('frame_mag_release', DK, PL([(632, 300), (692, 298), (694, 356), (634, 358)]), 0.0138, 0.0153)
for i in range(4):
    yy = 312 + i * 11
    prism_x(f'frame_release_rib{i}', DK, PL([(636, yy), (690, yy - 1), (690, yy + 3), (636, yy + 4)]), 0.0152, 0.0157, 0.0002)
pin('frame_trigger_pin', PLATE, 0.0012, 515, 207, 0.0119)
pin('frame_rear_pin', PLATE, 0.0012, 850, 290, 0.0148)

# trigger, with the safety blade standing proud of its face
prism('frame_trigger', DK, PL([(503, 243), (505, 269), (501, 292), (462, 333), (462, 342), (468, 347), (473, 347), (471, 353), (474, 356), (482, 356),
                               (496, 350), (514, 338), (536, 314), (542, 311), (543, 302), (548, 270), (530, 245)]), 0.0028, 0.0012)
prism('frame_trigger_blade', DK, PL([(506, 272), (510, 273), (504, 297), (468, 335), (463, 334), (500, 294)]), 0.0007, 0.0003)

# ---------- the grip's own frame: up its axis (raked 22 deg, like the back strap), origin where the hands were fitted ----------
RAKE = 0.389  # the grip axis, between the back strap (26 deg) and the front strap (18 deg); GRIP below was solved for this
GRIP = Matrix.Translation((0, -0.00476, -0.01249)) @ Matrix.Rotation(RAKE, 4, 'X')
UP, FWD = (math.sin(RAKE), math.cos(RAKE)), (math.cos(RAKE), -math.sin(RAKE))  # in (z, y)

# stippling on both grip panels: a grid of little pyramids along the grip's axis, leaving a smooth oval for a badge
def inside(pt, poly):
    z, y = pt; c = False
    for (z1, y1), (z2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and z < z1 + (y - y1) * (z2 - z1) / (y2 - y1): c = not c
    return c
STIP = PL([(700, 365), (872, 362), (962, 555), (955, 598), (745, 620), (722, 565)])
OVAL_C, OVAL_R = P(862, 517), (32 * SC, 26 * SC)
bm = bmesh.new(); PITCH, HALF, TALL = 0.0021, 0.00065, 0.00055
v = -0.04
while v < 0.03:
    u = -0.03
    while u < 0.035:
        z, y = -0.01249 + v * UP[0] + u * FWD[0], -0.00476 + v * UP[1] + u * FWD[1]
        if inside((z, y), STIP) and ((z - OVAL_C[0]) / OVAL_R[0]) ** 2 + ((y - OVAL_C[1]) / OVAL_R[1]) ** 2 > 1:
            for s in (1, -1):
                base = [bm.verts.new((s * (HG - 0.0001), y + a * UP[1] * HALF + b * FWD[1] * HALF, z + a * UP[0] * HALF + b * FWD[0] * HALF))
                        for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
                tip = bm.verts.new((s * (HG + TALL), y, z))
                for i in range(4): bm.faces.new((base[i], base[(i + 1) % 4], tip))
                bm.faces.new(base[::-1])
        u += PITCH
    v += PITCH
obj('frame_stipple', bm, ST, 0)

# the magazine (mag_*): drops out along the grip on a reload. Body hidden inside the grip, base plate showing under it.
def gbox(name, h, size, c, bevel):
    o = box(name, h, size, c, bevel=bevel); o.data.transform(GRIP); return o
gbox('mag_body', DK, (0.0205, 0.074, 0.03), (0, 0.012, 0.004), 0.002)
gbox('mag_round', 0xb8933e, (0.008, 0.006, 0.016), (0, 0.0475, 0.008), 0.002)  # top round, brass
prism('mag_base', DK, PL([(716, 646), (714, 663), (726, 672), (865, 672), (945, 663), (949, 650), (940, 633), (932, 629)]), 0.0146, 0.0018)

# ---------- gloved hands holding it (gloveR_* / gloveL_*; the game colours them with the player's gloves) ----------
# Mitten-style: the fingers are one smooth wrap round the grip, plus a trigger finger. Built in the grip's own frame (x left, y up the
# grip, z to its front), refitted to this shorter grip: the rings are squeezed up so the pinky curls under the magazine.
GLV = 0x101012

def mitten(name, prof, rings, top, k, bevel=0.0055):  # rings: (y, front thickness, palm thickness, fingertip x) up the grip
    o = loft(name, GLV, [[(x, top + (y - top) * k, z) for x, z in prof(tf, tp, tip)] for y, tf, tp, tip in rings], bevel, 4)
    o.data.transform(GRIP); return o

def right_prof(tf, tp, tip):  # C round the right panel, back and front; fingertips end on the left side
    zf, xr = 0.026 + tf, -0.0145 - tp
    return [(tip, 0.0285), (tip - 0.002, zf), (-0.018, zf), (xr + 0.003, zf - 0.006), (xr, zf - 0.016), (xr, -0.014), (xr + 0.002, -0.026),
            (xr + 0.0065, -0.034), (xr + 0.013, -0.0385), (-0.006, -0.0395), (0.0015, -0.037), (0.006, -0.032), (0.0065, -0.028),
            (-0.0145, -0.026), (-0.0145, 0.026), (tip, 0.026)]  # the back of the hand rounded off: it's what you see down the sights

def left_prof(tf, tp, tip):  # palm on the left panel, fingers over the right hand's, tips on the right side
    zf, xl = 0.044 + tf, 0.0145 + tp
    return [(tip, 0.046), (tip + 0.004, zf), (0.022, zf), (xl - 0.003, zf - 0.006), (xl, zf - 0.016), (xl, -0.006), (xl - 0.002, -0.016),
            (xl - 0.0055, -0.0225), (xl - 0.010, -0.0255), (0.0145, -0.021), (0.0145, 0.026), (0.0135, 0.044), (tip + 0.004, 0.044)]

def capsule(name, a, b, r):
    a, b = Vector(a), Vector(b); L = (b - a).length
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r)
    for v in bm.verts: v.co.z += L / 2 if v.co.z > 1e-6 else -L / 2 if v.co.z < -1e-6 else 0
    m = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return obj(name, bm, GLV, 0)

mitten('gloveR_hand', right_prof, [(-0.046, 0.008, 0.011, -0.004), (-0.036, 0.013, 0.015, 0.004), (-0.026, 0.0145, 0.016, 0.006),
                                   (-0.015, 0.012, 0.0165, 0.007), (-0.004, 0.0165, 0.017, 0.012), (0.008, 0.0125, 0.0175, 0.011),
                                   (0.021, 0.017, 0.0175, 0.013), (0.033, 0.014, 0.017, 0.012), (0.041, 0.009, 0.014, 0.009), (0.046, 0.004, 0.008, 0.004)], 0.041, 0.862)
capsule('gloveR_index', (-0.0215, 0.047, -0.008), (-0.0195, 0.0525, 0.016), 0.0078)  # along the frame above the guard, off the trigger
capsule('gloveR_index2', (-0.0195, 0.0525, 0.016), (-0.0182, 0.0525, 0.040), 0.0068)
# thumbs forward on the gun's left side: the right one high on the frame under the slide, the left one under it by the guard
capsule('gloveR_thumb', (0.0225, 0.040, -0.024), (0.0215, 0.0505, 0.004), 0.0085)
capsule('gloveR_thumb2', (0.0215, 0.0505, 0.004), (0.0202, 0.0535, 0.027), 0.0072)
capsule('gloveL_thumb', (0.027, 0.026, -0.006), (0.0215, 0.037, 0.02), 0.0085)
capsule('gloveL_thumb2', (0.0215, 0.037, 0.02), (0.0172, 0.0405, 0.044), 0.0072)
mitten('gloveL_hand', left_prof, [(-0.062, 0.008, 0.012, -0.012), (-0.052, 0.0135, 0.016, -0.018), (-0.041, 0.011, 0.017, -0.02),
                                  (-0.03, 0.015, 0.018, -0.024), (-0.018, 0.0115, 0.0185, -0.024), (-0.007, 0.016, 0.0185, -0.027),
                                  (0.005, 0.012, 0.0185, -0.026), (0.016, 0.0155, 0.018, -0.025), (0.027, 0.009, 0.014, -0.02), (0.032, 0.004, 0.008, -0.012)], 0.027, 0.775)

# ---------- bevel every edge sharper than 30 deg (hardened normals: flat faces stay flat), apply, export ----------
for o in bpy.data.objects:
    if o in CUTTERS or o.name not in BEVEL: continue
    w, seg = BEVEL[o.name]
    # crisp: a thin single chamfer on machined parts (round 3-segment edges read soft and toy-like); gloves stay soft
    w, seg = (min(w, 0.0018), min(seg, 2)) if o.name.startswith('glove') else (min(w, 0.0007), 1)
    if w <= 0: continue
    b = o.modifiers.new('bevel', 'BEVEL'); b.width = w; b.segments = seg
    b.limit_method = 'ANGLE'; b.angle_limit = math.radians(30); b.harden_normals = True
    o.modifiers.move(len(o.modifiers) - 1, 0)  # bevel before the cuts: grooves, port and slots stay sharp and cheap
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
for o in [o for o in bpy.data.objects if o not in CUTTERS]:
    if not o.modifiers: continue
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)
for c in CUTTERS: bpy.data.objects.remove(c)

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects}
print('PISTOL tris', sum(tris.values()), tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=False, export_apply=False,
                          export_texcoords=False, export_normals=True, export_materials='EXPORT')
print('PISTOL wrote', OUT)
