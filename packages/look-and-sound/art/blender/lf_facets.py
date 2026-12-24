# How many faces lf_art's decimate() aims for, and which category's ceiling it keeps under: apart from Blender so CI
# can test it without Blender.
#
# A soft skin gets one face per facetArea of its surface, so faces are one size across the family, until that would
# pass its category's ceiling: then the ceiling wins (style-sheet.md) and its faces come out larger. Room is kept under
# the ceiling for the details joined on after (eyes, shines, a nose), so the finished state stays under it too.
import json
import os
import sys

# A face's worth of details, as the rabbit has: two eyes (80 triangles each), their shines and a nose (20 each).
DETAIL_ROOM = 240


def skin_faces(area, facet_area, ceiling, room=DETAIL_ROOM):
    """The faces a skin of this area (square cells) aims for: one per facet_area, but never past ceiling - room."""
    budget = ceiling - room
    if budget <= 0:
        raise ValueError(f"a room of {room} triangles for details leaves nothing of the ceiling of {ceiling} for the skin")
    return min(area / facet_area, budget)


def decimate_ratio(area, triangles, facet_area, ceiling, room=DETAIL_ROOM):
    """Blender's decimate ratio that takes a skin of this many triangles to skin_faces(...), never above 1."""
    return min(1.0, skin_faces(area, facet_area, ceiling, room) / max(1, triangles))


def script_record(argv=None):
    """The asset.json beside the make.py Blender is running (--python), or {} outside assets/."""
    argv = sys.argv if argv is None else argv
    if "--python" not in argv:
        return {}
    record = os.path.join(os.path.dirname(os.path.abspath(argv[argv.index("--python") + 1])), "asset.json")
    if not os.path.exists(record):
        return {}
    with open(record) as file:
        return json.load(file)


def script_category(argv=None):
    """The category that asset.json names, or None."""
    return script_record(argv).get("category")


def script_surface(argv=None):
    """The surface that asset.json names: "faceted" (each face flat), unless it says "smooth"."""
    return script_record(argv).get("surface", "faceted")
