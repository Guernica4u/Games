# Builds the game's pump shotgun and exports models/shotgun.glb.
#   blender -b --factory-startup --python models/shotgun_blend.py
# Gun space like the pistol: x = the gun's left, y up, z forward (metres), bore at y 0.07, sights on y 0.09.
# Objects: frame_* stay put · pump_* slide back and forward with the pump · gloveR_* the right hand on the grip ·
# gloveL_* the left hand on the pump (the game parents it to the pump). One colour per object.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from blend_lib import reset, obj, box, loft, finish

BLK, GRY, DK, RUB, BRASS, GLV = 0x1d1e21, 0x3a3c41, 0x0b0b0c, 0x161616, 0xb89a4a, 0x101012
BBL, STK, PMP = 0x2a2c30, 0x202124, 0x18181a  # matte grey-black barrel and tube, black synthetic stock and forend
reset()

def cylz(name, h, r, z0, z1, x=0.0, y=0.0, seg=16, bevel=0.0008):  # cylinder along z
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=z1 - z0)
    bmesh.ops.translate(bm, vec=Vector((x, y, (z0 + z1) / 2)), verts=bm.verts)
    return obj(name, bm, h, bevel, 2)

def rrect(hw, y0, y1, r, n=3):  # rounded rectangle section (x, y), counter-clockwise
    pts = []
    for cx, cy, a0 in ((hw - r, y1 - r, 0), (-hw + r, y1 - r, 90), (-hw + r, y0 + r, 180), (hw - r, y0 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def zloft(name, h, secs, bevel=0.0, seg=2):  # sections [(z, [(x, y)...])], lofted along z
    return loft(name, h, [[(x, y, z) for x, y in p] for z, p in secs], bevel, seg)

def path(name, h, pts, w, t, bevel=0.0):  # a flat bar (w across x, t thick) along a polyline in the y-z plane
    pts = [Vector(p) for p in pts]; rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); n = Vector((1, 0, 0)).cross(d).normalized()
        rings.append([p + Vector((sx * w / 2, 0, 0)) + n * (sy * t / 2) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
    return loft(name, h, rings, bevel, 2)

# ---------- receiver: flat sides, top sloping down into the stock at the back, port on the right, loading port underneath ----------
rec = lambda hw, top: [(hw, 0.004), (hw, top - 0.016), (hw - 0.006, top), (-hw + 0.006, top), (-hw, top - 0.016), (-hw, 0.004)]
zloft('frame_receiver', BLK, [(-0.072, rec(0.0205, 0.074)), (-0.05, rec(0.0215, 0.088)), (0.112, rec(0.0215, 0.088)), (0.126, rec(0.019, 0.086))], 0.0012, 2)
box('frame_port', DK, (0.0016, 0.03, 0.07), (-0.0213, 0.059, 0.03), bevel=0.0004)       # ejection port, right side
box('frame_bolt', GRY, (0.0012, 0.018, 0.05), (-0.0218, 0.062, 0.03), bevel=0.0003)      # bolt face showing in it
box('frame_lport', DK, (0.03, 0.003, 0.085), (0, 0.0035, 0.045), bevel=0.0005)           # loading port
# round trigger guard: half an ellipse under the receiver, its back end meeting the front of the grip
path('frame_guard', BLK, [(0, 0.004 - 0.031 * math.sin(math.radians(a)), 0.014 + 0.037 * math.cos(math.radians(a))) for a in range(0, 181, 15)],
     0.010, 0.0042, 0.0008)
box('frame_trigger', GRY, (0.0055, 0.022, 0.006), (0, -0.01, 0.014), rx=0.28, bevel=0.0012)

# ---------- plain barrel with a bead, magazine tube ending in a cap with a sling stud, a lug tying them ----------
MUZ = 0.58  # 15% shorter than before (was 0.70)
cylz('frame_barrel', BBL, 0.0125, 0.12, MUZ, y=0.07, seg=18)
cylz('frame_bore', DK, 0.0092, MUZ - 0.0005, MUZ + 0.0005, y=0.07, seg=14, bevel=0.0)
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.0023, radius2=0.0023, depth=0.008)
bmesh.ops.transform(bm, matrix=Matrix.Translation((0, 0.086, MUZ - 0.009)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), verts=bm.verts)
obj('frame_bead', bm, BRASS, 0.0, 2)  # top on the sight line, y 0.09
cylz('frame_mag', BBL, 0.0118, 0.12, 0.535, y=0.033, seg=16)
cylz('frame_cap', BLK, 0.013, 0.535, 0.555, y=0.033, seg=16, bevel=0.0015)
cylz('frame_stud', GRY, 0.004, 0.555, 0.565, y=0.033, seg=8, bevel=0.0)
box('frame_lug', BBL, (0.012, 0.016, 0.016), (0, 0.051, 0.526), bevel=0.001)

# ---------- one-piece black synthetic stock: pistol-grip wrist (the grip, raked back) flowing into the butt ----------
sp = lambda v, e: math.copysign(abs(v) ** e, v)
GA = [math.tau * k / 16 for k in range(16)]  # round the grip: 0 = left side (+x), 90 = front, 180 = right side, 270 = back
def grip_sec(t, th=lambda a: 0.0):  # ring down the grip (t 0 = top, 1 = bottom), pushed out by th(angle)
    y = 0.012 - 0.095 * t; zc = -0.046 - 0.05 * t;  # short, raked wrist (was 120 mm long)
    d = 0.024 + 0.004 * math.sin(math.pi * min(1, t * 1.1)); hw = 0.0142 + 0.0018 * math.sin(math.pi * t)
    return [((hw + th(a)) * sp(math.cos(a), 0.6), y, zc + (d + th(a)) * sp(math.sin(a), 0.85)) for a in GA]
loft('frame_grip', STK, [grip_sec(t) for t in (0.0, 0.25, 0.5, 0.75, 0.94, 1.0)], 0.0, 2)
# butt behind the grip: the bottom line runs from the grip's heel straight back to the toe, the comb drops a little
stock = [(-0.066, 0.072, 0.004, 0.0205), (-0.09, 0.066, -0.035, 0.0175), (-0.118, 0.063, -0.076, 0.016), (-0.2, 0.058, -0.083, 0.0185),
         (-0.3, 0.053, -0.09, 0.0205), (-0.37, 0.05, -0.095, 0.021)]
zloft('frame_stock', STK, [(z, rrect(hw, y0, y1, 0.009, 2)) for z, y1, y0, hw in stock], 0.0)
# ribbed rubber recoil pad
zloft('frame_pad', RUB, [(z, rrect(0.0222 - g, -0.0965 + g, 0.0515 - g, 0.01, 2)) for z, g in
                         ((-0.37, 0.0), (-0.375, 0.0), (-0.378, 0.0022), (-0.381, 0.0), (-0.384, 0.0022), (-0.387, 0.0), (-0.395, 0.0))], 0.0015)

# ---------- the pump: round black forend with 8 grooves, action bars into the receiver ----------
secs = [(0.21, rrect(0.0195, 0.01, 0.049, 0.01, 2)), (0.216, rrect(0.0235, 0.006, 0.053, 0.012, 2))]
for i in range(17):  # V grooves: rings alternate full / pulled in
    g = 0.003 if i % 2 else 0.0
    secs.append((0.236 + 0.0072 * i, rrect(0.0235 - g, 0.006 + g, 0.053 - g, 0.012, 2)))
secs += [(0.369, rrect(0.0235, 0.006, 0.053, 0.012, 2)), (0.375, rrect(0.0195, 0.01, 0.049, 0.01, 2))]
zloft('pump_forend', PMP, secs, 0.0)
for s in (1, -1): box(f'pump_bar{"L" if s > 0 else "R"}', GRY, (0.003, 0.006, 0.11), (s * 0.0125, 0.027, 0.16), bevel=0.0005)

# ---------- gloved hands ----------
def r_th(k, ridge):  # glove thickness round the grip; ridge = this ring is across a finger
    return lambda a: 0.0125 - 0.0075 * math.cos(a) + 0.0025 * math.sin(a) + ridge * max(0.0, math.sin(a)) ** 2 * (1 - 0.6 * max(0.0, math.cos(a))) - 0.002 * k
rings = [grip_sec(t, r_th(k, rid)) for t, rid, k in ((0.03, 0.0, 1.5), (0.1, 0.004, 0.4), (0.2, 0.0, 0), (0.31, 0.005, 0), (0.42, 0.0, 0),
                                                     (0.52, 0.005, 0), (0.62, 0.0, 0), (0.71, 0.004, 0.2), (0.79, 0.0, 1.2))]
loft('gloveR_fist', GLV, rings, 0.003, 3)  # middle, ring and little finger round the front; index on the trigger, thumb on the left
def finger(name, pts, r):
    pts = [Vector(p) for p in pts]; rr = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.8 else Vector((1, 0, 0))).normalized(); v = d.cross(u)
        rr.append([p + u * (r[i] * math.cos(math.tau * k / 8)) + v * (r[i] * math.sin(math.tau * k / 8)) for k in range(8)])
    return loft(name, GLV, rr, 0.0, 2)
finger('gloveR_thumb', [(0.012, 0.004, -0.07), (0.022, 0.0, -0.05), (0.024, -0.004, -0.028), (0.02, -0.006, -0.012)], [0.011, 0.0105, 0.0095, 0.008])
finger('gloveR_index', [(-0.004, -0.012, -0.03), (-0.002, -0.006, -0.006), (0.0, -0.008, 0.012), (0.0, -0.016, 0.022)], [0.0095, 0.009, 0.0085, 0.0075])
# left hand: cups the forend from underneath, fingers up the right side, thumb along the left
def fsurf(a, off):  # point on the forend's section at angle a (0 = its left side, -90 = underneath, -180 = right), pushed out by off
    return ((0.0235 + off) * sp(math.cos(a), 0.6), 0.0295 + (0.0235 + off) * sp(math.sin(a), 0.6))
PA = [math.radians(22 - 140 * k / 10) for k in range(11)]
def palm(z, k):
    o = [fsurf(a, 0.0125 - 0.004 * k + 0.004 * max(0.0, -math.sin(a))) for a in PA]; i = [fsurf(a, 0.0012) for a in PA]
    return [(x, y, z) for x, y in o] + [(x, y, z) for x, y in i[::-1]]
loft('gloveL_palm', GLV, [palm(z, k) for z, k in ((0.243, 1), (0.249, 0.25), (0.285, 0), (0.322, 0.25), (0.328, 1))], 0.003, 3)
for z, r in ((0.253, 0.0074), (0.2725, 0.0084), (0.2935, 0.0088), (0.3145, 0.0083)):  # little finger at the back, index at the front
    finger(f'gloveL_f{round(z * 1e4)}', [(*fsurf(math.radians(a), r * 0.85), z) for a in (-95, -125, -155, -180, -198, -207)],
           [r, r, r * 0.96, r * 0.9, r * 0.75, r * 0.4])
finger('gloveL_thumb', [(0.028, 0.03, 0.25), (0.03, 0.036, 0.275), (0.029, 0.04, 0.3), (0.026, 0.043, 0.318)], [0.011, 0.0105, 0.0095, 0.0075])

finish(os.path.join(HERE, 'shotgun.glb'), angle=35, crisp=(0.0007, 0.0018))

if 'render' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    for m in bpy.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b: m.diffuse_color = b.inputs['Base Color'].default_value
    sc.render.resolution_x, sc.render.resolution_y = 1400, 700
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.3
    view = sys.argv[sys.argv.index('render') + 1]
    tgt = Vector((0, 0.0, 0.13)); eye = tgt + {'right': Vector((-3, 0.0, 0)), 'left': Vector((3, 0.2, 0)), 'q': Vector((-2, 1.2, 1.5)), 'under': Vector((-1.5, -2, 0.6))}[view]
    f = (tgt - eye).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f)
    cam.matrix_world = Matrix(((r.x, u.x, -f.x, eye.x), (r.y, u.y, -f.y, eye.y), (r.z, u.z, -f.z, eye.z), (0, 0, 0, 1)))
    sc.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
