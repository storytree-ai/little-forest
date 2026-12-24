# The little forest's shared modelling library: every asset's make.py builds on it, headless in Blender.
#   blender -b --factory-startup --python assets/<id>/make.py -- <out.glb>     (or: pnpm art make <id>)
#
# An asset is made from named parts, never from hand-placed vertices: metaball parts fuse into one soft skin, a little
# noise roughs the fur, the skin is decimated to the style sheet's facet size (or, where that would pass its category's
# ceiling, to the ceiling, leaving room for details: lf_facets.py), small details (eyes, shines, noses) are
# joined on, every face is painted from the palette by the part it lies on, and one export call writes the GLB with
# the factory's fixed glTF settings. Its faces are flat, or, if its asset.json names the smooth surface, rounded into one
# another. The library fits the model to its size in cells, stands it on y = 0 with its
# origin under its middle, so an asset cannot float or come out the wrong size. A detail given a moving part's name
# (detail(..., part="wings"), the name listed in asset.json's "parts") stays out of the body: it is exported as its own
# mesh, "<state>-<part>", fitted, grounded and centred together with its body, never on its own.
#
# Blender is Z-up and glTF is Y-up: Blender's +X is the game's +X (the way an asset faces), Blender's +Z is the game's
# up. Parts are given in Blender's axes, in any convenient modelling units; the library scales them to cells.
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lf_facets  # noqa: E402

ART = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
with open(os.path.join(ART, "palette.json")) as file:
    PALETTE = json.load(file)["colours"]
with open(os.path.join(ART, "style.json")) as file:
    STYLE = json.load(file)

AXES = {"length": 0, "width": 1, "height": 2}


def colour(name):
    """A palette colour by name, as sRGB 0..1. A name not in palette.json is an error: assets never invent colours."""
    if name not in PALETTE:
        raise ValueError(f"'{name}' is not in palette.json; use one of: {', '.join(sorted(PALETTE))}")
    hex_ = PALETTE[name].lstrip("#")
    return tuple(int(hex_[i : i + 2], 16) / 255 for i in (0, 2, 4))


def out_path(default):
    """The GLB path given after '--' on Blender's command line."""
    return sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else default


def tilt(axis, degrees):
    """A rotation about an axis, for a part's rotation."""
    return Quaternion(axis, math.radians(degrees))


_started = False


def start():
    """An empty scene from factory settings, so nothing on the machine changes what a script makes."""
    global _started
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _started = True


class Part:
    def __init__(self, name, centre, radii, paint):
        self.name, self.centre, self.radii, self.paint = name, Vector(centre), Vector(radii), paint

    def distance(self, point):
        """How far a point is from this part, in units of the part's own radii (1 is on its surface)."""
        return Vector(((point[i] - self.centre[i]) / self.radii[i] for i in range(3))).length


class Model:
    """One state of one asset: soft parts fused into a skin, details joined on, fitted to its size in cells.

    cells and along: the asset's size from the style sheet, e.g. 0.75 along "length" for the rabbit.
    category: its category in asset.json ("animal", "plant", "tree" or "scenery"), whose ceiling decimate() keeps under;
    by default the one in the asset.json beside the make.py being run.
    surface: "faceted" (each face flat) or "smooth" (faces rounded into one another, but for an edge sharper than the
    style sheet's crease); by default the one that asset.json names, so both tools' versions agree.
    resolution: the metaball's polygonisation step, in modelling units (finer than the facet size; it is decimated).
    """

    def __init__(self, name, cells, along, category=None, resolution=0.018, threshold=0.6, surface=None):
        category = category or lf_facets.script_category()
        surface = surface or lf_facets.script_surface()
        if surface not in ("faceted", "smooth"):
            raise ValueError(f"Model '{name}': surface '{surface}' is neither faceted nor smooth")
        if category not in STYLE["ceilings"]:
            raise ValueError(f"Model '{name}': category '{category}' is not one of {', '.join(STYLE['ceilings'])}")
        if not _started:
            start()
        self.name, self.cells, self.along, self.category, self.surface = name, cells, along, category, surface
        self.meta = bpy.data.metaballs.new(name)
        self.meta.resolution = resolution
        self.meta.render_resolution = resolution
        self.meta.threshold = threshold
        self.parts = []
        self.details = []
        self.moving = {}
        self.skin = None
        self.scale = 1.0
        self.shift = Vector((0, 0, 0))

    # Parts ---------------------------------------------------------------------------------------------------------

    def part(self, name, centre, radii, paint, kind="ELLIPSOID", stiffness=2.0, rotation=None):
        """A soft metaball part: an ellipsoid (or ball) that fuses with its neighbours, painted one palette colour."""
        colour(paint)
        element = self.meta.elements.new(type=kind)
        element.co = centre
        # A lone element's surface sits at about 0.6 of radius x size at this threshold, so 1.65 brings each part out
        # to the radii asked for once its neighbours' fields add in.
        element.radius = max(radii) * 1.65
        if kind == "ELLIPSOID":
            element.size_x, element.size_y, element.size_z = (r / max(radii) for r in radii)
        element.stiffness = stiffness
        if rotation is not None:
            element.rotation = rotation
        self.parts.append(Part(name, centre, radii, paint))

    def fuse(self):
        """Turn the metaball parts into one mesh skin, fitted to the asset's size in cells."""
        holder = bpy.data.objects.new(self.name, self.meta)
        bpy.context.scene.collection.objects.link(holder)
        select_only(holder)
        bpy.ops.object.convert(target="MESH")
        self.skin = bpy.context.active_object
        self.skin.name = self.name
        self._fit(self.skin)

    def fur(self, amounts=None, default=0.006, scale=22.0):
        """Rough the skin a little by noise, more on the parts named in amounts (in modelling units)."""
        amounts = amounts or {}
        for vertex in self.skin.data.vertices:
            at = self._modelling(vertex.co)
            amount = amounts.get(self.nearest(at).name, default) * self.scale
            vertex.co += vertex.normal * noise.noise(at * scale) * amount

    def decimate(self, facet_area=None, room=lf_facets.DETAIL_ROOM):
        """Decimate the skin to the style sheet's facet size, so big and small assets have faces of one size.

        Where that would pass the category's ceiling, the ceiling wins and the faces come out larger. room is kept
        under the ceiling for details still to come (by default a face's worth: two eyes, their shines, a nose);
        details already added count on top of it. finish() refuses a state over its ceiling, so give more room if so.
        """
        facet_area = facet_area or STYLE["facetArea"]
        mesh = self.skin.data
        area = sum(polygon.area for polygon in mesh.polygons)
        triangles = sum(len(polygon.vertices) - 2 for polygon in mesh.polygons)
        room += sum(len(shape.data.polygons) for shape, _ in self._all_details())
        modifier = self.skin.modifiers.new("facets", "DECIMATE")
        modifier.ratio = lf_facets.decimate_ratio(area, triangles, facet_area, STYLE["ceilings"][self.category], room)
        select_only(self.skin)
        bpy.ops.object.modifier_apply(modifier="facets")

    def detail(self, name, centre, radii, paint, subdivisions=2, part=None):
        """A small separate shape (an eye, its shine, a nose), joined on so the asset stays one mesh.

        part: the name of a moving part (asset.json's "parts", e.g. "wings") this shape belongs to instead: the shapes
        of one part are joined into their own mesh, placed where they sit on the body, so the game can move them.
        """
        colour(paint)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=centre, calc_uvs=False)
        shape = bpy.context.active_object
        shape.name = f"{self.name}-{name}"
        shape.scale = radii
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        shape.data.transform(self._transform())
        if part is None:
            self.details.append((shape, paint))
        else:
            self.moving.setdefault(part, []).append((shape, paint))

    def _all_details(self):
        return self.details + [detail for shapes in self.moving.values() for detail in shapes]

    # Paint and finish ----------------------------------------------------------------------------------------------

    def nearest(self, point):
        """The part a point (in modelling units) lies nearest."""
        return min(self.parts, key=lambda part: part.distance(point))

    def paint(self, override=None):
        """Paint every face of the skin by the part its centre lies nearest, and each detail its own colour.

        override(part, centre, normal) may return another palette name for a face (centre and normal in modelling
        units and axes), e.g. the front of an ear going pink.
        """
        mesh = self.skin.data
        layer = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        for polygon in mesh.polygons:
            centre = self._modelling(polygon.center)
            part = self.nearest(centre)
            name = (override and override(part, centre, polygon.normal)) or part.paint
            rgb = colour(name)
            for loop in polygon.loop_indices:
                layer.data[loop].color_srgb = (*rgb, 1.0)
        for shape, paint in self._all_details():
            detail_layer = shape.data.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
            rgb = colour(paint)
            for loop in detail_layer.data:
                loop.color_srgb = (*rgb, 1.0)

    def finish(self, sway=None):
        """Join the details on, set each vertex's _SWAY weight, triangulate, shade (flat or smooth), fit, ground and centre.

        sway(part, point) returns a vertex's sway weight, 0 (still) to 1 (sways most), point in modelling units.
        Animals move by their instance transforms; sway is for what bends: stems, grass, leaves, ears.
        Each moving part's shapes are joined into a mesh of their own, fitted with the body (lf.export names them).
        """
        model = _join(self.skin, [shape for shape, _ in self.details], self.name)
        moving = {name: _join(shapes[0][0], [shape for shape, _ in shapes[1:]], f"{self.name}-{name}") for name, shapes in self.moving.items()}
        meshes = [model, *moving.values()]

        for obj in meshes:
            weights = obj.data.attributes.new("_SWAY", "FLOAT", "POINT")
            for vertex in obj.data.vertices:
                at = self._modelling(vertex.co)
                weights.data[vertex.index].value = max(0.0, min(1.0, sway(self.nearest(at), at))) if sway else 0.0

            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.to_mesh(obj.data)
            bm.free()
            for polygon in obj.data.polygons:
                polygon.use_smooth = self.surface == "smooth"
            if self.surface == "smooth":
                obj.data.set_sharp_from_angle(angle=math.radians(STYLE["crease"]))
        ceiling = STYLE["ceilings"][self.category]
        triangles = sum(len(obj.data.polygons) for obj in meshes)
        if triangles > ceiling:
            raise ValueError(
                f"{self.name} has {triangles} triangles, over the {self.category} ceiling of {ceiling}: "
                "give decimate() more room for its details, or make the details simpler"
            )
        self._fit(model, list(moving.values()))
        _MOVING[model.as_pointer()] = moving
        return model

    # Fitting -------------------------------------------------------------------------------------------------------

    def _fit(self, obj, parts=()):
        """Scale the mesh so it measures cells along its axis, then stand it on z = 0 with its origin under its middle.

        parts: its moving parts' meshes, measured and moved with it, so they keep their place on the body.
        """
        points = [vertex.co for each in (obj, *parts) for vertex in each.data.vertices]
        low = Vector(min(p[i] for p in points) for i in range(3))
        high = Vector(max(p[i] for p in points) for i in range(3))
        factor = self.cells / (high - low)[AXES[self.along]]
        middle = (low + high) / 2
        shift = Vector((-middle.x * factor, -middle.y * factor, -low.z * factor))
        for each in (obj, *parts):
            each.data.transform(_scale_shift(factor, shift))
        # Remember the whole mapping from modelling units, so later details and part lookups land in the same place.
        self.shift = self.shift * factor + shift
        self.scale *= factor

    def _transform(self):
        return _scale_shift(self.scale, self.shift)

    def _modelling(self, point):
        return (Vector(point) - self.shift) / self.scale


def _scale_shift(factor, shift):
    return Matrix.Translation(shift) @ Matrix.Scale(factor, 4)


# Each finished body's moving parts by name, so lf.export can write them beside their state.
_MOVING = {}


def _join(target, shapes, name):
    """Join shapes into target, and name the result."""
    select_only(target)
    for shape in shapes:
        shape.select_set(True)
    if shapes:
        bpy.ops.object.join()
    target.name = name
    target.data.name = name
    return target


def select_only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def export(path, states):
    """Write the GLB: one named mesh per growth state (states is {name: object}), one material, no textures.

    Each state's moving parts are written beside it as their own named meshes, "<state>-<part>" (asset.json's parts).
    The settings are fixed so every asset is exported alike: Y up, each corner's normal, corner colours as COLOR_0, the
    _SWAY weights as a custom attribute, no UVs, no animation, no skins, and nothing but the states.
    """
    material = bpy.data.materials.new("little-forest")
    bpy.ops.object.select_all(action="DESELECT")
    meshes = {}
    for state, obj in states.items():
        meshes[state] = obj
        for part, moving in _MOVING.get(obj.as_pointer(), {}).items():
            meshes[f"{state}-{part}"] = moving
    states = meshes
    for name, obj in states.items():
        obj.name = name
        obj.data.name = name
        obj.data.materials.clear()
        obj.data.materials.append(material)
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_vertex_color="ACTIVE",
        export_attributes=True,
        export_materials="EXPORT",
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_extras=False,
    )
    for name, obj in states.items():
        print("LF_ART_STATE", name, len(obj.data.polygons))
