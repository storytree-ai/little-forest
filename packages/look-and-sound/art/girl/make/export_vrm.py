import json
import os
import sys

import bpy
import numpy as np

OUT = sys.argv[sys.argv.index("--") + 1]
rig = bpy.data.objects["girl"]
body = bpy.data.objects["girl_body"]
facts = json.load(open(os.path.join(OUT, "girl.json")))
ext = rig.data.vrm_addon_extension
ext.spec_version = "1.0"
human = ext.vrm1.humanoid.human_bones
ext.vrm1.humanoid.human_bones.initial_automatic_bone_assignment = False
FINGERS = {"index": "index", "middle": "middle", "ring": "ring", "pinky": "little"}
PLACES = {"hips": "pelvis", "spine": "spine_01", "chest": "spine_02", "upper_chest": "spine_03", "neck": "neck_01", "head": "head"}
for side, s in (("left", "l"), ("right", "r")):
    PLACES.update({
        f"{side}_upper_leg": f"thigh_{s}", f"{side}_lower_leg": f"calf_{s}", f"{side}_foot": f"foot_{s}", f"{side}_toes": f"ball_{s}",
        f"{side}_shoulder": f"clavicle_{s}", f"{side}_upper_arm": f"upperarm_{s}", f"{side}_lower_arm": f"lowerarm_{s}", f"{side}_hand": f"hand_{s}",
        f"{side}_thumb_metacarpal": f"thumb_01_{s}", f"{side}_thumb_proximal": f"thumb_02_{s}", f"{side}_thumb_distal": f"thumb_03_{s}",
    })
    for mine, theirs in FINGERS.items():
        for n, part in enumerate(("proximal", "intermediate", "distal"), 1):
            PLACES[f"{side}_{theirs}_{part}"] = f"{mine}_0{n}_{s}"
for place, bone in PLACES.items():
    getattr(human, place).node.bone_name = bone

groups = {g.index: g.name for g in body.vertex_groups}


def girth(bone, part=0.62):
    b = rig.data.bones[bone]
    a, d = np.array(b.head_local), np.array(b.tail_local) - np.array(b.head_local)
    long = np.linalg.norm(d)
    d /= long
    away = []
    for v in body.data.vertices:
        if any(groups[g.group] == bone and g.weight > 0.6 for g in v.groups):
            q = np.array(v.co) - a
            t = q @ d
            if 0 < t < long:
                away.append(np.linalg.norm(q - t * d))
    return float(np.quantile(away, part)) if away else 0.03


spring = ext.spring_bone1
spring.initial_automatic_spring_bone_assignment = False
chosen = {}


def collider(bone, radius, start=0.0, end=1.0, side=(0, 0), ball=False):
    bpy.ops.vrm.add_spring_bone1_collider(armature_object_name=rig.name)
    c = spring.colliders[-1]
    c.node.bone_name = bone
    long = rig.data.bones[bone].length
    if ball:
        c.shape_type = "Sphere"
        c.shape.sphere.offset = (side[0], long * start, side[1])
        c.shape.sphere.radius = radius
    else:
        c.shape_type = "Capsule"
        c.shape.capsule.offset = (side[0], long * start, side[1])
        c.shape.capsule.tail = (side[0], long * end, side[1])
        c.shape.capsule.radius = radius
    return c.uuid


def group(name, members):
    bpy.ops.vrm.add_spring_bone1_collider_group(armature_object_name=rig.name)
    g = spring.collider_groups[-1]
    g.vrm_name = name
    for uuid in members:
        bpy.ops.vrm.add_spring_bone1_collider_group_collider(armature_object_name=rig.name, collider_group_index=len(spring.collider_groups) - 1)
        g.colliders[-1].collider_uuid = uuid
    return g.uuid


size = facts["tall"] / 0.98
radii = {b: girth(b) for b in ("thigh_l", "calf_l", "upperarm_l", "spine_03", "spine_02", "pelvis")}
print("RADII", radii)
legs = group("legs", [collider(f"{b}_{s}", radii[f"{b}_l"] * k, start) for s in "lr" for b, k, start in (("thigh", 0.96, 0.18), ("calf", 0.95, 0.0))])
trunk = group("trunk", [
    collider("spine_03", 0.062 * size, -0.1, 0.9),
    collider("spine_02", 0.060 * size),
    collider("neck_01", 0.034 * size),
    collider("upperarm_l", 0.040 * size, 0.0, 0.6),
    collider("upperarm_r", 0.040 * size, 0.0, 0.6),
    collider("clavicle_l", 0.036 * size),
    collider("clavicle_r", 0.036 * size),
])


def chain(prefix, k, joints, touches, settings):
    bpy.ops.vrm.add_spring_bone1_spring(armature_object_name=rig.name)
    at = len(spring.springs) - 1
    s = spring.springs[at]
    s.vrm_name = f"{prefix}_{k}"
    names = [f"{prefix}_{k}_{j}" for j in range(joints)] + [f"{prefix}_{k}_end"]
    for j, name in enumerate(names):
        bpy.ops.vrm.add_spring_bone1_spring_joint(armature_object_name=rig.name, spring_index=at, guess_properties=False)
        one = s.joints[-1]
        one.node.bone_name = name
        t = j / joints
        one.hit_radius = settings["thick"] * size
        one.stiffness = settings["stiff"][0] + (settings["stiff"][1] - settings["stiff"][0]) * t
        one.gravity_power = settings["heavy"]
        one.gravity_dir = (0, 0, -1)
        one.drag_force = settings["drag"]
    for uuid in touches:
        bpy.ops.vrm.add_spring_bone1_spring_collider_group(armature_object_name=rig.name, spring_index=at)
        s.collider_groups[-1].collider_group_uuid = uuid


for k in range(facts["hair_chains"]):
    chain("hair", k, facts["hair_joints"], [trunk], {"thick": 0.014, "stiff": (0.9, 0.35), "heavy": 0.12, "drag": 0.35})
for k in range(facts["skirt"]["chains"]):
    chain("skirt", k, facts["skirt"]["joints"], [legs], {"thick": 0.012, "stiff": (1.0, 0.5), "heavy": 0.10, "drag": 0.4})

meta = ext.vrm1.meta
meta.vrm_name = "Forest spirit trial"
if not meta.authors:
    meta.authors.add()
meta.authors[0].value = "Little Forest trial"
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "girl-rigged.blend"))
done = bpy.ops.export_scene.vrm(filepath=os.path.join(OUT, "girl.vrm"), armature_object_name=rig.name, ignore_warning=True)
print("EXPORT", done, os.path.getsize(os.path.join(OUT, "girl.vrm")) if os.path.exists(os.path.join(OUT, "girl.vrm")) else "missing")
