import { glade } from "@little-forest/meadow/meadow";

// The gap: the one opening in the forest edge that rings the glade, on its back-left side (the glade's low-x edge, up
// and left on her screen). Animals arrive only through it and leave only through it (Dungeon Keeper's portal; for a
// small meadow, the way back in that keeps it from staying empty: Huffaker 1958). The forest edge is drawn from the
// same numbers: along that side two edge pieces, then the gap's piece GAP_WIDTH cells wide, then edge pieces, which puts
// the gap well up the left of her screen.
export const GAP_WIDTH = 3;
// How far from the gap's middle along the edge an animal may pass through it: the opening under the arch.
export const GAP_HALF = 0.6;
// Where an animal waits beyond the forest, in cells straight out from the gap.
const BEYOND = 2;

export interface ForestGap {
  // The middle of the opening, on the edge's line, in meadow cells.
  readonly x: number;
  readonly y: number;
  // How far either side of y the opening reaches.
  readonly half: number;
  // Where an animal comes from and goes back to, beyond the forest.
  readonly outsideX: number;
  readonly outsideY: number;
}

export function forestGap(size: number): ForestGap {
  const { min } = glade(size);
  const y = min + 0.5 + 4 + GAP_WIDTH / 2;
  return { x: min, y, half: GAP_HALF, outsideX: min - BEYOND, outsideY: y };
}

// Whether a point on the edge's line, this far along it, is in the opening.
export function inGap(gap: ForestGap, y: number): boolean {
  return Math.abs(y - gap.y) <= gap.half + 1e-6;
}
