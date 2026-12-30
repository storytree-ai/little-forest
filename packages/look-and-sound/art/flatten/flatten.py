# Flattens the bought pine kit's pieces to pictures at the game's camera (ADR-0031 D1), and builds each one its own
# simple shape for light and shadow (D2). Run in headless Blender with the kit's .blend open, by `pnpm art flatten`:
#
#   blender -b <kit>/Pine_Forest_Kit.blend --python flatten.py -- <flatten.json> <out folder> <scratch folder> [ids]
#
# For each piece it writes <id>-colour.webp (its unlit colour, straight alpha), <id>-normal.webp (its surface's facing in
# the game's y-up axes, as n * 0.5 + 0.5, with the same alpha) and <id>-depth.webp (grey, lossless: how far behind the
# piece's ground point each pixel lies along the camera's view, from the record's near to its far, in cells), all at
# the record's pixels per cell. Then proxies.glb, one mesh per piece named by its id: a cone and trunk, an
# ellipsoid, a cylinder or a dome, sized from nine numbers of the piece (its box), in cells, its ground point at the
# origin, with no UVs and no material. Nothing of the kit itself is written: no mesh, no texture, no point cloud.
# What each picture needs to sit in the game (its size, where its ground point falls, its depth range) goes to
# <scratch>/pieces.json, which flatten.ts turns into flattened.json.
import math
import os
import statistics
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lf_flat as lf  # noqa: E402

PAD = 4  # pixels of clear border round each picture
DISTANCE = 60.0


def world_points(objects):
    """The pieces' evaluated vertices in world space, (n, 3), read for measuring only."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    found = []
    for obj in objects:
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        co = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
        mesh.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        m = np.array(obj.matrix_world)
        found.append(co @ m[:3, :3].T + m[:3, 3])
        evaluated.to_mesh_clear()
    return np.concatenate(found)


def box(points):
    return points.min(axis=0), points.max(axis=0)


def measure(points, along):
    lo, hi = box(points)
    size = hi - lo
    return {"height": size[2], "length": max(size[0], size[1]), "width": min(size[0], size[1])}[along]


def render_piece(scene, camera, view, piece, objects, scale, pixels_per_cell, scratch, out):
    """Renders one piece alone at the game's camera and writes its three pictures."""
    for obj in scene.objects:
        obj.hide_render = obj not in objects and obj.type != "CAMERA"
    points = world_points(objects)
    lo, hi = box(points)
    ground = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    rel = points - np.array(ground)
    xs, ys = rel @ np.array(view.right), rel @ np.array(view.up)
    per_unit = pixels_per_cell * scale  # pixels per kit unit
    # Whole pixels, with the ground point on a pixel corner, so pictures line up exactly when composed.
    left = math.floor(xs.min() * per_unit) - PAD
    right = math.ceil(xs.max() * per_unit) + PAD
    bottom = math.floor(ys.min() * per_unit) - PAD
    top = math.ceil(ys.max() * per_unit) + PAD
    width, height = right - left, top - bottom
    scene.render.resolution_x, scene.render.resolution_y = width, height
    middle = ground + view.right * ((left + right) / 2 / per_unit) + view.up * ((bottom + top) / 2 / per_unit)
    view.place(camera, middle, width / per_unit, height / per_unit, DISTANCE)

    exr = os.path.join(scratch, f"{piece['id']}.exr")
    scene.render.filepath = exr
    bpy.ops.render.render(write_still=True)
    layers = lf.read_layers(exr)

    # Cycles' Diffuse Color pass is premultiplied by cover, as Combined is: divided by alpha once, it is the straight
    # colour the picture stores (lf.write_webp writes it as straight, without dividing again).
    alpha = lf.channel(layers, "Combined", "A")[:, :, 0]
    covered = alpha > 1e-4
    safe = np.where(covered, alpha, 1.0)[:, :, None]
    colour = lf.srgb(lf.channel(layers, "Diffuse Color", "R", "G", "B") / safe)
    lf.write_webp(os.path.join(out, f"{piece['id']}-colour.webp"), np.dstack([colour * covered[:, :, None], alpha]))

    normal = lf.channel(layers, "Normal", "X", "Y", "Z")
    normal = normal / np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-6)
    game = np.stack([normal[:, :, 0], normal[:, :, 2], -normal[:, :, 1]], axis=-1)  # Blender's axes to the game's
    lf.write_webp(os.path.join(out, f"{piece['id']}-normal.webp"), np.dstack([(game * 0.5 + 0.5) * covered[:, :, None], alpha]))

    # Cycles' depth for an orthographic camera is the distance from the camera's plane; the ground point is at DISTANCE.
    # A pixel the piece only partly covers can hold the background's depth (Cycles takes depth where alpha passes
    # half): it takes its nearest neighbour's instead.
    raw = lf.channel(layers, "Depth", "Z")[:, :, 0]
    depth = (raw - DISTANCE) * scale
    known = covered & (raw < DISTANCE * 2)
    for _ in range(PAD * 2):
        unknown = covered & ~known
        if not unknown.any():
            break
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            near_known = np.roll(known, (dy, dx), axis=(0, 1))
            take = unknown & near_known
            depth[take] = np.roll(depth, (dy, dx), axis=(0, 1))[take]
            known = known | take
            unknown = unknown & ~take
    seen = depth[covered & known]
    near, far = float(seen.min()), float(seen.max())
    span = max(far - near, 1e-6)
    # Lossless, and 8 bits: a browser reads no more than 8 from any picture.
    lf.write_webp(os.path.join(out, f"{piece['id']}-depth.webp"), np.where(covered & known, (depth - near) / span, 1.0), quality=None)

    size = (hi - lo) * scale
    return {
        "id": piece["id"],
        "kind": piece["kind"],
        "objects": piece["objects"],
        "cellsPerKitUnit": round(scale, 6),
        "pixels": [width, height],
        "ground": [-left, top],  # where the piece's ground point falls, in pixels from the picture's top left
        "depth": {"near": round(near, 5), "far": round(far, 5)},
        "cells": [round(float(size[0]), 4), round(float(size[2]), 4), round(float(size[1]), 4)],  # the game's x, y, z
    }


# The proxy shapes: the factory's own, made from a piece's box (in cells, its ground point at the origin, z up here).

def ellipsoid(bm, middle, radii, subdivisions=2):
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(middle) @ Matrix.Diagonal((*radii, 1.0)), verts=made["verts"])


def cone(bm, x, y, base, top, radius, segments):
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=0.0, depth=top - base)
    bmesh.ops.translate(bm, vec=Vector((x, y, (base + top) / 2)), verts=made["verts"])


def cylinder(bm, middle, radius, length, along_x, segments):
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=length)
    turn = Matrix.Rotation(math.pi / 2, 4, "Y" if along_x else "X")
    bmesh.ops.transform(bm, matrix=Matrix.Translation(middle) @ turn, verts=made["verts"])


def build_proxy(piece, kind, parts, scale):
    """The piece's proxy mesh. `parts` maps each of its kit objects to its world box (lo, hi)."""
    lo = np.min([p[0] for p in parts.values()], axis=0)
    hi = np.max([p[1] for p in parts.values()], axis=0)
    origin = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])

    def cells(v):
        return (np.array(v) - origin) * scale

    bm = bmesh.new()
    a, b = cells(lo), cells(hi)
    size = b - a
    middle = Vector((a + b) / 2)
    shape = kind["proxy"]
    if shape == "cone":
        leaves = next(v for name, v in parts.items() if "Leaves" in name)
        trunk = next(v for name, v in parts.items() if "Trunk" in name)
        la, lb = cells(leaves[0]), cells(leaves[1])
        ta, tb = cells(trunk[0]), cells(trunk[1])
        cone(bm, (la[0] + lb[0]) / 2, (la[1] + lb[1]) / 2, la[2], lb[2], 0.45 * ((lb[0] - la[0]) + (lb[1] - la[1])) / 2, 10)
        trunk_radius = 0.18 * ((tb[0] - ta[0]) + (tb[1] - ta[1])) / 2
        made = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=trunk_radius, radius2=trunk_radius * 0.8, depth=la[2] + 0.1 * (lb[2] - la[2]))
        bmesh.ops.translate(bm, vec=Vector(((ta[0] + tb[0]) / 2, (ta[1] + tb[1]) / 2, (la[2] + 0.1 * (lb[2] - la[2])) / 2)), verts=made["verts"])
    elif shape == "ellipsoid":
        ellipsoid(bm, middle, size / 2 * 0.95)
    elif shape == "dome":
        ellipsoid(bm, Vector((middle.x, middle.y, 0.0)), (size[0] / 2 * 0.9, size[1] / 2 * 0.9, size[2] * 0.95))
    elif shape == "cylinder":
        along_x = size[0] >= size[1]
        length = size[0] if along_x else size[1]
        radius = (size[2] + (size[1] if along_x else size[0])) / 4 * 0.95
        cylinder(bm, middle, radius, length * 0.97, along_x, 10)
    else:
        raise ValueError(f"no proxy shape {shape!r} for {piece['id']}")
    mesh = bpy.data.meshes.new(piece["id"])
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = shape != "cone"
    obj = bpy.data.objects.new(piece["id"], mesh)
    return obj


def main():
    config_path, out, scratch, *only = lf.args()
    config = lf.read_json(config_path)
    os.makedirs(out, exist_ok=True)
    os.makedirs(scratch, exist_ok=True)
    scene = bpy.context.scene
    missing = [name for piece in config["pieces"] for name in piece["objects"] if name not in bpy.data.objects]
    if missing:
        raise KeyError(f"the kit has no {', '.join(missing)}")

    # One scale per kind, from flatten.json's size for it, so the kind's pieces keep the kit's own variety.
    points = {p["id"]: world_points([bpy.data.objects[n] for n in p["objects"]]) for p in config["pieces"]}
    scales = {}
    for name, kind in config["kinds"].items():
        measures = [measure(points[p["id"]], kind["along"]) for p in config["pieces"] if p["kind"] == name]
        scales[name] = kind["cells"] / statistics.median(measures)

    view = lf.GameCamera(config["camera"]["elevation"], config["camera"]["azimuth"])
    camera = bpy.data.objects.new("flatten-camera", bpy.data.cameras.new("flatten-camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    lf.use_cycles(scene, 64)
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.render.image_settings.color_depth = "32"
    scene.render.image_settings.exr_codec = "ZIP"
    scene.cycles.max_bounces = 0
    scene.cycles.transmission_bounces = 0
    layer = scene.view_layers[0]
    layer.use_pass_combined = True
    layer.use_pass_diffuse_color = True
    layer.use_pass_normal = True
    layer.use_pass_z = True
    layer.pass_alpha_threshold = 0.5

    records = []
    for piece in config["pieces"]:
        if only and piece["id"] not in only:
            continue
        objects = [bpy.data.objects[n] for n in piece["objects"]]
        records.append(render_piece(scene, camera, view, piece, objects, scales[piece["kind"]], config["pixelsPerCell"], scratch, out))
        print(f"flattened {piece['id']}: {records[-1]['pixels'][0]} x {records[-1]['pixels'][1]} px")
    lf.write_json(os.path.join(scratch, "pieces.json"), records)

    # Every piece's proxy, always, into one GLB: only these shapes are selected for the export.
    for obj in scene.objects:
        obj.select_set(False)
    proxies = bpy.data.collections.new("proxies")
    scene.collection.children.link(proxies)
    for piece in config["pieces"]:
        parts = {n: box(world_points([bpy.data.objects[n]])) for n in piece["objects"]}
        obj = build_proxy(piece, config["kinds"][piece["kind"]], parts, scales[piece["kind"]])
        proxies.objects.link(obj)
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(out, "proxies.glb"),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="NONE",
        export_animations=False,
        export_extras=False,
    )
    print(f"wrote proxies.glb: {len(config['pieces'])} shapes")


main()
