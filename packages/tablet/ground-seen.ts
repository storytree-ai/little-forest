// The ground as seen against the grass the meadow holds, for the picture checks. The ground is painted (the art
// factory's flattened, brushed grass), so no cell wears one exact colour; but each spot of it is drawn between its own
// two: the paint as it is where the grass is full, and the paint dried to straw where it is grazed bare. So the same
// frame is shot three times, as the meadow holds it and painted all lush and all bare (the game's paintAll), and each
// cell's middle (where the ground's field holds the cell's own value) is read for how far it stands from bare toward
// lush, and set against how far the meadow's grass there has greened. Light and shadow are the same in all three.
// Cells on the island's sandy rim or the worn path, and cells off the screen, are not checked.
import { type Camera, Vector3 } from "three";

import { islandEdge, RIM_CELLS } from "@little-forest/look-and-sound/island";
import { GROUND_CELLS, greening, bareAt } from "@little-forest/look-and-sound/meadow-stage";

// How far a cell's seen greening may stand from its grass's.
export const GREENING_TOLERANCE = 0.05;

export interface GroundSeen {
  checked: number;
  // How many cells' seen greening is within GREENING_TOLERANCE of their grass's, and the furthest off.
  within: number;
  worst: number;
}

type Rgb = [number, number, number];

// seen, lush, bare: the three screenshots' RGBA bytes, width by height; meadow: its grass, cell = j *
// GROUND_CELLS + i, and the land's height, where each cell is looked for; skip: any further cells not to check (under a puddle or cracks, say).
export function groundAgainstGrass(
  shots: { seen: ArrayLike<number>; lush: ArrayLike<number>; bare: ArrayLike<number> },
  width: number,
  height: number,
  camera: Camera,
  meadow: { readonly grass: ArrayLike<number>; heightAt(x: number, y: number): number },
  skip: (cell: number) => boolean = () => false,
): GroundSeen {
  const offset = GROUND_CELLS / 2;
  let [checked, within, worst] = [0, 0, 0];
  for (let j = 0; j < GROUND_CELLS; j += 1) {
    for (let i = 0; i < GROUND_CELLS; i += 1) {
      const cell = j * GROUND_CELLS + i;
      const [x, z] = [i + 0.5 - offset, j + 0.5 - offset];
      if (skip(cell) || islandEdge(x, z) > -RIM_CELLS - 0.5 || bareAt(x, z) > 0.02) continue;
      const at = new Vector3(x, meadow.heightAt(i + 0.5, j + 0.5), z).project(camera);
      const [px, py] = [Math.round(((at.x + 1) / 2) * width), Math.round(((1 - at.y) / 2) * height)];
      if (px < 3 || py < 3 || px >= width - 3 || py >= height - 3) continue;
      const [s, l, b] = [shots.seen, shots.lush, shots.bare].map((pixels) => around(pixels, width, px, py));
      const toward = l!.map((v, c) => v - b![c]!);
      const span = toward.reduce((sum, v) => sum + v * v, 0);
      // Where lush and bare look alike there is nothing to read.
      if (span < 30) continue;
      const t = toward.reduce((sum, v, c) => sum + v * (s![c]! - b![c]!), 0) / span;
      const off = Math.abs(t - greening(meadow.grass[cell]!));
      checked += 1;
      if (off <= GREENING_TOLERANCE) within += 1;
      worst = Math.max(worst, off);
    }
  }
  return { checked, within, worst };
}

// The mean colour of the 3x3 pixels round a point, in linear light (where the ground's shader mixes), 0 to 255.
function around(pixels: ArrayLike<number>, width: number, x: number, y: number): Rgb {
  const sum = [0, 0, 0];
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) for (let c = 0; c < 3; c += 1) sum[c]! += linear(pixels[((y + dy) * width + x + dx) * 4 + c]! / 255) * (255 / 9);
  return sum as Rgb;
}

function linear(srgb: number): number {
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}
