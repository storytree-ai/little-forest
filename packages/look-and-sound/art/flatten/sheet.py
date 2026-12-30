# The flattened pieces' contact sheet and a little scene of them at the game's camera, for looking (pnpm art flatten
# runs it last). Run in headless Blender with no kit open: it reads only what flatten.py and ground.py wrote.
#
#   blender -b --factory-startup --python sheet.py -- <flatten.json> <out folder> <scratch folder>
#
# contact-sheet.png: a column per piece, at half the pictures' scale so sizes compare truly, and four rows: the colour
# lit from the game's sun by its normal map, with its proxy shape's outline drawn over it; the colour alone; the
# normal map; the depth map. scene.webp: the ground at the game's camera and framing, the pieces stood on it, each
# piece's proxy shape casting its shadow on the ground (the shapes themselves unseen), and each picture lit by its
# normal map from the same sun (a WebP, being large and painterly).
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lf_flat as lf  # noqa: E402

# The game's sun (meadow-stage.ts), in the game's y-up axes and in Blender's.
SUN_GAME = np.array([-6.0, 12.0, 4.0]) / np.linalg.norm([-6.0, 12.0, 4.0])
SUN_BLENDER = Vector((-6.0, -4.0, 12.0)).normalized()
AMBIENT, DIRECT = 0.62, 0.55
# The scene's frame: the game's 14 cells across a 1280 x 800 screen, at 128 pixels a cell.
SCENE_PER_CELL = 128
SCENE_CELLS = 14
SCENE_SIZE = (SCENE_CELLS * SCENE_PER_CELL, SCENE_CELLS * SCENE_PER_CELL * 800 // 1280)
BACKGROUND = np.array([0.93, 0.93, 0.9])
OUTLINE = np.array([0.9, 0.1, 0.55])
GAP = 16


def lit(colour, normal, shadow=1.0):
    """Colour under the game's sun and sky, from a normal map in the game's axes (n * 0.5 + 0.5)."""
    n = normal[:, :, :3] * 2 - 1
    facing = np.clip(np.tensordot(n, SUN_GAME, axes=([2], [0])), 0, 1)
    return colour[:, :, :3] * (AMBIENT + DIRECT * facing * shadow)[:, :, None]


def half(picture):
    """A picture at half size, averaging 2 x 2 (colour weighted by alpha when it has one)."""
    h, w = picture.shape[0] // 2 * 2, picture.shape[1] // 2 * 2
    p = picture[:h, :w]
    if p.shape[2] == 4:
        a = p[:, :, 3:4]
        rgb = (p[:, :, :3] * a).reshape(h // 2, 2, w // 2, 2, 3).sum(axis=(1, 3))
        alpha = a.reshape(h // 2, 2, w // 2, 2, 1).sum(axis=(1, 3))
        return np.dstack([rgb / np.maximum(alpha, 1e-6), alpha / 4])
    return p.reshape(h // 2, 2, w // 2, 2, p.shape[2]).mean(axis=(1, 3))


def over(canvas, picture, x, y):
    """Lays an RGBA picture over an RGB canvas with its top left at (x, y), clipped to the canvas."""
    h, w = picture.shape[:2]
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, canvas.shape[1]), min(y + h, canvas.shape[0])
    if x0 >= x1 or y0 >= y1:
        return
    p = picture[y0 - y:y1 - y, x0 - x:x1 - x]
    a = p[:, :, 3:4]
    canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1 - a) + p[:, :, :3] * a


def outline(mask):
    inside = mask > 0.5
    edge = np.zeros_like(inside)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
        edge |= inside & ~np.roll(inside, (dy, dx), axis=(0, 1))
    return edge


def fresh_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)
    scene = bpy.context.scene
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene, camera


def proxy_masks(config, pieces, out, scratch):
    """Each piece's proxy shape seen alone through the piece's own framing: its silhouette, to outline on the sheet."""
    scene, camera = fresh_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(out, "proxies.glb"))
    proxies = {obj.name: obj for obj in scene.objects if obj.type == "MESH"}
    view = lf.GameCamera(config["camera"]["elevation"], config["camera"]["azimuth"])
    lf.use_cycles(scene, 4)
    scene.render.film_transparent = True
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    per_cell = config["pixelsPerCell"]
    masks = {}
    for piece in pieces:
        for name, obj in proxies.items():
            obj.hide_render = name != piece["id"]
        w, h = piece["pixels"]
        left, top = -piece["ground"][0], piece["ground"][1]
        middle = view.right * ((left + w / 2) / per_cell) + view.up * ((top - h / 2) / per_cell)
        scene.render.resolution_x, scene.render.resolution_y = w, h
        view.place(camera, middle, w / per_cell, h / per_cell)
        scene.render.filepath = os.path.join(scratch, f"{piece['id']}-proxy.png")
        bpy.ops.render.render(write_still=True)
        masks[piece["id"]] = lf.read_picture(scene.render.filepath)[:, :, 3]
    return masks


def contact_sheet(pieces, out, masks):
    columns = []
    for piece in pieces:
        colour = lf.read_picture(os.path.join(out, f"{piece['id']}-colour.webp"))
        normal = lf.read_picture(os.path.join(out, f"{piece['id']}-normal.webp"))
        depth = lf.read_picture(os.path.join(out, f"{piece['id']}-depth.webp"))[:, :, 0]
        alpha = colour[:, :, 3:4]
        shaded = np.dstack([lit(colour, normal), alpha])
        shaded[outline(masks[piece["id"]]), :] = np.append(OUTLINE, 1.0)
        grey = np.dstack([np.repeat(depth[:, :, None], 3, axis=2), alpha])
        columns.append([half(p) for p in (shaded, colour, np.dstack([normal[:, :, :3], alpha]), grey)])
    row_heights = [max(c[r].shape[0] for c in columns) for r in range(4)]
    width = sum(c[0].shape[1] for c in columns) + GAP * (len(columns) + 1)
    height = sum(row_heights) + GAP * 5
    canvas = np.ones((height, width, 3)) * BACKGROUND
    x = GAP
    for column in columns:
        y = GAP
        for r, picture in enumerate(column):
            over(canvas, picture, x, y + row_heights[r] - picture.shape[0])  # stood on the row's floor
            y += row_heights[r] + GAP
        x += column[0].shape[1] + GAP
    lf.write_png(os.path.join(out, "contact-sheet.png"), canvas)


def layout(config):
    """Where the scene stands each piece, in cells on the ground (the game's x and z, the frame's middle at 0, 0):
    groves of pines at the back, rocks, logs, ferns and bushes scattered, each piece at least once."""
    rng = np.random.default_rng(7)
    by_kind = {}
    for piece in config["pieces"]:
        by_kind.setdefault(piece["kind"], []).append(piece["id"])
    spots = []

    def free(x, z, room):
        return all(math.hypot(x - sx, z - sz) >= room + sr for sx, sz, _, sr in spots)

    def place(kind, count, room, centre=None, spread=None):
        for i in range(count * 40):
            if count == 0:
                break
            if centre is None:
                x, z = rng.uniform(-7, 7), rng.uniform(-7, 7)
            else:
                x, z = rng.normal(centre[0], spread), rng.normal(centre[1], spread)
            if free(x, z, room):
                ids = by_kind[kind]
                spots.append((x, z, ids[len([s for s in spots if s[2] in ids]) % len(ids)], room))
                count -= 1

    for centre in ((-3.5, -3.0), (3.0, -4.0), (-5.0, 2.5), (5.5, 1.0)):
        place("pine", 3, 0.75, centre, 0.9)
    place("boulder", 6, 0.45)
    place("stone-heap", 4, 0.6)
    place("log", 3, 0.7)
    place("bush", 5, 0.5)
    place("fern", 8, 0.4)
    return [(x, z, piece_id) for x, z, piece_id, _ in spots]


def scene_picture(config, pieces, out, scratch):
    """The ground at the game's camera with the pieces stood on it, their proxies casting shadows."""
    scene, camera = fresh_scene()
    view = lf.GameCamera(config["camera"]["elevation"], config["camera"]["azimuth"])
    width, height = SCENE_SIZE
    scene.render.resolution_x, scene.render.resolution_y = width, height
    view.place(camera, Vector((0, 0, 0)), width / SCENE_PER_CELL, height / SCENE_PER_CELL)

    # Light on a white ground, with every proxy casting a shadow and none seen: the sun's share where it falls.
    bpy.ops.mesh.primitive_plane_add(size=80)
    ground = bpy.context.object
    white = bpy.data.materials.new("white")
    white.diffuse_color = (1, 1, 1, 1)
    ground.data.materials.append(white)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.0
    sun.data.angle = math.radians(4)
    sun.rotation_mode = "QUATERNION"
    sun.rotation_quaternion = (-SUN_BLENDER).to_track_quat("-Z", "Y")
    scene.collection.objects.link(sun)
    bpy.ops.import_scene.gltf(filepath=os.path.join(out, "proxies.glb"))
    proxies = {obj.name: obj for obj in scene.objects if obj.type == "MESH" and obj is not ground}
    stood = layout(config)
    for x, z, piece_id in stood:
        copy = proxies[piece_id].copy()
        copy.location = (x, -z, 0)
        copy.visible_camera = False
        scene.collection.objects.link(copy)
    for obj in proxies.values():
        obj.hide_render = True
    lf.use_cycles(scene, 64)
    scene.world = bpy.data.worlds.new("dark")
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.cycles.max_bounces = 0  # direct light only
    scene.render.filepath = os.path.join(scratch, "scene-light.exr")
    bpy.ops.render.render(write_still=True)
    light = lf.channel(lf.read_layers(scene.render.filepath), "Combined", "R")[:, :, 0]
    shadow = np.clip(light / np.percentile(light, 99), 0, 1)

    # The ground's colour and facing at each pixel: where its ray meets the ground, from the tiling pictures.
    tile_colour = lf.read_picture(os.path.join(out, "ground-colour.webp"))
    tile_normal = lf.read_picture(os.path.join(out, "ground-normal.webp"))
    tile_per_cell = config["ground"]["pixelsPerCell"]
    sx = (np.arange(width) + 0.5 - width / 2) / SCENE_PER_CELL
    sy = (height / 2 - np.arange(height) - 0.5) / SCENE_PER_CELL
    sx, sy = np.meshgrid(sx, sy)
    t = -view.up.z * sy / view.toward.z
    gx = view.right.x * sx + view.up.x * sy + view.toward.x * t
    gy = view.right.y * sx + view.up.y * sy + view.toward.y * t
    col = (gx * tile_per_cell).astype(np.int64) % tile_colour.shape[1]
    row = (-gy * tile_per_cell).astype(np.int64) % tile_colour.shape[0]  # the game's z is Blender's -y
    canvas = lit(tile_colour[row, col], tile_normal[row, col], shadow)

    # The pieces, farthest first, each picture lit by its normals and stood with its ground point on its spot.
    record = {p["id"]: p for p in pieces}
    scale = SCENE_PER_CELL / config["pixelsPerCell"]
    if scale != 0.5:
        raise ValueError(f"the scene halves the pictures: it needs {SCENE_PER_CELL * 2} pixels a cell, not {config['pixelsPerCell']}")
    for x, z, piece_id in sorted(stood, key=lambda s: Vector((s[0], -s[1], 0)).dot(view.toward)):
        piece = record[piece_id]
        colour = lf.read_picture(os.path.join(out, f"{piece_id}-colour.webp"))
        normal = lf.read_picture(os.path.join(out, f"{piece_id}-normal.webp"))
        picture = half(np.dstack([lit(colour, normal), colour[:, :, 3]]))
        spot = Vector((x, -z, 0))
        px = width / 2 + spot.dot(view.right) * SCENE_PER_CELL - piece["ground"][0] * scale
        py = height / 2 - spot.dot(view.up) * SCENE_PER_CELL - piece["ground"][1] * scale
        over(canvas, picture, round(px), round(py))
    lf.write_webp(os.path.join(out, "scene.webp"), canvas)


def main():
    config_path, out, scratch = lf.args()[:3]
    config = lf.read_json(config_path)
    pieces = lf.read_json(os.path.join(scratch, "pieces.json"))
    masks = proxy_masks(config, pieces, out, scratch)
    contact_sheet(pieces, out, masks)
    scene_picture(config, pieces, out, scratch)
    print("made contact-sheet.png and scene.webp")


main()
