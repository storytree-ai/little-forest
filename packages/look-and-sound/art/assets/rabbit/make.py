# The rabbit: a soft, fluffy low-poly rabbit, the art factory's first asset and the first entry in the line-up.
# Ported onto lf_art from the art head-to-head's Blender rabbit (increment_6f64174993cf), same parts; its coat and
# belly retuned to the kit family of Mick's pictures of 0.2's pine-kit forest (increment_066265d42cd1, ADR-0030 D1),
# the face keeping its dark eyes, white shines and small pinks.
#   pnpm art make rabbit
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

rabbit = lf.Model("rabbit", category="animal", **lf.STYLE["sizes"]["rabbit"])

# Facing +X, sitting on the ground, in modelling units about 0.8 long; the library fits it to 0.75 cells.
rabbit.part("body", (-0.06, 0, 0.20), (0.27, 0.21, 0.21), "ground-dirt")
rabbit.part("belly", (0.04, 0, 0.15), (0.17, 0.15, 0.14), "ground-sand")
rabbit.part("haunch_l", (-0.13, 0.12, 0.13), (0.15, 0.09, 0.12), "ground-dirt")
rabbit.part("haunch_r", (-0.13, -0.12, 0.13), (0.15, 0.09, 0.12), "ground-dirt")
rabbit.part("head", (0.19, 0, 0.38), (0.17, 0.16, 0.15), "ground-dirt")
rabbit.part("cheek_l", (0.25, 0.07, 0.34), (0.08, 0.07, 0.065), "ground-sand")
rabbit.part("cheek_r", (0.25, -0.07, 0.34), (0.08, 0.07, 0.065), "ground-sand")
rabbit.part("foot_l", (0.14, 0.07, 0.03), (0.08, 0.045, 0.04), "ground-sand")
rabbit.part("foot_r", (0.14, -0.07, 0.03), (0.08, 0.045, 0.04), "ground-sand")
rabbit.part("hind_l", (-0.06, 0.13, 0.03), (0.13, 0.055, 0.04), "ground-sand")
rabbit.part("hind_r", (-0.06, -0.13, 0.03), (0.13, 0.055, 0.04), "ground-sand")
rabbit.part("ear_l", (0.12, 0.065, 0.62), (0.05, 0.035, 0.17), "ground-dirt", rotation=lf.tilt((1, 0, 0), -14) @ lf.tilt((0, 1, 0), -18))
rabbit.part("ear_r", (0.12, -0.065, 0.62), (0.05, 0.035, 0.17), "ground-dirt", rotation=lf.tilt((1, 0, 0), 14) @ lf.tilt((0, 1, 0), -18))
rabbit.part("tail", (-0.33, 0, 0.24), (0.085, 0.085, 0.085), "ground-sand", kind="BALL", stiffness=3.0)
rabbit.fuse()

# Fluffiest on the tail, cheeks and chest; decimating turns the roughness into a few soft tufts in the silhouette.
rabbit.fur({"tail": 0.030, "cheek_l": 0.014, "cheek_r": 0.014, "belly": 0.012})
rabbit.decimate()

# Big dark eyes, each with a white shine, and a small pink nose.
for side in (1, -1):
    rabbit.detail("eye", (0.305, 0.085 * side, 0.415), (0.022, 0.03, 0.036), "eye-dark")
    rabbit.detail("shine", (0.323, 0.088 * side, 0.43), (0.008, 0.009, 0.009), "shine", subdivisions=1)
rabbit.detail("nose", (0.355, 0, 0.36), (0.02, 0.026, 0.018), "nose-pink", subdivisions=1)


# The front of each ear goes pink.
def ear_front(part, centre, normal):
    return "ear-pink" if part.name.startswith("ear") and normal.x > 0.35 and centre.z > 0.52 else None


# The ears' tips sway a little; the body moves only by its instance transform.
def ears(part, point):
    return (point.z - 0.5) / 0.28 if part.name.startswith("ear") else 0.0


rabbit.paint(ear_front)
lf.export(lf.out_path("rabbit.glb"), {"default": rabbit.finish(sway=ears)})
