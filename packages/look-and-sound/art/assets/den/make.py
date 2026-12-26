# The foxes' den in Blender (increment_6ed071776438, ADR-0045): a big, soft mound of the forest's own dirt with a round dark
# doorway a fox can walk in at, the soil trodden flat before it and two stones by it.
#   pnpm art make den blender
# The same parts, sizes and colours as make.sculta, whose header says how it lies.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["den"]
GROUND = 0.05
LEANS = lf.Matrix.Translation((0.56, 0, 0.33)) @ lf.tilt((0, 1, 0), 58).to_matrix().to_4x4()

den = lf.Model("den", resolution=0.05, **SIZE)
for k, (centre, radii) in enumerate((
    ((-0.16, 0.0, 0.06), (0.80, 0.84, 0.86)),
    ((-0.42, 0.46, 0.1), (0.40, 0.38, 0.42)),
    ((-0.34, -0.48, 0.1), (0.42, 0.40, 0.36)),
    ((-0.95, 0.06, 0.0), (0.30, 0.38, 0.16)),
    ((0.4, 0.52, 0.04), (0.33, 0.20, 0.28)),
    ((0.4, -0.54, 0.04), (0.33, 0.20, 0.24)),
    ((0.78, -0.03, -0.03), (0.44, 0.60, 0.09)),
)):
    den.part(f"mound{k}", centre, radii, "ground-dirt")
den.fuse()


def oval(radii, off=0.0):
    """A round shape lying in the doorway's plane, off out of it: across the plane its last radius."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=8 if radii[2] > 0.1 else 4, radius=1, calc_uvs=False)
    shape = bpy.context.active_object
    shape.data.transform(den._transform() @ LEANS @ lf.Matrix.Translation((0, 0, off)) @ lf.Matrix.Diagonal((*radii, 1)))
    return shape


# What is dug out: a round shaft straight out of the doorway's plane, up and forward.
skin = den.skin
dug = oval((0.37, 0.40, 0.75))
digs = skin.modifiers.new("dug", "BOOLEAN")
digs.operation, digs.object, digs.solver = "DIFFERENCE", dug, "EXACT"
lf.select_only(skin)
bpy.ops.object.modifier_apply(modifier="dug")
bpy.data.objects.remove(dug)

# Cut flat a little below the ground, then fitted again, so its foot is that far down.
skin = den.skin
bm = bmesh.new()
bm.from_mesh(skin.data)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=den._transform() @ lf.Vector((0, 0, -GROUND)), plane_no=(0, 0, 1), clear_inner=True)
bm.to_mesh(skin.data)
bm.free()
den._fit(skin)

# Down in it, a ring of damp, darker earth round the dark of the doorway; and two of the forest's stones.
den.details.append((oval((0.42, 0.45, 0.02), -0.014), "bark-dark"))
den.details.append((oval((0.35, 0.38, 0.02)), "eye-dark"))
den.detail("stone", (0.72, 0.62, 0.05), (0.16, 0.13, 0.10), "stone", subdivisions=1)
den.detail("pebble", (0.80, -0.60, 0.03), (0.12, 0.10, 0.08), "stone", subdivisions=1)

den.decimate(room=100)
den.paint()
lf.export(lf.out_path("den.glb"), {"default": den.finish()})
