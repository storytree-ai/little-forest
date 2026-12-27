# The fish in Blender (increment_57501cd71d2c, ADR-0040 D7, ADR-0045): a small, round, friendly fish, golden above and pale
# below, with a pale patch on its back. The game looks down on it through the top of the water, so its shape is made to be
# seen from above: a plump teardrop, a clear waist, and a forked tail that lies out broad to both sides. The tail, which it
# swings from side to side to swim, is a piece of its own.
#   pnpm art make fish blender
# The same parts, sizes and colours as make.sculta. The library fuses one soft skin a model and joins on only plain round
# details, so each other soft shape is fused as a small model of its own here and handed over, as the frog's are.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["fish"]
UP = (0, 0, 1)
fish = lf.Model("fish", **SIZE)

# Facing +X, in modelling units about 1 long; the library fits it to its cells. The skin is the teardrop: a round front
# drawing in to the waist.
fish.part("front", (0.225, 0, 0.200), (0.245, 0.205, 0.180), "bloom-centre")
fish.part("middle", (0.050, 0, 0.200), (0.230, 0.150, 0.140), "bloom-centre")
fish.part("waist", (-0.130, 0, 0.200), (0.130, 0.060, 0.070), "bloom-centre")
fish.fuse()


def soft(owner, name, faces, paint, blobs):
    """Blobs (centre, radii, turn) fused into one soft shape of this many faces, joined to a moving part, or (owner None) the body."""
    model = lf.Model(f"{owner or 'body'}{name}", resolution=0.010, **SIZE)
    for k, (centre, radii, turn) in enumerate(blobs):
        model.part(f"{name}{k}", centre, radii, paint, rotation=turn)
    model.fuse()
    skin = model.skin
    # Back in the script's own units, then to where the fish's skin was fitted.
    skin.data.transform(model._transform().inverted())
    skin.data.transform(fish._transform())
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    (fish.details if owner is None else fish.moving.setdefault(owner, [])).append((skin, paint))


soft(None, "belly", 44, "cream", [((0.180, 0, 0.105), (0.235, 0.170, 0.130), None)])
soft(None, "patch", 40, "cream", [((0.125, 0, 0.318), (0.090, 0.130, 0.085), None)])
soft(None, "backfin", 28, "fox-red", [((-0.020, 0, 0.345), (0.105, 0.036, 0.085), lf.tilt((0, 1, 0), 20))])

for side in (1, -1):
    # An eye on each side toward the top, so both are seen from above, looking out and forward.
    soft(None, f"eye{side}", 40, "eye-dark", [((0.330, 0.142 * side, 0.285), (0.048, 0.042, 0.048), None)])
    fish.detail("shine", (0.348, 0.158 * side, 0.322), (0.021, 0.019, 0.019), "shine", subdivisions=1)
    # A side fin spread out flat, swept back.
    soft(None, f"fin{side}", 28, "bloom-centre", [((0.075, 0.215 * side, 0.170), (0.125, 0.058, 0.026), lf.tilt(UP, -50 * side))])

# The tail: a stem run into the waist, and two lobes lying out to the sides with a notch between them.
soft("tail", "fork", 90, "bloom-centre", [
    ((-0.225, 0, 0.200), (0.085, 0.046, 0.055), None),
    *(((-0.350, 0.105 * side, 0.200), (0.165, 0.074, 0.050), lf.tilt(UP, -42 * side)) for side in (1, -1))])

# Drawn about 26 px long, up to eight at once: larger faces than the family's do.
fish.decimate(facet_area=0.0016)
fish.paint()
lf.export(lf.out_path("fish.glb"), {"default": fish.finish()})
