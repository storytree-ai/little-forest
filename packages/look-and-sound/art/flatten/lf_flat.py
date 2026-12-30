# Shared by the flattening scripts (flatten.py, ground.py, sheet.py), all run in headless Blender: the game's camera
# as Blender sees it, the render device, and writing pictures with OpenImageIO (which ships inside Blender).
#
# The game is y-up (three.js); Blender is z-up. A glTF export turns Blender's (x, y, z) into the game's (x, z, -y), so
# the game's camera, at (cos e sin a, sin e, cos e cos a) from what it looks at, sits at (cos e sin a, -cos e cos a,
# sin e) here.
import json
import math
import sys

import bpy
import numpy as np
import OpenImageIO as oiio
from mathutils import Vector


def args():
    """The script's arguments, after Blender's `--`."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def read_json(path):
    with open(path, encoding="utf8") as f:
        return json.load(f)


def write_json(path, value):
    with open(path, "w", encoding="utf8") as f:
        json.dump(value, f, indent=2)
        f.write("\n")


class GameCamera:
    """The game's fixed camera at an elevation and azimuth (degrees): the direction toward it, and the picture's right
    and up, all in Blender's axes."""

    def __init__(self, elevation, azimuth):
        e, a = math.radians(elevation), math.radians(azimuth)
        self.toward = Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e)))
        self.rotation = (-self.toward).to_track_quat("-Z", "Y")
        self.right = self.rotation @ Vector((1, 0, 0))
        self.up = self.rotation @ Vector((0, 1, 0))

    def place(self, camera, middle, width, height, distance=60.0):
        """Aims an orthographic camera object along the game's view, framing width x height (in the scene's units)
        around the point `middle`."""
        camera.data.type = "ORTHO"
        camera.data.sensor_fit = "AUTO"
        camera.data.ortho_scale = max(width, height)
        camera.data.clip_start = 0.1
        camera.data.clip_end = distance * 2
        camera.rotation_mode = "QUATERNION"
        camera.rotation_quaternion = self.rotation
        camera.location = middle + self.toward * distance


def use_cycles(scene, samples):
    """Cycles on the box's GPU when it has one (OptiX, then CUDA, then HIP), else the CPU. A backend's device list
    holds the CPU too, so only a device of the backend's own type counts as a GPU."""
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.seed = 1
    scene.cycles.transparent_max_bounces = 64
    prefs = bpy.context.preferences.addons["cycles"].preferences
    scene.cycles.device = "CPU"
    for backend in ("OPTIX", "CUDA", "HIP"):
        try:
            devices = prefs.get_devices_for_type(backend)
        except (TypeError, ValueError):
            continue
        gpus = [d for d in devices if d.type == backend]
        if gpus:
            prefs.compute_device_type = backend
            for d in devices:
                d.use = d.type == backend
            scene.cycles.device = "GPU"
            break
    print(f"render device: {scene.cycles.device} {prefs.compute_device_type if scene.cycles.device == 'GPU' else ''}")


def read_layers(path):
    """A multilayer EXR as {channel name: 2D float array}, top row first."""
    image = oiio.ImageInput.open(path)
    if image is None:
        raise RuntimeError(f"cannot read {path}: {oiio.geterror()}")
    spec = image.spec()
    pixels = image.read_image(0, 0, 0, spec.nchannels, "float")
    image.close()
    return {name: pixels[:, :, i] for i, name in enumerate(spec.channelnames)}


def channel(layers, pass_name, *components):
    """The pass's components stacked (h, w, n), whatever the view layer is called."""
    found = []
    for c in components:
        keys = [k for k in layers if (k.endswith(f".{pass_name}.{c}") or k == f"{pass_name}.{c}") and not k.startswith("Composite.")]
        if not keys:
            raise KeyError(f"no {pass_name}.{c} in the render; it has {sorted(layers)}")
        found.append(layers[keys[0]])
    return np.stack(found, axis=-1)


def srgb(linear):
    linear = np.clip(linear, 0.0, 1.0)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * np.power(linear, 1 / 2.4) - 0.055)


def write_png(path, pixels):
    """Writes an (h, w, n) array of 0..1 values as an 8-bit PNG, n of 1 (grey), 3 or 4."""
    pixels = np.ascontiguousarray(np.clip(pixels, 0.0, 1.0), dtype=np.float32)
    if pixels.ndim == 2:
        pixels = pixels[:, :, None]
    h, w, n = pixels.shape
    spec = oiio.ImageSpec(w, h, n, "uint8")
    spec.attribute("png:compressionLevel", 9)
    spec.attribute("oiio:ColorSpace", "Raw")
    # The pixels are straight alpha. Without this, OpenImageIO takes them as premultiplied and divides the colour by
    # alpha again as it writes a PNG, washing every partly covered pixel toward white.
    spec.attribute("oiio:UnassociatedAlpha", 1)
    out = oiio.ImageOutput.create(path)
    if out is None or not out.open(path, spec):
        raise RuntimeError(f"cannot write {path}: {oiio.geterror()}")
    if not out.write_image(pixels):
        raise RuntimeError(f"cannot write {path}: {out.geterror()}")
    out.close()


def read_picture(path):
    """A picture (any format OpenImageIO reads) as an (h, w, n) float array of 0..1, its colour straight alpha as
    stored (not premultiplied by OpenImageIO as it reads)."""
    config = oiio.ImageSpec()
    config.attribute("oiio:UnassociatedAlpha", 1)
    image = oiio.ImageInput.open(path, config)
    if image is None:
        raise RuntimeError(f"cannot read {path}: {oiio.geterror()}")
    spec = image.spec()
    pixels = image.read_image(0, 0, 0, spec.nchannels, "float")
    image.close()
    return pixels


def write_webp(path, pixels, quality=90):
    """Writes an (h, w, n) array of 0..1 values, n of 3 or 4 (straight alpha), or an (h, w) grey one, as an
    8-bit WebP: lossy at this quality, its alpha kept exactly, or with nothing lost if it is None. The game waits for
    these pictures before its first view, and a PNG would be several times the size."""
    pixels = np.clip(pixels, 0.0, 1.0)
    if pixels.ndim == 2:
        pixels = np.repeat(pixels[:, :, None], 3, axis=2)
    pixels = np.ascontiguousarray(pixels, dtype=np.float32)
    h, w, n = pixels.shape
    spec = oiio.ImageSpec(w, h, n, "uint8")
    spec.attribute("compression", "lossless" if quality is None else f"webp:{quality}")
    spec.attribute("oiio:ColorSpace", "Raw")
    # Straight alpha, as in write_png.
    spec.attribute("oiio:UnassociatedAlpha", 1)
    out = oiio.ImageOutput.create(path)
    if out is None or not out.open(path, spec):
        raise RuntimeError(f"cannot write {path}: {oiio.geterror()}")
    if not out.write_image(pixels):
        raise RuntimeError(f"cannot write {path}: {out.geterror()}")
    out.close()
