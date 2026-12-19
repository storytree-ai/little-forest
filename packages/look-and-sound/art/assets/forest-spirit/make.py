# The forest spirit: the player's little child-form spirit, who runs to where she taps and acts there.
# A thin, almost-2D cartoon shadow of a little girl (ADR-0032 D7): a flat cut-out in the dusky violet spirit-shadow, a
# big round head with pigtails (a ponytail side on), a little A-line dress, thin arms and legs. Big white cartoon eyes, each with a dark
# pupil and a shine, keep it a friendly child she finds at a glance. Nothing rises from the crown (ADR-0038 D1): her
# pigtails and ponytail hang low beside and behind her round head, so its top reads as a girl's, never a horn.
# Eight states: "stand", facing the camera (thin along X, its eyes on its +X face), a three-frame run seen side on
# (thin along Y, its eyes on both flat sides at the front of its head): "run-a" striding, "run-b" passing, "run-c" in
# flight; and four side-on planting frames (ADR-0038 D2), kneeling with her shins on the ground: "kneel" sitting up,
# hands on her knees, "dig" bent over, her hands down in the soil in front of her, "scoop" drawing a handful back,
# and "pat" with her hands lifted flat over the hole. The game shows one state at a time, turns the cut-out to face
# the camera and plays the run as it goes, and the planting frames as she plants.
#   pnpm art make forest-spirit
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

SIZE = lf.STYLE["sizes"]["spirit"]
SHADOW = "spirit-shadow"
# Half the cut-out's thickness, and its limbs' half widths, in modelling units (about 0.75 tall standing).
THIN = 0.028
LEG = 0.03
ARM = 0.023


class Figure:
    """One state, drawn in its own plane: u across it (forward when side on, to her left when facing), v up."""

    def __init__(self, name, side_on):
        self.name, self.side_on = name, side_on
        self.parts = []  # (name, (u, v), (ru, rv), degrees leaning toward +u, paint)
        self.eyes = []  # (u, v, scale)
        self.cheeks = []  # (u, v)

    def blob(self, name, at, radii, lean=0.0, paint=SHADOW):
        self.parts.append((name, at, radii, lean, paint))

    def limb(self, name, joints, half):
        """A thin arm or leg through its joints: a soft ellipsoid along each bone, a round one at each joint."""
        for k, (a, b) in enumerate(zip(joints, joints[1:])):
            du, dv = b[0] - a[0], b[1] - a[1]
            length = math.hypot(du, dv)
            self.blob(f"{name}{k}", ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), (half, length / 2 + half * 0.6), math.degrees(math.atan2(du, dv)))

    def top(self):
        """How tall it stands, from its lowest point, in modelling units (each ellipsoid's own upright extent)."""
        def reach(part, sign):
            _, (u, v), (ru, rv), lean, _ = part
            a = math.radians(lean)
            return v + sign * math.hypot(rv * math.cos(a), ru * math.sin(a))
        return max(reach(p, 1) for p in self.parts) - min(reach(p, -1) for p in self.parts)

    def place(self, u, v, w=0.0):
        """A point in the plane, w toward the camera, in Blender's axes."""
        return (w, u, v) if not self.side_on else (u, -w, v)

    def model(self, cells):
        m = lf.Model(f"forest-spirit-{self.name}", cells=cells, along=SIZE["along"], resolution=0.009)
        for name, (u, v), (ru, rv), lean, paint in self.parts:
            if self.side_on:
                m.part(name, (u, 0, v), (ru, THIN, rv), paint, rotation=lf.tilt((0, 1, 0), lean))
            else:
                m.part(name, (0, u, v), (THIN, ru, rv), paint, rotation=lf.tilt((1, 0, 0), -lean))
        m.fuse()
        m.decimate(room=180)
        # Big white cartoon eyes on the dark face, each a dark pupil with a shine; on both flat sides when side on.
        faces = (1, -1) if self.side_on else (1,)
        for face in faces:
            for u, v, s in self.eyes:
                m.detail("eye-white", self.place(u, v, face * (THIN + 0.002)), self._flat(0.027 * s, 0.036 * s, 0.006), "shine", subdivisions=1)
                pupil = u + (0.008 if self.side_on else 0.0)
                m.detail("eye", self.place(pupil, v - 0.004, face * (THIN + 0.007)), self._flat(0.016 * s, 0.022 * s, 0.005), "eye-dark", subdivisions=1)
                m.detail("shine", self.place(pupil + 0.006, v + 0.006, face * (THIN + 0.011)), self._flat(0.006, 0.006, 0.003), "shine", subdivisions=1)
            for u, v in self.cheeks:
                m.detail("cheek", self.place(u, v, face * (THIN + 0.003)), self._flat(0.018, 0.012, 0.004), "cheek-blush", subdivisions=1)
        m.paint()
        return m.finish()

    def _flat(self, ru, rv, rw):
        """A detail's radii: across the plane, up it, and toward the camera, in Blender's axes."""
        return (rw, ru, rv) if not self.side_on else (ru, rw, rv)


def stand():
    f = Figure("stand", side_on=False)
    f.blob("head", (0, 0.565), (0.13, 0.122))
    # A pigtail hanging each side of her head, below its widest, falling outward a little.
    for k in (1, -1):
        f.blob(f"bunch{'lr'[k < 0]}", (k * 0.145, 0.475), (0.04, 0.08), -k * 15)
    f.blob("neck", (0, 0.435), (0.03, 0.03))
    f.blob("chest", (0, 0.375), (0.068, 0.07))
    f.blob("skirt", (0, 0.295), (0.095, 0.07))
    f.blob("hem", (0, 0.24), (0.15, 0.035))
    for k in (1, -1):
        s = "lr"[k < 0]
        f.limb(f"leg{s}", [(k * 0.045, 0.24), (k * 0.05, 0.035)], LEG)
        f.blob(f"foot{s}", (k * 0.062, 0.022), (0.038, 0.022))
        f.limb(f"arm{s}", [(k * 0.07, 0.405), (k * 0.125, 0.33), (k * 0.135, 0.26)], ARM)
        f.blob(f"hand{s}", (k * 0.137, 0.25), (0.026, 0.026))
    f.eyes = [(k * 0.048, 0.575, 1.0) for k in (1, -1)]
    f.cheeks = [(k * 0.085, 0.525) for k in (1, -1)]
    return f


def runner(name, legs, arms, tail):
    """A side-on running pose: the body leaning into the run, its legs and arms through their joints."""
    f = Figure(name, side_on=True)
    f.blob("head", (0.06, 0.56), (0.122, 0.122))
    # Her ponytail, tied at the back of her head and falling behind her, swung by the run.
    f.blob("tail", tail[0], (0.04, 0.08), tail[1])
    f.blob("neck", (0.035, 0.43), (0.03, 0.03))
    f.blob("chest", (0.025, 0.37), (0.06, 0.072), 12)
    f.blob("skirt", (0.0, 0.295), (0.085, 0.07), 8)
    f.blob("hem", (-0.025, 0.24), (0.135, 0.035), -10)
    for k, joints in enumerate(legs):
        f.limb(f"leg{k}", joints, LEG)
        ankle = joints[-1]
        f.blob(f"foot{k}", (ankle[0] + 0.025, ankle[1] - 0.008), (0.038, 0.02))
    for k, joints in enumerate(arms):
        f.limb(f"arm{k}", joints, ARM)
        f.blob(f"hand{k}", joints[-1], (0.026, 0.026))
    f.eyes = [(0.125, 0.575, 1.0)]
    f.cheeks = [(0.13, 0.52)]
    return f


def kneeler(name, bend, hands):
    """A side-on kneeling pose: shins on the ground behind her, sitting back toward her heels, her upper body (the
    run's, about its hip) bent forward this many degrees, her hands through their elbows to where they reach."""
    f = Figure(name, side_on=True)
    a = math.radians(bend)

    def turn(u, v):
        du, dv = u - HIP[0], v - HIP[1]
        return (KNEEL_HIP[0] + du * math.cos(a) + dv * math.sin(a), KNEEL_HIP[1] - du * math.sin(a) + dv * math.cos(a))

    head = turn(0.06, 0.56)
    f.blob("head", head, (0.122, 0.122))
    # Her ponytail hangs down from the back of her bowed head onto her shoulders, never up from it (ADR-0038 D1).
    f.blob("tail", (head[0] - 0.1, head[1] - 0.05), (0.04, 0.08), 35)
    f.blob("neck", turn(0.035, 0.43), (0.03, 0.03))
    f.blob("chest", turn(0.025, 0.37), (0.06, 0.072), 12 + bend)
    f.blob("skirt", turn(0.0, 0.295), (0.085, 0.07), 8 + bend)
    # The dress's hem lies over her thighs.
    f.blob("hem", (KNEEL_HIP[0] + 0.035, KNEEL_HIP[1] - 0.01), (0.12, 0.04), -60)
    for k, dx in enumerate((0.0, -0.018)):
        knee, ankle = (KNEE[0] + dx, KNEE[1]), (ANKLE[0] + dx, ANKLE[1])
        f.limb(f"leg{k}", [KNEEL_HIP, knee, ankle], LEG)
        # Her foot lies flat behind her, its toes pointing back.
        f.blob(f"foot{k}", (ankle[0] - 0.025, ankle[1] - 0.008), (0.038, 0.02))
    shoulder = turn(*SHOULDER)
    for k, (dx, hand) in enumerate(zip((0.0, -0.02), hands)):
        start = (shoulder[0] + dx, shoulder[1])
        elbow = ((start[0] + hand[0]) / 2 - 0.015, (start[1] + hand[1]) / 2 - 0.015)
        f.limb(f"arm{k}", [start, elbow, hand], ARM)
        f.blob(f"hand{k}", hand, (0.026, 0.026))
    f.eyes = [(*turn(0.125, 0.575), 1.0)]
    f.cheeks = [turn(0.13, 0.52)]
    return f


HIP = (0.0, 0.25)
# Kneeling: her hip sits back over her heels, her knees forward on the ground, her shins lying back from them.
KNEEL_HIP = (-0.02, 0.13)
KNEE = (0.07, 0.035)
ANKLE = (-0.04, 0.03)
SHOULDER = (0.035, 0.405)
STATES = {
    # Striding: legs wide, the front heel down, the back foot leaving the ground; arms swung the other way.
    "run-a": runner(
        "run-a",
        legs=[[HIP, (0.085, 0.145), (0.15, 0.035)], [HIP, (-0.07, 0.15), (-0.165, 0.095)]],
        arms=[[SHOULDER, (0.1, 0.345), (0.155, 0.39)], [SHOULDER, (-0.035, 0.335), (-0.1, 0.3)]],
        tail=((-0.09, 0.51), -55),
    ),
    # Passing: the standing leg under her, the other knee coming through, its heel high behind; arms close.
    "run-b": runner(
        "run-b",
        legs=[[HIP, (0.02, 0.14), (-0.005, 0.03)], [HIP, (0.075, 0.18), (0.0, 0.12)]],
        arms=[[SHOULDER, (0.06, 0.33), (0.115, 0.355)], [SHOULDER, (-0.01, 0.33), (-0.06, 0.29)]],
        tail=((-0.075, 0.49), -30),
    ),
    # In flight: the front knee high and reaching, the back leg kicked up behind, arms wide.
    "run-c": runner(
        "run-c",
        legs=[[HIP, (0.11, 0.2), (0.125, 0.085)], [HIP, (-0.06, 0.14), (-0.175, 0.17)]],
        arms=[[SHOULDER, (0.095, 0.36), (0.16, 0.43)], [SHOULDER, (-0.04, 0.34), (-0.115, 0.285)]],
        tail=((-0.1, 0.525), -65),
    ),
    # Planting: kneeling up, her hands on her knees; then bent over to dig with her hands in the soil in front of her,
    # drawing a handful back; then patting the seed in, her hands lifted flat over the hole.
    "kneel": kneeler("kneel", 8, [(0.09, 0.085), (0.075, 0.08)]),
    "dig": kneeler("dig", 42, [(0.2, 0.03), (0.18, 0.03)]),
    "scoop": kneeler("scoop", 30, [(0.12, 0.1), (0.1, 0.09)]),
    "pat": kneeler("pat", 36, [(0.2, 0.11), (0.18, 0.1)]),
}

standing = stand()
# Every state at the standing figure's rate, so the run frames read at true relative size.
rate = SIZE["cells"] / standing.top()
models = {"stand": standing.model(SIZE["cells"])}
for name, figure in STATES.items():
    models[name] = figure.model(rate * figure.top())
lf.export(lf.out_path("forest-spirit.glb"), models)
