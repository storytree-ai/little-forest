import importlib
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)

AGE = 0.075
TARGETS = {
    "l-hand-scale-incr": 0.35, "r-hand-scale-incr": 0.35,
    "l-hand-fingers-diameter-incr": 0.35, "r-hand-fingers-diameter-incr": 0.35,
    "l-hand-fingers-distance-incr": 0.6, "r-hand-fingers-distance-incr": 0.6,
    "head-round": 0.5,
    "head-scale-vert-incr": 1.0, "head-scale-horiz-incr": 1.05, "head-scale-depth-incr": 1.0,
    "l-cheek-volume-incr": 0.4, "r-cheek-volume-incr": 0.4,
    "neck-scale-vert-decr": 0.35,
    "chin-height-decr": 0.5, "chin-width-decr": 0.25, "chin-bones-decr": 0.2,
    "l-lowerleg-fat-decr": 0.5, "r-lowerleg-fat-decr": 0.5,
    "l-upperleg-fat-decr": 0.3, "r-upperleg-fat-decr": 0.3,
    "l-upperarm-fat-decr": 0.3, "r-upperarm-fat-decr": 0.3,
}
SKIRT_CHAINS = 10
SKIRT_JOINTS = 4
SKIRT_AROUND = 60
SKIRT_DOWN = 12
HAIR_JOINTS = 4


def from_addon(ending, key):
    for name in list(sys.modules):
        if name.endswith(ending):
            return getattr(importlib.import_module(name), key)
    raise ValueError(ending)


Human = from_addon("mpfb.services.humanservice", "HumanService")
Target = from_addon("mpfb.services.targetservice", "TargetService")

for thing in list(bpy.data.objects):
    bpy.data.objects.remove(thing)

macro = Target.get_default_macro_info_dict()
macro.update(gender=0.0, age=AGE, muscle=0.45, weight=0.58, height=0.5, proportions=0.4)
base = Human.create_human(macro_detail_dict=macro)
for name, weight in TARGETS.items():
    Target.load_target(base, Target.target_full_path(name), weight=weight, name=name)
Target.bake_targets(base)
rig = Human.add_builtin_rig(base, "game_engine")
bpy.context.view_layer.update()

groups = {g.index: g.name for g in base.vertex_groups}
bone_names = {b.name for b in rig.data.bones}
points = np.array([base.matrix_world @ v.co for v in base.data.vertices])
in_body = np.zeros(len(points), bool)
weights = []
for v in base.data.vertices:
    mine = {}
    for g in v.groups:
        name = groups[g.group]
        if name == "body" and g.weight > 0.5:
            in_body[v.index] = True
        if name in bone_names and g.weight > 0:
            mine[name] = g.weight
    total = sum(mine.values()) or 1
    weights.append({k: w / total for k, w in mine.items()})
faces = [tuple(p.vertices) for p in base.data.polygons if all(in_body[i] for i in p.vertices)]
lowest = points[in_body][:, 2].min()
points[:, 2] -= lowest

bone_head = {b.name: np.array(rig.matrix_world @ b.head_local) - [0, 0, lowest] for b in rig.data.bones}
bone_tail = {b.name: np.array(rig.matrix_world @ b.tail_local) - [0, 0, lowest] for b in rig.data.bones}
tall = points[in_body][:, 2].max()


def share(i, *prefixes):
    return sum(w for name, w in weights[i].items() if name.startswith(prefixes))


HEAD = ("head", "neck")
ARM = ("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky")
LEG = ("thigh", "calf", "foot", "ball")

normals = np.zeros_like(points)
for f in faces:
    a, b, c = points[f[0]], points[f[1]], points[f[2]]
    n = np.cross(b - a, c - a)
    for i in f:
        normals[i] += n
normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)

hem = 0.335 * tall
hip = bone_head["thigh_l"][2]
knee = bone_head["calf_l"][2]
shoulder_z = bone_head["upperarm_l"][2]
neck_z = bone_head["neck_01"][2]
sleeve_end = {}
for s in "lr":
    a, b = bone_head[f"upperarm_{s}"], bone_head[f"lowerarm_{s}"]
    sleeve_end[s] = (a, (b - a) / np.linalg.norm(b - a), np.linalg.norm(b - a))

shade = np.empty(len(points), object)
moved = points.copy()
for i in np.flatnonzero(in_body):
    p = points[i]
    if share(i, *ARM) > 0.5:
        s = "l" if p[0] > 0 else "r"
        a, along, length = sleeve_end[s]
        t = np.dot(p - a, along) / length
        if t < 0.46:
            shade[i] = "dress"
            puff = 0.010 + 0.016 * math.sin(math.pi * min(1, max(0, (t + 0.25) / 0.71)))
            moved[i] = p + normals[i] * puff
        else:
            shade[i] = "limbs"
    elif share(i, "head") > 0.5 or share(i, *HEAD) > 0.6:
        shade[i] = "head"
    elif share(i, *LEG) > 0.35 and p[2] < hip - 0.35 * (hip - knee):
        shade[i] = "limbs"
    else:
        shade[i] = "dress"
        moved[i] = p + normals[i] * (0.007 if p[2] > hip else 0.005)


def new_mesh(name, verts, polys, material_of, weights_of):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], [tuple(p) for p in polys])
    names = sorted(set(material_of))
    for m in names:
        mesh.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
    for poly, m in zip(mesh.polygons, material_of):
        poly.material_index = names.index(m)
        poly.use_smooth = True
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    table = {}
    for i, mine in enumerate(weights_of):
        for bone, w in mine.items():
            if w > 0.002:
                table.setdefault(bone, []).append((i, w))
    for bone, rows in table.items():
        group = thing.vertex_groups.new(name=bone)
        for i, w in rows:
            group.add([i], w, "REPLACE")
    return thing


used = np.flatnonzero(in_body)
renumber = {old: new for new, old in enumerate(used)}
rank = {"limbs": 0, "head": 1, "dress": 2}
face_shade = [max((shade[i] for i in f), key=lambda s: rank[s]) for f in faces]
body = new_mesh("girl_body", moved[used], [[renumber[i] for i in f] for f in faces], face_shade, [weights[i] for i in used])

shell = bmesh.new()
shell.from_mesh(body.data)
shell.verts.ensure_lookup_table()
outside = BVHTree.FromBMesh(shell)
nose = min(v.co.y for v in shell.verts if shade[used[v.index]] == "head")
def hidden(v):
    if shade[used[v.index]] != "head" or abs(v.co.x) > 0.035 or v.co.y > nose + 0.085 or not neck_z - 0.012 < v.co.z < neck_z + 0.045:
        return False
    hit = outside.ray_cast(v.co + Vector((0, -0.0006, 0)), Vector((0, -1, 0)), 0.12)
    return hit[0] is not None and hit[3] > 0.0015
hollow = [v for v in shell.verts if hidden(v)]
print("HOLLOW", len(hollow), [round(f(getattr(v.co, a) for v in hollow), 3) for a in "xyz" for f in (min, max)] if hollow else "")
gone = {v.index for v in hollow}
kept = [old for new, old in enumerate(used) if new not in gone]
bmesh.ops.delete(shell, geom=hollow, context="VERTS")
mouth = [e for e in shell.edges if e.is_boundary]
print("RIMS", len(mouth), [round(f(getattr(v.co, a) for e in mouth for v in e.verts), 3) for a in "xyz" for f in (min, max)] if mouth else "")
filled = bmesh.ops.holes_fill(shell, edges=mouth, sides=0)["faces"]
for f in filled:
    f.material_index = body.data.materials.find("head")
print("FILLED", len(filled))
bmesh.ops.triangulate(shell, faces=filled)
shell.to_mesh(body.data)
assert len(body.data.vertices) == len(kept), (len(body.data.vertices), len(kept))
shell.free()

fingers = body.vertex_groups.new(name="keep")
for new, old in enumerate(kept):
    hand = share(old, "hand", "thumb", "index", "middle", "ring", "pinky")
    face = 1.0 if shade[old] == "head" and points[old][1] < bone_head["head"][1] - 0.02 else 0.0
    jaw = 1.0 if face and points[old][2] < neck_z + 0.03 else 0.0
    fingers.add([new], max(0.02, 0.75 * hand, 0.18 * face, 1.0 * jaw), "REPLACE")
fewer = body.modifiers.new("fewer", "DECIMATE")
fewer.ratio = 0.26
fewer.vertex_group = "keep"
fewer.invert_vertex_group = True
fewer.vertex_group_factor = 1.0
bpy.context.view_layer.objects.active = body
for thing in bpy.context.selected_objects:
    thing.select_set(False)
body.select_set(True)
bpy.ops.object.modifier_apply(modifier="fewer")
body.vertex_groups.remove(body.vertex_groups["keep"])

skull = [i for i in used if shade[i] == "head" and points[i][2] > neck_z + 0.012]
skull_set = set(skull)
tree = BVHTree.FromPolygons([Vector(p) for p in points], [f for f in faces if all(i in skull_set for i in f)])
crown = max(points[i][2] for i in skull)
front = min(points[i][1] for i in skull)
back = max(points[i][1] for i in skull)
chin = min(points[i][2] for i in skull if points[i][1] < front + 0.045)
head_tall = crown - chin
own = [i for i in used if share(i, "head") > 0.6]
tip = min((i for i in own if points[i][1] < front + 0.03), key=lambda i: points[i][2])
widest = max(abs(points[i][0]) for i in skull)
lobe = min((i for i in skull if abs(points[i][0]) > 0.94 * widest), key=lambda i: points[i][2])
jaw_line = [float(points[tip][2]), float(-points[tip][1]), float(points[lobe][2]), float(-points[lobe][1])]
centre = np.array([0.0, (front + back) / 2 + 0.004, chin + 0.56 * head_tall])

AZ, LAT = 72, 22
radii = np.zeros((LAT + 1, AZ))


def way(polar, azimuth):
    return np.array([math.sin(polar) * math.sin(azimuth), -math.sin(polar) * math.cos(azimuth), math.cos(polar)])


for r in range(LAT + 1):
    for a in range(AZ):
        d = way(math.pi * 0.80 * r / LAT, 2 * math.pi * a / AZ)
        hit = tree.ray_cast(Vector(centre + d * 0.6), Vector(-d), 0.6)
        radii[r, a] = 0.6 - hit[3] if hit[0] is not None else 0
for _ in range(3):
    for r in range(1, LAT + 1):
        empty = radii[r] <= 0.03
        radii[r][empty] = radii[r - 1][empty]
for a in range(AZ):
    turn = abs((a / AZ * 360 + 180) % 360 - 180)
    if 62 < turn < 122:
        limit = 0.082 / 0.17 * head_tall
        radii[:, a] = np.minimum(radii[:, a], limit)
for _ in range(6):
    around = (np.roll(radii, 1, 1) + np.roll(radii, -1, 1) + 2 * radii) / 4
    down = around.copy()
    down[1:-1] = (around[:-2] + around[2:] + 2 * around[1:-1]) / 4
    radii = down
radii[0] = radii[0].mean()


def radius_at(polar, azimuth):
    r = min(LAT - 1e-6, polar / (math.pi * 0.80) * LAT)
    a = (azimuth / (2 * math.pi) * AZ) % AZ
    r0, a0 = int(r), int(a) % AZ
    fr, fa = r - r0, a - int(a)
    top = radii[r0, a0] * (1 - fa) + radii[r0, (a0 + 1) % AZ] * fa
    low = radii[r0 + 1, a0] * (1 - fa) + radii[r0 + 1, (a0 + 1) % AZ] * fa
    return top * (1 - fr) + low * fr


def hairline(azimuth):
    turn = (math.degrees(azimuth) + 180) % 360 - 180
    away = abs(turn)
    ease = lambda t: t * t * (3 - 2 * t)
    tufts = 2.6 * abs(math.sin(math.radians(turn * 4.5 + 20)))
    if away < 46:
        return math.radians(70 + tufts + 4 * (away / 46) ** 2)
    if away < 72:
        return math.radians(74 + tufts * (72 - away) / 26 + 46 * ease((away - 46) / 26))
    return math.radians(120 + 14 * ease(min(1, (away - 72) / 50)))


hair_v, hair_f, hair_w = [], [], []
ROWS, COLS = 14, 72
for r in range(ROWS + 1):
    for a in range(COLS):
        azimuth = 2 * math.pi * a / COLS
        polar = hairline(azimuth) * (r / ROWS)
        away = abs((math.degrees(azimuth) + 180) % 360 - 180)
        thick = 0.017 * (1 - 0.55 * (r / ROWS) ** 3 * (1 if away < 60 else 0.2))
        back_full = 0.010 * max(0, (away - 80) / 100) * math.sin(math.pi * min(1, r / ROWS))
        hair_v.append(centre + way(polar, azimuth) * (radius_at(polar, azimuth) + thick + back_full))
        hair_w.append({"head": 1.0})
for r in range(ROWS):
    for a in range(COLS):
        b = (a + 1) % COLS
        if r == 0:
            hair_f.append((a, COLS + a, COLS + b))
        else:
            hair_f.append((r * COLS + a, (r + 1) * COLS + a, (r + 1) * COLS + b, r * COLS + b))
rim = len(hair_v)
for a in range(COLS):
    azimuth = 2 * math.pi * a / COLS
    polar = hairline(azimuth) * 0.97
    hair_v.append(centre + way(polar, azimuth) * (radius_at(polar, azimuth) - 0.004))
    hair_w.append({"head": 1.0})
for a in range(COLS):
    b = (a + 1) % COLS
    hair_f.append((ROWS * COLS + a, rim + a, rim + b, ROWS * COLS + b))

LOCKS = []
for k, turn in enumerate([97, 114, 131, 148, 165, 184, 201, 218, 235, 252, 265]):
    side = 1 if turn < 180 else -1
    middle = 1 - abs(turn - 181) / 88
    LOCKS.append({"turn": turn, "long": (0.200 + 0.075 * middle + (0.018 if k % 2 else 0)) / 0.98 * tall, "wide": 0.034 + 0.006 * middle, "curl": side * (0.9 if k % 2 else -0.6), "out": 0.35 + 0.25 * (k % 3) / 2})

chains = []
for k, lock in enumerate(LOCKS):
    azimuth = math.radians(lock["turn"])
    outward = np.array([math.sin(azimuth), -math.cos(azimuth), 0.0])
    start_polar = math.radians(38)
    path = []
    for t in np.linspace(0, 1, 8):
        polar = start_polar + (math.radians(112) - start_polar) * t
        path.append(centre + way(polar, azimuth) * (radius_at(polar, azimuth) - 0.010 + 0.026 * min(1, t * 1.6)))
    spot = path[-1]
    steps = 14
    hang = lock["long"] / steps
    sideways = np.array([math.cos(azimuth), math.sin(azimuth), 0.0])
    free = [spot]
    for s in range(1, steps + 1):
        t = s / steps
        wave = 1.0 * math.sin(t * 7.0 + k * 1.7) * min(1, t * 2.2)
        flick = max(0, t - 0.62) / 0.38
        d = np.array([0, 0, -1.0]) + outward * (0.30 * (1 - t) + 0.10 + 0.38 * math.sin(t * 6.4 + k * 2.3) * min(1, t * 2) + lock["out"] * 2.6 * flick ** 1.4) + sideways * (0.42 * wave + lock["curl"] * flick ** 1.4)
        d[2] += 1.35 * flick ** 2
        d /= np.linalg.norm(d)
        spot = spot + d * hang
        free.append(spot)
    line = path[:-1] + free
    root = len(path) - 1
    joints = [line[root - 1]] + [free[round(j * steps / HAIR_JOINTS)] for j in range(1, HAIR_JOINTS + 1)]
    names = [f"hair_{k}_{j}" for j in range(HAIR_JOINTS)] + [f"hair_{k}_end"]
    chains.append((names, joints, "head"))
    first = len(hair_v)
    SIDES = 8
    count = len(line)
    for i, p in enumerate(line):
        t = i / (count - 1)
        ahead = line[min(count - 1, i + 1)] - line[max(0, i - 1)]
        ahead /= np.linalg.norm(ahead)
        across = np.cross(ahead, outward if abs(np.dot(ahead, outward)) < 0.95 else np.array([0, 0, 1.0]))
        across /= np.linalg.norm(across)
        through = np.cross(across, ahead)
        full = math.sin(math.pi * min(1, 0.22 + t * 0.55)) if t < 0.5 else 1.0
        ramp = min(1, 0.25 + i / root * 0.75)
        width = lock["wide"] * ramp * (0.75 + 0.25 * full) * (1 - max(0, (t - 0.45) / 0.55) ** 1.6 * 0.97)
        deep = width * 0.55
        free_t = max(0.0, (i - root) / steps) * HAIR_JOINTS
        for q in range(SIDES):
            c = 2 * math.pi * q / SIDES
            hair_v.append(p + across * width * math.cos(c) + through * deep * math.sin(c))
            if i <= root - 1:
                hair_w.append({"head": 1.0})
            else:
                at = max(0.0, free_t - 0.5)
                low = min(HAIR_JOINTS - 1, int(at))
                high = min(HAIR_JOINTS - 1, low + 1)
                f = at - low
                mine = {names[low]: 1 - f}
                mine[names[high]] = mine.get(names[high], 0) + f
                if i == root:
                    mine = {"head": 0.5, names[0]: 0.5}
                hair_w.append(mine)
    for i in range(count - 1):
        for q in range(SIDES):
            n = (q + 1) % SIDES
            hair_f.append((first + i * SIDES + q, first + (i + 1) * SIDES + q, first + (i + 1) * SIDES + n, first + i * SIDES + n))
    hair_f.append(tuple(first + (count - 1) * SIDES + q for q in range(SIDES)))
hair = new_mesh("girl_hair", hair_v, hair_f, ["hair"] * len(hair_f), hair_w)

torso = [i for i in used if shade[i] == "dress" and share(i, *ARM) < 0.3]
top = bone_head["spine_03"][2] + 0.25 * (shoulder_z - bone_head["spine_03"][2])
waist = bone_head["pelvis"][2] + 0.035


def body_ring(z):
    near = np.array([points[i] for i in torso if abs(points[i][2] - z) < 0.018])
    if len(near) < 8:
        near = np.array([points[i] for i in torso if abs(points[i][2] - z) < 0.04])
    mid = np.array([0.0, (near[:, 1].min() + near[:, 1].max()) / 2])
    return mid, near[:, 0].max() + 0.010, (near[:, 1].max() - near[:, 1].min()) / 2 + 0.010


top_mid, top_x, top_y = body_ring(top)
hip_mid, hip_x, hip_y = body_ring(hip)
HEM_X, HEM_Y = 0.186 / 0.98 * tall, 0.168 / 0.98 * tall


def skirt_point(around, t):
    c, s = math.sin(around), -math.cos(around)
    z = top + (hem - top) * t
    ease = t ** 0.95
    rx = top_x + (HEM_X - top_x) * ease
    ry = top_y + (HEM_Y - top_y) * ease
    if z > hip - 0.02:
        mid, bx, by = body_ring(max(z, hip))
        rx, ry = max(rx, bx + 0.004), max(ry, by + 0.004)
    else:
        rx, ry = max(rx, hip_x + 0.004), max(ry, hip_y + 0.004)
    tuck = 0.012 * max(0, 1 - t / 0.16)
    rx, ry = rx - tuck, ry - tuck
    folds = 1 + 0.085 * max(0, t - 0.35) / 0.65 * math.cos(around * 10)
    mid_y = top_mid[1] + (hip_mid[1] - top_mid[1]) * min(1, t * 1.8)
    drop = -0.012 * abs(math.cos(around * 10)) * max(0, (t - 0.8) / 0.2)
    return np.array([rx * folds * c, mid_y + ry * folds * s, z + drop])


def skirt_t(z):
    return (top - z) / (top - hem)


chain_from = skirt_t(waist)
for k in range(SKIRT_CHAINS):
    around = 2 * math.pi * k / SKIRT_CHAINS
    joints = [skirt_point(around, chain_from + (1 - chain_from) * j / SKIRT_JOINTS) for j in range(SKIRT_JOINTS + 1)]
    chains.append(([f"skirt_{k}_{j}" for j in range(SKIRT_JOINTS)] + [f"skirt_{k}_end"], joints, "pelvis"))

skirt_v, skirt_f, skirt_w = [], [], []
for r in range(SKIRT_DOWN + 1):
    t = r / SKIRT_DOWN
    for a in range(SKIRT_AROUND):
        around = 2 * math.pi * a / SKIRT_AROUND
        p = skirt_point(around, t)
        skirt_v.append(p)
        if t <= chain_from:
            u = t / chain_from
            skirt_w.append({"spine_03": max(0, 1 - 2 * u), "spine_02": 1 - abs(2 * u - 1), "pelvis": max(0, 2 * u - 1)})
            continue
        at = (t - chain_from) / (1 - chain_from) * SKIRT_JOINTS
        pos = a / SKIRT_AROUND * SKIRT_CHAINS
        k0 = int(pos) % SKIRT_CHAINS
        k1 = (k0 + 1) % SKIRT_CHAINS
        fk = pos - int(pos)
        mine = {}
        shifted = at - 0.5
        low = max(0, min(SKIRT_JOINTS - 1, int(math.floor(shifted))))
        high = min(SKIRT_JOINTS - 1, low + 1)
        f = min(1, max(0, shifted - low))
        for k, wk in ((k0, 1 - fk), (k1, fk)):
            for j, wj in ((low, 1 - f), (high, f)):
                name = f"skirt_{k}_{j}"
                mine[name] = mine.get(name, 0) + wk * wj
        hold = max(0, 0.5 - at)
        mine = {n: w * (1 - hold) for n, w in mine.items()}
        mine["pelvis"] = mine.get("pelvis", 0) + hold
        skirt_w.append(mine)
for r in range(SKIRT_DOWN):
    for a in range(SKIRT_AROUND):
        b = (a + 1) % SKIRT_AROUND
        skirt_f.append((r * SKIRT_AROUND + a, (r + 1) * SKIRT_AROUND + a, (r + 1) * SKIRT_AROUND + b, r * SKIRT_AROUND + b))
skirt = new_mesh("girl_skirt", skirt_v, skirt_f, ["dress"] * len(skirt_f), skirt_w)

bpy.data.objects.remove(base)
rig.name = "girl"
rig.data.name = "girl"
rig.location = (0, 0, 0)
bpy.context.view_layer.objects.active = rig
for thing in bpy.context.selected_objects:
    thing.select_set(False)
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bones = rig.data.edit_bones
for b in bones:
    b.use_connect = False
heads = {b.name: (b.head.copy(), b.tail.copy()) for b in bones}
for b in bones:
    b.head = heads[b.name][0] - Vector((0, 0, lowest))
    b.tail = heads[b.name][1] - Vector((0, 0, lowest))
for names, joints, parent in chains:
    before = bones[parent]
    for j, name in enumerate(names):
        b = bones.new(name)
        b.head = Vector(joints[j])
        b.tail = Vector(joints[j + 1]) if j + 1 < len(joints) else Vector(joints[j]) + (Vector(joints[j]) - Vector(joints[j - 1])) * 0.25
        b.parent = before
        before = b
bpy.ops.object.mode_set(mode="OBJECT")
for thing in (body, hair, skirt):
    thing.parent = rig
    mod = thing.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    bpy.context.view_layer.objects.active = thing
    thing.select_set(True)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    thing.select_set(False)

facts = {
    "tall": tall, "head_tall": head_tall, "head_share": head_tall / tall, "chin": jaw_line[0], "neck": neck_z, "jaw": jaw_line, "crown": crown,
    "hem": hem, "hip": hip, "knee": knee, "top": top, "waist": waist,
    "skirt": {"around": SKIRT_AROUND, "down": SKIRT_DOWN, "chains": SKIRT_CHAINS, "joints": SKIRT_JOINTS, "pinned_rows": int(chain_from * SKIRT_DOWN) + 1},
    "hair_chains": len(LOCKS), "hair_joints": HAIR_JOINTS,
    "skirt_points": [[round(float(v[0]), 5), round(float(v[2]), 5), round(float(-v[1]), 5)] for v in skirt_v],
    "triangles": {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (body, hair, skirt)},
    "vertices": {o.name: len(o.data.vertices) for o in (body, hair, skirt)},
    "bones": len(rig.data.bones),
}
json.dump(facts, open(os.path.join(OUT, "girl.json"), "w"), indent=1, default=float)
print("FACTS", json.dumps({k: v for k, v in facts.items() if k != "skirt_points"}, default=float))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "girl.blend"))
