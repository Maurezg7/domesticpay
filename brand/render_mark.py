# Render the DomesticPay mark as a soft 3D object (transparent background).
# Run: blender -b -P render_mark.py -- <out.png> <size> <angle: hero|front>
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
OUT, SIZE, ANGLE = argv[0], int(argv[1]), argv[2]


def srgb_to_linear(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


INK, CORAL, BONE = srgb_to_linear("#0F1B2D"), srgb_to_linear("#E8715A"), srgb_to_linear("#FAF7F2")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# --- materials -------------------------------------------------------------
def material(name, color, rough, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = color
    p.inputs["Roughness"].default_value = rough
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.25
    return m


mat_ink = material("ink", INK, 0.32, coat=0.5)
mat_coral = material("coral", CORAL, 0.42, coat=0.2)

# --- geometry: same paths as brand/mark.svg (SVG y grows down, so flip) -----
S = 0.01  # svg units -> meters
RADIUS = 22 * S  # stroke-width 44 / 2


def stroke(name, pts, mat):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = RADIUS
    cu.bevel_resolution = 10
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = ((x - 254) * S, 0.0, -(y - 290) * S, 1.0)
    ob = bpy.data.objects.new(name, cu)
    ob.data.materials.append(mat)
    scene.collection.objects.link(ob)
    return ob


parts = [
    stroke("outer", [(112, 330), (232, 210), (336, 314)], mat_ink),
    stroke("inner", [(178, 384), (232, 330), (286, 384)], mat_ink),
    stroke("accent", [(330, 196), (396, 262)], mat_coral),
]
# Round end caps: add a sphere at each endpoint (bevel caps are flat).
for ob in parts:
    sp = ob.data.splines[0]
    for idx in (0, len(sp.points) - 1):
        co = sp.points[idx].co
        bpy.ops.mesh.primitive_uv_sphere_add(radius=RADIUS, location=(co.x, co.y, co.z), segments=48, ring_count=24)
        cap = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        cap.data.materials.append(ob.data.materials[0])
# Pull the coral accent slightly toward the camera for depth.
parts[2].location.y = -0.18
for ob in bpy.data.objects:
    if ob.type == "MESH" and ob.data.materials and ob.data.materials[0] == mat_coral:
        ob.location.y = -0.18

# --- shadow catcher ---------------------------------------------------------
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0.45, 0))
floor = bpy.context.active_object
floor.rotation_euler = (math.radians(90), 0, 0)
floor.is_shadow_catcher = True

# --- lights -----------------------------------------------------------------
def area(name, loc, energy, size, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA")
    d.energy, d.size, d.color = energy, size, color
    o = bpy.data.objects.new(name, d)
    o.location = loc
    scene.collection.objects.link(o)
    direction = Vector((0, 0, 0)) - Vector(loc)
    o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


area("key", (-2.5, -4.5, 4.0), 700, 1.5, (1.0, 0.97, 0.92))
area("fill", (4.0, -4.0, 0.5), 140, 6.0, (0.92, 0.95, 1.0))
area("rim", (1.5, 3.0, 4.0), 600, 2.0)

world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = BONE
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
scene.world = world

# --- camera -----------------------------------------------------------------
cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 98
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
if ANGLE == "hero":
    cam.location = (3.2, -9.5, 3.4)  # three-quarter view from above-right
else:
    cam.location = (0.0, -10.0, 0.0)
target = Vector((0.05, 0, -0.05))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()

# --- render -----------------------------------------------------------------
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
