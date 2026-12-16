# How many faces lf_art's decimate() aims for: plain arithmetic, apart from Blender so CI can test it without Blender.
#
# A soft skin gets one face per facetArea of its surface, so faces are one size across the family, until that would
# pass its category's ceiling: then the ceiling wins (style-sheet.md) and its faces come out larger. Room is kept under
# the ceiling for the details joined on after (eyes, shines, a nose), so the finished state stays under it too.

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
