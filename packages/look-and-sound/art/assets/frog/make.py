# The frog in Blender (increment_1bee12497a5d, ADR-0040 D7, ADR-0045): a small, round, friendly frog, light leaf green above and
# cream below, its two lit eyes standing up on its wide head. Its throat, which it puffs, and its two folded hind legs, which
# stretch out behind it as it hops, are pieces of their own.
#   pnpm art make frog blender
# The same parts, sizes and colours as make.sculta. The library fuses one soft skin a model and joins on only plain round
# details, so each other soft shape is fused as a small model of its own here and handed over, as the fox's are.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["frog"]
frog = lf.Model("frog", **SIZE)

# Facing +X, sitting, in modelling units about 1 long; the library fits it to its cells. The skin is the green back, sloping
# from the head down to the haunches.
frog.part("back", (-0.080, 0, 0.270), (0.310, 0.235, 0.170), "leaf-light", rotation=lf.tilt((0, 1, 0), -20))
frog.part("head", (0.220, 0, 0.405), (0.235, 0.255, 0.140), "leaf-light")
frog.part("eyel", (0.235, 0.165, 0.530), (0.090, 0.085, 0.090), "leaf-light")
frog.part("eyer", (0.235, -0.165, 0.530), (0.090, 0.085, 0.090), "leaf-light")
frog.fuse()


def soft(owner, name, faces, paint, blobs, turn=None, at=None):
    """Blobs fused into one soft shape of this many faces, turned and moved, joined to a moving part, or (owner None) the body."""
    model = lf.Model(f"{owner or 'body'}{name}", resolution=0.012, **SIZE)
    for k, (centre, radii) in enumerate(blobs):
        model.part(f"{name}{k}", centre, radii, paint)
    model.fuse()
    skin = model.skin
    # Back in the script's own units, then to where the frog's skin was fitted.
    skin.data.transform(model._transform().inverted())
    if turn is not None:
        skin.data.transform(turn.to_matrix().to_4x4())
    if at is not None:
        skin.data.transform(lf.Matrix.Translation(at))
    skin.data.transform(frog._transform())
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    (frog.details if owner is None else frog.moving.setdefault(owner, [])).append((skin, paint))


soft(None, "belly", 90, "cream", [((0.080, 0, 0.190), (0.270, 0.205, 0.150)), ((0.235, 0, 0.335), (0.228, 0.238, 0.095))])
soft("throat", "bag", 60, "cream", [((0.300, 0, 0.270), (0.125, 0.160, 0.095))])

for side in (1, -1):
    # An eye on each side of the top of its head, looking out and forward.
    frog.detail("eye", (0.292, 0.212 * side, 0.548), (0.048, 0.044, 0.056), "eye-dark")
    frog.detail("shine", (0.326, 0.236 * side, 0.576), (0.018, 0.016, 0.020), "shine", subdivisions=1)
    # A short foreleg, its foot turned out.
    soft(None, f"arm{side}", 64, "leaf-light", [((0.205, 0.190 * side, 0.165), (0.070, 0.066, 0.140)), ((0.260, 0.235 * side, 0.030), (0.098, 0.070, 0.030))])
    # A hind leg folded beside it: a big thigh, and a long foot under it.
    leg = "hindl" if side > 0 else "hindr"
    soft(leg, "thigh", 72, "leaf-light", [((-0.170, 0.235 * side, 0.165), (0.205, 0.095, 0.130))])
    soft(leg, "foot", 48, "leaf", [((-0.060, 0.300 * side, 0.034), (0.225, 0.072, 0.034))])

frog.decimate(room=60)
frog.paint()
lf.export(lf.out_path("frog.glb"), {"default": frog.finish()})
