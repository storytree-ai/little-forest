import math
import os
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
out = args[0]
SHADES = {"hair": 0.05, "head": 0.14, "dress": 0.12, "limbs": 0.22}
dark = [c * 0.5 for c in (0.0704, 0.0561, 0.1878)]
halo = (0.4735, 0.3278, 0.7454)
scene = bpy.context.scene
for m in bpy.data.materials:
    if m.name not in SHADES:
        continue
    s = SHADES[m.name] * (3.0 if "--parts" in args else 1.0)
    colour = [d + (h - d) * s for d, h in zip(dark, halo)]
    m.diffuse_color = (*colour, 1)
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "FLAT"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.background_type = "WORLD"
scene.view_settings.view_transform = "Standard"
scene.world = scene.world or bpy.data.worlds.new("w")
scene.world.color = (0.17, 0.29, 0.10)
scene.display.shading.background_type = "VIEWPORT"
scene.display.shading.background_color = (0.17, 0.29, 0.10)
scene.render.film_transparent = False
scene.render.resolution_x, scene.render.resolution_y = 380, 560
camera = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = "ORTHO"
camera.data.ortho_scale = 1.22
for name, turn, down in (("front", 0, 0), ("quarter", 40, 25), ("side", 90, 0), ("back", 180, 0), ("game", 45, 50)):
    a, e = math.radians(turn), math.radians(down)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    camera.location = Vector((0, 0, 0.5)) + d * 5
    camera.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(out, f"look-{name}.png")
    bpy.ops.render.render(write_still=True)
