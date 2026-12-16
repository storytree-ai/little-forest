# The forest spirit: the player's little child-form spirit, who floats to where she taps and acts there.
# A little ghost, a soft lavender shadow: a big round head that flows down into a body with stubby arms and a wispy
# hem whose three tails curl away behind it, with no legs, so it reads as floating. Big eyes with a shine and rosy
# cheeks keep it a friendly child; a small leaf at its crown keeps it the forest's. The tails and the leaf sway; the
# float and bob are the game's.
#   pnpm art make forest-spirit
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

spirit = lf.Model("forest-spirit", **lf.STYLE["sizes"]["spirit"])

# Facing +X, its hem on the ground, in modelling units about 0.7 tall; the library fits it to 0.7 cells.
spirit.part("head", (0.0, 0, 0.47), (0.175, 0.175, 0.16), "petal-violet")
spirit.part("body", (-0.01, 0, 0.27), (0.15, 0.15, 0.15), "petal-violet")
spirit.part("arm_l", (0.03, 0.165, 0.30), (0.04, 0.05, 0.06), "petal-violet", rotation=lf.tilt((1, 0, 0), -55))
spirit.part("arm_r", (0.03, -0.165, 0.30), (0.04, 0.05, 0.06), "petal-violet", rotation=lf.tilt((1, 0, 0), 55))
# A wispy hem: the body flares into a soft skirt, scalloped all round, with one longer tail trailing away behind.
spirit.part("skirt", (-0.02, 0, 0.11), (0.17, 0.17, 0.07), "petal-violet")
for i in range(7):
    turn = lf.math.radians(360 * i / 7)
    spirit.part(f"hem_{i}", (-0.02 + 0.15 * lf.math.cos(turn), 0.15 * lf.math.sin(turn), 0.06), (0.05, 0.05, 0.06), "petal-violet")
spirit.part("tail", (-0.21, 0, 0.12), (0.1, 0.05, 0.05), "petal-violet", rotation=lf.tilt((0, 1, 0), 25))
spirit.part("leaf", (-0.03, 0, 0.66), (0.05, 0.025, 0.09), "spirit-leaf", rotation=lf.tilt((0, 1, 0), -20))
spirit.fuse()

spirit.fur({"leaf": 0.003}, default=0.004)
spirit.decimate()

# Big dark eyes, each with a white shine, and rosy cheeks: nothing on the face smaller than the eyes.
for side in (1, -1):
    spirit.detail("eye", (0.148, 0.068 * side, 0.48), (0.024, 0.036, 0.048), "eye-dark")
    spirit.detail("shine", (0.168, 0.076 * side, 0.5), (0.009, 0.012, 0.012), "shine", subdivisions=1)
    spirit.detail("cheek", (0.138, 0.112 * side, 0.415), (0.018, 0.034, 0.024), "cheek-blush", subdivisions=1)


# The tails and the leaf sway; the head and body move only by the instance transform.
def sway(part, point):
    if part.name == "leaf":
        return (point.z - 0.56) / 0.17
    if part.name in ("tail", "skirt") or part.name.startswith("hem"):
        return (0.16 - point.z) / 0.16
    return 0.0


spirit.paint()
lf.export(lf.out_path("forest-spirit.glb"), {"default": spirit.finish(sway=sway)})
