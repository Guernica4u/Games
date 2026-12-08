# Three more art styles for the people, built with the same lofting code as people_blend.py (same skeleton, same
# part-role-variant object names, so the game dresses them the same way). Pick one in the game's Settings.
#   lowpoly  faceted: few sides per limb, few rings, flat shading; slightly bigger head and hands
#   cartoon  big head, big hands and feet, thinner limbs, broad shoulders, big eyes with pupils; smooth
#   comic    heroic: wide shoulders, narrow waist, square jaw, boxy forms; the game adds cel shading and ink outlines
# Each style writes <style>_robber.glb (the player), <style>_m.glb and <style>_f.glb.
#   blender -b --factory-startup --python models/styles_blend.py [-- lowpoly|cartoon|comic ...] [render out.png]
import bpy, math, os, sys, copy
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import people_blend as pb

ORIG = {k: copy.deepcopy(getattr(pb, k)) for k in ('CHEST', 'BELLY', 'PELVIS', 'HEAD', 'A16')}
FN = {k: getattr(pb, k) for k in ('ring_h', 'ring_l', 'path_loft', 'trunk', 'limb', 'face', 'make')}
pb.ROLE_COL['eyew'] = 0xf4f2ec  # eye whites (the cartoon eyes)

def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def thin(rows, keep_every=2):  # drop rows (keep the ends): fewer rings, bigger facets
    if len(rows) <= 3: return rows
    return [r for i, r in enumerate(rows) if i == 0 or i == len(rows) - 1 or i % keep_every == 0]

def cartoon_face(T, fem):
    # big eyes: a white slab with a dark pupil on it, following the head's surface; thicker brows
    for th in (73, 107):
        for role, hw, hh, off, dz in (('eyew', 0.0165, 0.021, 0.0015, 0.0), ('eye', 0.0075, 0.0105, 0.0042, 0.0)):
            cols = [th - hw * 520 + k * (hw * 1040) / 4 for k in range(5)]
            ys = [1.612 - hh + k * (2 * hh) / 4 for k in range(5)]
            # an oval-ish patch: rows pinched toward the top and bottom
            outer, inner = [], []
            for j, y in enumerate(ys):
                pinch = 1 - 0.55 * abs(j - 2) / 2
                row_o, row_i = [], []
                for c in cols:
                    a = th + (c - th) * pinch
                    row_o.append(pb.head_pt(T, a, y, off)); row_i.append(pb.head_pt(T, a, y, off - 0.0025))
                outer.append(row_o); inner.append(row_i)
            pb.slab(('head', role), outer, inner)
    for side in (1, -1):
        ths = [56, 66, 76, 85] if side > 0 else [124, 114, 104, 95]
        pts = [pb.head_pt(T, th, 1.640 + (0.004 if 63 < th < 117 else 0), 0.003) for th in ths]
        pb.path_loft(('head', 'brow'), pts, [(0.004, 0.006)] * 4, n=4)

STYLES = {
    'lowpoly': dict(head=1.12, hand=1.15, foot=1.1, flat=True, sharp=30, n_h=7, n_l=5, thin=True),
    'cartoon': dict(head=1.55, hand=1.45, foot=1.32, flat=False, sharp=60, limb_r=0.8, shoulders=1.12, waist=0.95, face=cartoon_face),
    'comic':   dict(head=0.93, hand=1.15, foot=1.05, flat=False, sharp=34, e_add=1.1, limb_e=3.0, shoulders=1.3, waist=0.84, jaw=True, limb_r=1.08),
}

def apply_style(st):
    for k, v in ORIG.items(): setattr(pb, k, copy.deepcopy(v))
    for k, f in FN.items(): setattr(pb, k, f)
    pb.FLAT, pb.SHARP = st['flat'], st['sharp']
    sh, wa = st.get('shoulders', 1.0), st.get('waist', 1.0)
    for B in ('m', 'f'):
        k_sh = 1 + (sh - 1) * (1.0 if B == 'm' else 0.45)
        waist = lambda y: wa + (1 - wa) * smoothstep(1.12, 1.33, y)  # narrow at the waist, easing out to the chest (no ledge)
        pb.CHEST[B] = [(y, rx * (1 + (k_sh - 1) * smoothstep(1.30, 1.41, y)) * waist(y), zf, zb, cz, e) for (y, rx, zf, zb, cz, e) in pb.CHEST[B]]
        pb.BELLY[B] = [(y, rx * waist(y), zf, zb, cz, e) for (y, rx, zf, zb, cz, e) in pb.BELLY[B]]
        if st.get('jaw'):  # square jaw: boxier, a touch wider below the cheekbones
            pb.HEAD[B] = [(y, cz, w * (1.07 if y < 1.585 else 1), fr, bk, e + (1.3 if y < 1.585 else 0.4), n, so, br, ch) for (y, cz, w, fr, bk, e, n, so, br, ch) in pb.HEAD[B]]
        if st.get('face'):  # cartoon: a small button nose, no deep sockets
            pb.HEAD[B] = [(y, cz, w, fr, bk, e, n * 0.45, so * 0.2, br * 0.5, ch) for (y, cz, w, fr, bk, e, n, so, br, ch) in pb.HEAD[B]]
        if st.get('thin'): pb.HEAD[B] = thin(pb.HEAD[B])
    if st.get('thin'): pb.A16 = [0, 38, 70, 90, 110, 142, 180, 225, 270, 315]
    e_add, limb_e, n_h, n_l, limb_r = st.get('e_add', 0), st.get('limb_e'), st.get('n_h'), st.get('n_l'), st.get('limb_r', 1.0)
    rh, rl, pl, tr, lb = FN['ring_h'], FN['ring_l'], FN['path_loft'], FN['trunk'], FN['limb']
    def ring_h(y, rx, zf, zb, cx=0.0, cz=0.0, e=2.0, n=14):
        return rh(y, rx, zf, zb, cx, cz, min(4.0, e + e_add), min(n, n_h) if n_h else n)
    def ring_l(a, b, t, rx, zf, zb, out=0.0, fwd=0.0, e=2.0, n=8, sx=1):
        return rl(a, b, t, rx, zf, zb, out, fwd, limb_e or e, min(n, n_l) if n_l else n, sx)
    def path_loft(key, pts, rad, n=6, cap=True):
        return pl(key, pts, rad, min(n, 5) if n_h else n, cap)
    def trunk(key, rows, g=0.0, n=14, hem0=None, hem1=None):
        return tr(key, thin(rows) if st.get('thin') else rows, g, n, hem0, hem1)
    def limb(key, a, b, rows, L=1.0, g=0.0, n=8, e=2.0, sx=1, hem1=None, hem0=None, cap0=True, cap1=True):
        rows = [(t, rx * limb_r, zf * limb_r, zb * limb_r, o, f) for (t, rx, zf, zb, o, f) in rows]
        return lb(key, a, b, thin(rows) if st.get('thin') else rows, L, g, n, e, sx, hem1, hem0, cap0, cap1)
    pb.ring_h, pb.ring_l, pb.path_loft, pb.trunk, pb.limb = ring_h, ring_l, path_loft, trunk, limb
    if st.get('face'): pb.face = st['face']
    mk = FN['make']
    def make(name):  # proportions: grow the head (not the neck), hands about the wrists, feet about the ground under the ankle
        body = 'f' if name.endswith('_f') else 'm'; B = pb.BODY[body]
        for key, (V, F) in pb.ACC.items():
            part, role = key[0], key[1]
            if part == 'head':
                c = Vector((0, 1.53, 0.0))
                for i, v in enumerate(V):
                    s = 1 + (st['head'] - 1) * smoothstep(1.47, 1.535, v.y)
                    V[i] = c + (v - c) * s
            elif role == 'hand':
                sgn = 1 if part.endswith('L') else -1; w = Vector(pb.joints(B, sgn)['WRI'])
                for i, v in enumerate(V): V[i] = w + (v - w) * st['hand']
            elif part.startswith('foot'):
                sgn = 1 if part.endswith('L') else -1; a = Vector(pb.joints(B, sgn)['ANKLE']); a.y = 0.0
                for i, v in enumerate(V): V[i] = a + (v - a) * st['foot']
        return mk(name)
    pb.make = make

def models(style):
    return [(f'{style}_robber', dict(body='m', top='jacket', sleeves=('L',), legs=('P',), robber=True)),
            (f'{style}_m', dict(body='m', top='tee', hairs=('short', 'buzz', 'curly'), hats=('cap', 'beanie'))),
            (f'{style}_f', dict(body='f', top='tee', hairs=('long', 'pony', 'bun', 'bob', 'curly'), hats=('cap', 'beanie')))]

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
want = [a for a in args if a in STYLES] or list(STYLES)
pb.reset()
built = []
for style in want:
    apply_style(STYLES[style])
    for name, kw in models(style): built.append((name, pb.build(name, **kw)))

if 'render' in args:  # a lineup: every model, front view, short sleeves + first hair style
    for i, (name, objs) in enumerate(built):
        for o in objs:
            o.location.x = (i - (len(built) - 1) / 2) * 0.8
            parts = o.name.split('~')[-1].split('-'); v = parts[2] if len(parts) > 2 else None
            first_hair = next((p.name.split('~')[-1].split('-')[2] for p in objs if '~head-hair-' in p.name), None)
            o.hide_render = bool(v) and not (v in ('S', 'P') or (parts[1] == 'hair' and v == first_hair))
            if parts[1] == 'hat': o.hide_render = True
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 1800, 560
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(0.8 * len(built) + 0.4, 2.4)
    from mathutils import Matrix
    tgt = Vector((0, 0.95, 0)); eye = tgt + Vector((1.2, 0.4, 6))
    f = (tgt - eye).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f)
    cam.matrix_world = Matrix(((r.x, u.x, -f.x, eye.x), (r.y, u.y, -f.y, eye.y), (r.z, u.z, -f.z, eye.z), (0, 0, 0, 1)))
    sc.render.filepath = args[-1]; bpy.ops.render.render(write_still=True)
    print('RENDER', args[-1])
