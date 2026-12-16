# The forest spirit: the player's little child-form spirit, who floats to where she taps and acts there.
# A big round head in a soft petal hood with a leaf sprouting from it, big eyes with a shine, and a pale glowing robe that tapers to a point below
# with no legs, so it reads as floating. The hood's leaf tip and the hem sway; the float and bob are the game's.
#   pnpm art make forest-spirit
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

spirit = lf.Model("forest-spirit", **lf.STYLE["sizes"]["forest-spirit"])

# Facing +X, its hem's tip on the ground, in modelling units about 0.7 tall; the library fits it to 0.7 cells.
spirit.part("hem", (-0.01, 0, 0.08), (0.06, 0.06, 0.10), "spirit-glow")
spirit.part("robe", (-0.01, 0, 0.20), (0.14, 0.135, 0.12), "spirit-glow")
spirit.part("arm_l", (0.04, 0.17, 0.25), (0.045, 0.04, 0.075), "spirit-glow", rotation=lf.tilt((1, 0, 0), -65))
spirit.part("arm_r", (0.04, -0.17, 0.25), (0.045, 0.04, 0.075), "spirit-glow", rotation=lf.tilt((1, 0, 0), 65))
spirit.part("head", (0.03, 0, 0.42), (0.16, 0.165, 0.15), "cream")
spirit.part("hood", (-0.07, 0, 0.47), (0.15, 0.17, 0.15), "petal-pink")
spirit.part("leaf", (-0.08, 0, 0.66), (0.065, 0.03, 0.14), "spirit-leaf", rotation=lf.tilt((0, 1, 0), -25))
spirit.fuse()

spirit.fur({"leaf": 0.004, "hood": 0.008})
spirit.decimate()

# Big dark eyes, each with a white shine, and rosy cheeks: nothing on the face smaller than the eyes.
for side in (1, -1):
    spirit.detail("eye", (0.176, 0.065 * side, 0.43), (0.022, 0.032, 0.042), "eye-dark")
    spirit.detail("shine", (0.193, 0.072 * side, 0.448), (0.008, 0.011, 0.011), "shine", subdivisions=1)
    spirit.detail("cheek", (0.165, 0.11 * side, 0.375), (0.018, 0.034, 0.026), "cheek-blush", subdivisions=1)


# The face shows cream out of the hood: the hood's front below its brim goes to the head's colour.
def face(part, centre, normal):
    return "cream" if part.name == "hood" and centre.x > 0.03 and centre.z < 0.5 else None


# The hood's leaf tip and the tapering hem sway; the rest moves only by its instance transform.
def sway(part, point):
    if part.name in ("hood", "leaf"):
        return (point.z - 0.5) / 0.3
    return (0.14 - point.z) / 0.14


spirit.paint(face)
lf.export(lf.out_path("forest-spirit.glb"), {"default": spirit.finish(sway=sway)})
