# The burrow in Blender (increment_32dbeaaeebd1, ADR-0045): a round hole going down into the earth, wide enough for a
# rabbit, dug into a low, wide heap of the forest's own dirt that runs out flat before it.
#   pnpm art make burrow blender
# The same parts, sizes and colours as make.sculta, whose header says how it lies. Each colour is its own soft shape, so
# the line between two of them is a clean curve.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["burrow"]
GROUND = 0.05


LEANS = lf.Matrix.Translation((0.147, 0, 0.093)) @ lf.tilt((0, 1, 0), 33).to_matrix().to_4x4()

burrow = lf.Model("burrow", **SIZE)

# The heap, its middle well below the ground so it rises gently out of it; its uneven shoulders;
# the soil thrown out round it; and the trodden earth before it.
for k, (centre, radii) in enumerate((
    ((-0.05, 0, -0.1), (0.35, 0.4, 0.35)),
    ((-0.16, 0.16, 0.0), (0.17, 0.18, 0.17)),
    ((-0.1, -0.2, -0.01), (0.18, 0.17, 0.16)),
    ((-0.31, 0.05, -0.02), (0.135, 0.17, 0.08)),
    ((-0.24, -0.29, -0.02), (0.14, 0.13, 0.07)),
    ((-0.12, 0.35, -0.02), (0.16, 0.12, 0.07)),
    ((0.1, -0.35, -0.02), (0.15, 0.1, 0.06)),
    ((0.15, 0.33, -0.02), (0.13, 0.11, 0.06)),
    ((0.27, -0.04, -0.02), (0.165, 0.26, 0.055)),
)):
    burrow.part(f"heap{k}", centre, radii, "ground-dirt")
burrow.fuse()


def oval(radii, off=0.0):
    """A round shape lying in the hole's plane, off out of it: across the plane its last radius."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=8 if radii[2] > 0.1 else 4, radius=1, calc_uvs=False)
    shape = bpy.context.active_object
    shape.data.transform(burrow._transform() @ LEANS @ lf.Matrix.Translation((0, 0, off)) @ lf.Matrix.Diagonal((*radii, 1)))
    return shape


# What is dug out: a round shaft straight out of the hole's plane, up and forward.
skin = burrow.skin
dug = oval((0.172, 0.262, 0.40))
digs = skin.modifiers.new("dug", "BOOLEAN")
digs.operation, digs.object, digs.solver = "DIFFERENCE", dug, "EXACT"
lf.select_only(skin)
bpy.ops.object.modifier_apply(modifier="dug")
bpy.data.objects.remove(dug)

# Cut flat a little below the ground, then fitted again, so its foot is that far down.
skin = burrow.skin
bm = bmesh.new()
bm.from_mesh(skin.data)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=burrow._transform() @ lf.Vector((0, 0, -GROUND)), plane_no=(0, 0, 1), clear_inner=True)
bm.to_mesh(skin.data)
bm.free()
burrow._fit(skin)

# Down in it, a ring of damp, darker earth round the dark of the hole.
burrow.details.append((oval((0.195, 0.285, 0.012), -0.007), "bark-dark"))
burrow.details.append((oval((0.155, 0.235, 0.012)), "eye-dark"))

burrow.decimate(room=100)
burrow.paint()
lf.export(lf.out_path("burrow.glb"), {"default": burrow.finish()})
