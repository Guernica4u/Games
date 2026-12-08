# Shared helpers for the model scripts (car_blend.py). Models are built straight in the game's frame
# (x left, y up, z forward, metres) and exported without the Y-up conversion. One material = one colour per object.
import bpy, bmesh, math
from mathutils import Vector, Matrix

def reset():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)

def lin(h):  # sRGB hex -> linear RGBA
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

def box_m(bm, size, m):  # add a box (centred, then transformed by m) into bm
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r['verts']: v.co = m @ Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))

def box(name, h, size, center, rx=0.0, bevel=0.01, seg=3):
    bm = bmesh.new(); box_m(bm, size, Matrix.Translation(center) @ Matrix.Rotation(rx, 4, 'X'))
    return obj(name, bm, h, bevel, seg)

def bar(name, h, a, b, w, d, bevel=0.01):  # box from point a to b, w across x-ish, d thick
    a, b = Vector(a), Vector(b); L = (b - a).length
    m = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Y', 'Z').to_matrix().to_4x4()
    bm = bmesh.new(); box_m(bm, (w, L, d), m); return obj(name, bm, h, bevel)

def cyl_x(name, h, r, w, center=(0, 0, 0), seg=24, bevel=0.01):  # cylinder along x
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=w,
                          matrix=Matrix.Translation(center) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    return obj(name, bm, h, bevel, 2)

def loft(name, h, rings, bevel, seg=3):  # rings of 3D points, same count each, capped at both ends
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rings]; n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(vs[0]); bm.faces.new(list(reversed(vs[-1])))
    return obj(name, bm, h, bevel, seg)

def cut(target, cutter):
    m = target.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cutter; m.solver = 'EXACT'

def finish(out, angle=30, crisp=None):
    """Bevel every edge sharper than `angle` (hardened normals), apply all modifiers, drop cutters, export.
    crisp = (max width, max width for gloves): a thin single chamfer instead of round edges, so parts read machined."""
    for o in bpy.data.objects:
        if o in CUTTERS or o.name not in BEVEL: continue
        w, seg = BEVEL[o.name]
        if crisp: w, seg = (min(w, crisp[1]), min(seg, 2)) if o.name.startswith('glove') else (min(w, crisp[0]), 1)
        if w <= 0: continue
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = w; b.segments = seg
        b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.harden_normals = True
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    for o in [o for o in bpy.data.objects if o not in CUTTERS]:
        if not o.modifiers: continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)
    for c in CUTTERS: bpy.data.objects.remove(c)
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects}
    print('MODEL tris', sum(tris.values()), tris)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=False, export_apply=False,
                              export_texcoords=False, export_normals=True, export_materials='EXPORT')
    print('MODEL wrote', out)
