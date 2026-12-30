# The ground's surface, made by the factory itself (no kit file: the kit has no ground), aimed at the natural,
# painterly ground of Mick's two targets (ADR-0030 D1): grass brushed in swirling strokes, its colour drifting from
# green to olive with a little sand, and a fine grain for the closer camera. Run in headless Blender (numpy and
# OpenImageIO come with it), by `pnpm art flatten`:
#
#   blender -b --factory-startup --python ground.py -- <flatten.json> <out folder>
#
# storytree 0.2 found what makes such a ground read (docs/research/chapter2-land-idiom-2026-08-27 in its repository):
# a slow colour drift for the overview, not cells (a Voronoi reads as continents); strokes for the painterly look; a
# fine grain octave that carries the zoom; and a warm red in the greens so they never go mint. This rebuilds that
# method in its own way, none of 0.2's code: the strokes are white noise smeared along a swirling flow (a line
# integral convolution), and every field is made in Fourier space, so the tile repeats without a seam.
#
# It writes ground-colour.webp (the colour, square, the record's cells across at its pixels per cell) and
# ground-normal.webp (the surface's facing in the game's axes, n * 0.5 + 0.5: the picture's right is +x, its down +z,
# up is +y), both tiling seamlessly, top down.
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lf_flat as lf  # noqa: E402

# The colours, warm-leaning greens through olive to a dry sand, as the targets show them (sRGB).
DRIFT = [
    (0.00, (104, 142, 90)),
    (0.35, (122, 158, 106)),
    (0.60, (134, 154, 102)),
    (0.82, (148, 150, 108)),
    (1.00, (184, 176, 140)),
]


def field(rng, n, cells, wavelength, falloff=2.0):
    """A smooth random field of unit spread that tiles: white noise kept to wavelengths near `wavelength` cells."""
    freq = np.fft.fftfreq(n) * n / cells  # cycles per cell
    fx, fy = np.meshgrid(freq, freq)
    f = np.hypot(fx, fy)
    shape = np.exp(-((f * wavelength) ** falloff))
    shape[0, 0] = 0
    smooth = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * shape))
    return smooth / smooth.std()


def sample(image, x, y):
    """Bilinear sample of a tiling image at pixel positions x, y (wrapping)."""
    n = image.shape[0]
    x0, y0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - x0, y - y0
    x0, y0 = x0 % n, y0 % n
    x1, y1 = (x0 + 1) % n, (y0 + 1) % n
    top = image[y0, x0] * (1 - fx) + image[y0, x1] * fx
    bottom = image[y1, x0] * (1 - fx) + image[y1, x1] * fx
    return top * (1 - fy) + bottom * fy


def strokes(rng, n, cells, per_cell, length_cells, swirl_cells):
    """Brush strokes: fine noise smeared along a swirling flow, the flow the curl of a slow field so it has no
    sources or sinks and its streams curl round each other."""
    potential = field(rng, n, cells, swirl_cells)
    flow_y, flow_x = np.gradient(potential)
    vx, vy = flow_y, -flow_x  # the curl: along the potential's contours
    speed = np.maximum(np.hypot(vx, vy), 1e-9)
    vx, vy = vx / speed, vy / speed
    grain = field(rng, n, cells, 5.0 / per_cell, falloff=1.0)
    steps = max(4, int(length_cells * per_cell / 2))
    total = grain.copy()
    weight = np.ones_like(grain)
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float64)
    for sign in (1.0, -1.0):
        px, py = xs.copy(), ys.copy()
        for step in range(1, steps + 1):
            px += sign * sample(vx, px, py)
            py += sign * sample(vy, px, py)
            w = 1.0 - step / (steps + 1)  # a soft brush: the stroke fades along its length
            total += w * sample(grain, px, py)
            weight += w
    smeared = total / weight
    return smeared / smeared.std()


def ramp(t, stops):
    t = np.clip(t, 0.0, 1.0)
    out = np.zeros(t.shape + (3,))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        inside = (t >= a) & (t <= b)
        u = ((t - a) / (b - a))[inside][:, None]
        out[inside] = (np.array(ca) * (1 - u) + np.array(cb) * u) / 255.0
    return out


def main():
    config_path, out = lf.args()[:2]
    ground = lf.read_json(config_path)["ground"]
    cells, per_cell = ground["cells"], ground["pixelsPerCell"]
    n = cells * per_cell
    rng = np.random.default_rng(31)

    drift = field(rng, n, cells, 3.0)  # the slow colour drift, a few patches a tile
    patches = field(rng, n, cells, 1.2)  # smaller tufts of a different green
    brushed = strokes(rng, n, cells, per_cell, length_cells=0.6, swirl_cells=3.2)
    grain = field(rng, n, cells, 0.6 / per_cell, falloff=1.0)

    t = 0.42 + 0.17 * drift + 0.07 * patches + 0.02 * brushed
    colour = ramp(t, DRIFT)
    colour *= (1.0 + 0.03 * brushed + 0.015 * grain)[:, :, None]
    colour[:, :, 0] *= 1.0 + 0.02 * patches  # a touch warmer where the tufts are, never mint
    lf.write_webp(os.path.join(out, "ground-colour.webp"), np.clip(colour, 0, 1), quality=80)

    # Its relief: the strokes raised a little, with the grain on top. Slopes in cells per cell, wrapped at the edges.
    height = (0.008 * brushed + 0.004 * grain + 0.02 * patches) / per_cell * 40
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) / 2 * per_cell
    dz = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) / 2 * per_cell
    normal = np.stack([-dx, np.ones_like(dx), -dz], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    lf.write_webp(os.path.join(out, "ground-normal.webp"), normal * 0.5 + 0.5, quality=80)
    print(f"made the ground: {n} x {n} px, {cells} cells across, tiling; steepest {math.degrees(math.acos(normal[:, :, 1].min())):.1f} degrees")


main()
