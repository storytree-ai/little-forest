# The bee in Blender, remade on the 5.6 models (increment_ff9bf1591f5a, ADR-0045): a round, fluffy bee with a big yellow
# head, a cream ruff, a striped tail end and two broad pale wings, in four pieces that meet at joints, so the game beats
# each wing at its shoulder and lets the tail end hang and trail.
#   pnpm art make bee blender
# The same parts, sizes and colours as make.sculta. Each soft piece is fused as a small model of its own here; the tail
# end's stripes are one smooth egg cut straight across, so their edges are clean and nothing lies hidden under them.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["bee"]
bee = lf.Model("bee", **SIZE)

# Facing +X, in modelling units about 0.8 long; the library fits it to 0.18 cells. The skin is the cream ruff round its
# chest, which the head and the tail end run into.
bee.part("ruff", (0.050, 0, 0.300), (0.155, 0.196, 0.190), "cream")
bee.fuse()


def soft(owner, name, faces, paint, blobs, turn=None, at=None):
    """Blobs fused into one soft shape of this many faces, turned and moved, joined to a moving part, or (owner None) the body."""
    model = lf.Model(f"{owner or 'body'}{name}", resolution=0.012, **SIZE)
    for k, (centre, radii) in enumerate(blobs):
        model.part(f"{name}{k}", centre, radii, "cream")
    model.fuse()
    skin = model.skin
    # Back in the script's own units, then to where the bee's skin was fitted.
    skin.data.transform(model._transform().inverted())
    if turn is not None:
        skin.data.transform(turn.to_matrix().to_4x4())
    if at is not None:
        skin.data.transform(lf.Matrix.Translation(at))
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    shapes = bee.details if owner is None else bee.moving.setdefault(owner, [])
    # One colour, or stripes: each (colour, from, to) the slice of it between those two places along x.
    for colour, low, high in [(paint, None, None)] if isinstance(paint, str) else paint:
        piece = skin if low is None else sliced(skin, low, high)
        piece.data.transform(bee._transform())
        shapes.append((piece, colour))


def sliced(skin, low, high):
    """A copy of the shape between two places along x, cut straight across."""
    piece = skin.copy()
    piece.data = skin.data.copy()
    bpy.context.scene.collection.objects.link(piece)
    bm = bmesh.new()
    bm.from_mesh(piece.data)
    for x, facing in ((low, -1), (high, 1)):
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(x, 0, 0), plane_no=(facing, 0, 0), clear_outer=True)
    bm.to_mesh(piece.data)
    bm.free()
    return piece


# The head: round and big, with two lit eyes and two short feelers.
soft(None, "head", 170, "petal-yellow", [((0.235, 0, 0.330), (0.165, 0.175, 0.165))])
for side in (1, -1):
    bee.detail("eye", (0.322, 0.116 * side, 0.345), (0.044, 0.038, 0.062), "eye-dark")
    bee.detail("shine", (0.348, 0.141 * side, 0.374), (0.017, 0.014, 0.020), "shine", subdivisions=1)
    soft(None, "feeler", 24, "kit-shadow", [((0, 0, 0.040), (0.014, 0.014, 0.050)), ((0, 0, 0.090), (0.024, 0.024, 0.024))], lf.tilt((1, 0, 0), -20 * side) @ lf.tilt((0, 1, 0), 45), (0.270, 0.055 * side, 0.465))

# The tail end: a plump egg, yellow, one broad dark band, yellow again and a dark tip.
STRIPES = [("petal-yellow", -0.145, 0.200), ("kit-shadow", -0.235, -0.145), ("petal-yellow", -0.325, -0.235), ("kit-shadow", -0.600, -0.325)]
soft("tail", "egg", 170, STRIPES, [((-0.170, 0, 0.270), (0.200, 0.190, 0.185)), ((-0.290, 0, 0.250), (0.120, 0.110, 0.105))])

# Each wing: a broad blade and a small one behind it, fused into one, lying out to its side, swept back and lifted a little.
for side, l_or_r in ((1, "l"), (-1, "r")):
    lie = lf.tilt((0, 0, 1), 16 * side) @ lf.tilt((1, 0, 0), 22 * side)
    soft(f"wing{l_or_r}", "blade", 96, "wing", [((0.010, 0.190 * side, 0), (0.098, 0.190, 0.022)), ((-0.090, 0.130 * side, 0), (0.075, 0.130, 0.020))], lie, (0.030, 0.060 * side, 0.465))

# Faces far finer than the sheet's, which would leave so small a ruff a dozen and a half.
bee.decimate(facet_area=0.00014)


# Its feelers give a little in the air.
def feelers(part, point):
    return (point.x - 0.33) / 0.2 if point.z > 0.47 else 0.0


bee.paint()
lf.export(lf.out_path("bee.glb"), {"default": bee.finish(sway=feelers)})
