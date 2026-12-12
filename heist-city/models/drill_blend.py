# Builds the cordless drill and exports models/drill.glb.
#   blender -b --factory-startup --python models/drill_blend.py
# drill_*: chuck toward +x, y up, z across (its flat side faces +-z, so it hangs flat on the gear wall). ~33 cm long, ~40 cm tall.
# Same palette and soft stuffed shapes as the duffel (bag_blend.py) and the people: dark matte, one muted olive accent, no bright trim.
import bpy, bmesh, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blend_lib import reset, box, cyl_x, loft, finish

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'drill.glb')
reset()
SHELL, RUBBER, METAL, BIT, OLIVE, DARK = 0x25272b, 0x151619, 0x44464b, 0x6a6d72, 0x4d5538, 0x0e0e10

def sq(a, b, n=20, e=0.45):  # soft squarish section: half-sizes a, b
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t)
        out.append((a * math.copysign(abs(c) ** e, c), b * math.copysign(abs(s) ** e, s)))
    return out

# the motor body: along x, rounded square in (z, y), the back end domed
BY = 0.165
def ring_x(x, hz, hy, y=BY): return [(x, y + v, u) for u, v in sq(hz, hy)]
loft('drill_body', SHELL, [ring_x(-0.135, 0.012, 0.016), ring_x(-0.128, 0.032, 0.038), ring_x(-0.115, 0.042, 0.05), ring_x(-0.09, 0.045, 0.054),
                           ring_x(0.03, 0.045, 0.054), ring_x(0.06, 0.041, 0.047), ring_x(0.075, 0.036, 0.04)], 0.004)
loft('drill_band', OLIVE, [ring_x(-0.052, 0.047, 0.056), ring_x(-0.026, 0.047, 0.056)], 0.003)        # one muted band
for k in range(4):  # vents, sunk in the sides near the back
    for z in (-0.046, 0.046): box('drill_vent', DARK, (0.006, 0.05, 0.006), (-0.102 + k * 0.012, BY + 0.004, z), bevel=0.002)
cyl_x('drill_gear', METAL, 0.034, 0.04, (0.093, BY, 0), bevel=0.004)                                 # the gear housing
cyl_x('drill_collar', RUBBER, 0.038, 0.014, (0.118, BY, 0), bevel=0.004)                             # the clutch collar
loft('drill_chuck', RUBBER, [[(x, BY + v, u) for u, v in sq(r, r, 16, 1)] for x, r in ((0.125, 0.027), (0.165, 0.025), (0.178, 0.016))], 0.003)
cyl_x('drill_jaws', METAL, 0.011, 0.016, (0.185, BY, 0), seg=12, bevel=0.002)
cyl_x('drill_bit', BIT, 0.0045, 0.08, (0.233, BY, 0), seg=8, bevel=0.001)

# the grip: one soft piece from under the body down to the foot, leaning back, waisted, wider front to back than across
def ring_y(y, cx, hx, hz): return [(cx + u, y, v) for u, v in sq(hx, hz, 20, 0.6)]
loft('drill_grip', RUBBER, [ring_y(0.13, -0.03, 0.036, 0.034), ring_y(0.09, -0.03, 0.034, 0.03), ring_y(0.04, -0.036, 0.031, 0.027),
                            ring_y(-0.01, -0.046, 0.033, 0.028), ring_y(-0.05, -0.055, 0.037, 0.031), ring_y(-0.075, -0.058, 0.042, 0.034)], 0.004)
box('drill_trigger', DARK, (0.022, 0.038, 0.026), (0.012, 0.085, 0), rx=0.0, bevel=0.008)
box('drill_switch', DARK, (0.014, 0.014, 0.1), (-0.01, 0.112, 0), bevel=0.005)                      # forward / reverse, through the top of the grip

# the foot and the battery under it
box('drill_foot', SHELL, (0.13, 0.026, 0.085), (-0.055, -0.085, 0), bevel=0.01)
box('drill_battery', SHELL, (0.14, 0.066, 0.095), (-0.055, -0.13, 0), bevel=0.016)
box('drill_stripe', OLIVE, (0.142, 0.008, 0.097), (-0.055, -0.106, 0), bevel=0.003)
box('drill_release', RUBBER, (0.03, 0.012, 0.04), (0.017, -0.112, 0), bevel=0.004)
finish(OUT)
