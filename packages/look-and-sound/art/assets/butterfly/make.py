# The butterfly in Blender, its first asset (increment_98f734e0b138, ADR-0045): a small round-headed body between four
# broad rounded wings, soft blue with a pale edge. Each wing is a piece of its own that meets the body at its side, so the
# game folds and opens them there, the hind wings a moment behind the fore.
#   pnpm art make butterfly blender
# The same parts, sizes and colours as make.sculta. Each soft piece is fused as a small model of its own here.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["butterfly"]
butterfly = lf.Model("butterfly", resolution=0.03, **SIZE)

# Facing +X, in modelling units about 2 from wingtip to wingtip; the library fits it to 0.33 cells. The skin is the body:
# a round chest the wings and the head run into, and a slim tail end.
butterfly.part("chest", (0.06, 0, 0.24), (0.17, 0.115, 0.125), "bark")
butterfly.part("tail", (-0.20, 0, 0.21), (0.24, 0.085, 0.085), "bark")
butterfly.fuse()


def soft(owner, name, faces, paint, blobs, turn=None, at=None):
    """Blobs fused into one soft shape of this many faces, turned and moved, joined to a moving part, or (owner None) the body."""
    model = lf.Model(f"{owner or 'body'}{name}", resolution=0.022, **SIZE)
    for k, (centre, radii) in enumerate(blobs):
        model.part(f"{name}{k}", centre, radii, paint)
    model.fuse()
    skin = model.skin
    # Back in the script's own units, then to where the butterfly's skin was fitted.
    skin.data.transform(model._transform().inverted())
    if turn is not None:
        skin.data.transform(turn.to_matrix().to_4x4())
    if at is not None:
        skin.data.transform(lf.Matrix.Translation(at))
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    skin.data.transform(butterfly._transform())
    (butterfly.details if owner is None else butterfly.moving.setdefault(owner, [])).append((skin, paint))


# The head: round, with two lit eyes and two feelers.
soft(None, "head", 130, "bark", [((0.29, 0, 0.27), (0.145, 0.150, 0.140))])
for side in (1, -1):
    butterfly.detail("eye", (0.365, 0.098 * side, 0.290), (0.042, 0.036, 0.056), "eye-dark")
    butterfly.detail("shine", (0.392, 0.122 * side, 0.316), (0.017, 0.014, 0.020), "shine", subdivisions=1)
    soft(None, "feeler", 28, "bark", [((0, 0, 0.10), (0.018, 0.018, 0.12)), ((0, 0, 0.21), (0.032, 0.032, 0.032))], lf.tilt((1, 0, 0), -24 * side) @ lf.tilt((0, 1, 0), 50), (0.33, 0.055 * side, 0.36))

# The wings, lying out to each side and lifted a little: a pale blade, and a smaller, thicker blue one within it that
# shows on both its faces. The fore wing is widest near its tip and swept forward; the hind wing is a smaller round.
for side, l_or_r in ((1, "l"), (-1, "r")):
    lift = lf.tilt((1, 0, 0), 8 * side)
    root = (0, 0.04 * side, 0.30)
    soft(f"fore{l_or_r}", "edge", 92, "cream", [((0.15, 0.34 * side, 0), (0.22, 0.34, 0.030)), ((0.24, 0.62 * side, 0), (0.34, 0.35, 0.030))], lift, root)
    soft(f"fore{l_or_r}", "blue", 84, "ground-water", [((0.15, 0.31 * side, 0), (0.20, 0.31, 0.046)), ((0.22, 0.56 * side, 0), (0.30, 0.31, 0.046))], lift, root)
    soft(f"hind{l_or_r}", "edge", 84, "cream", [((-0.14, 0.26 * side, 0), (0.20, 0.26, 0.028)), ((-0.30, 0.43 * side, 0), (0.31, 0.32, 0.028))], lift, (0, 0.04 * side, 0.275))
    soft(f"hind{l_or_r}", "blue", 76, "ground-water", [((-0.13, 0.24 * side, 0), (0.18, 0.24, 0.044)), ((-0.27, 0.38 * side, 0), (0.27, 0.28, 0.044))], lift, (0, 0.04 * side, 0.275))

butterfly.decimate(facet_area=0.00016)


# Its feelers give a little in the air.
def feelers(part, point):
    return (point.x - 0.38) / 0.2 if point.z > 0.42 and abs(point.y) < 0.25 else 0.0


butterfly.paint()
lf.export(lf.out_path("butterfly.glb"), {"default": butterfly.finish(sway=feelers)})
