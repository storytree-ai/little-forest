// Natural dirt patches among the grass (ADR-0032 D1): bare brown ground, in the glade and through the forest, that she
// greens. Set out once on a jittered grid over the land, a ragged blob at most of its points, so where they lie never
// depends on the meadow's seed. The meadow starts its ground brown there; the ground's drawing reads them for where
// browning ground goes bare first. Each is [x, z, its two reaches in cells, its turn, its edge's phase], in world cells
// from the meadow's middle. Out past the land she starts on (ADR-0040 D5) they run on over the same grid, each drawn from
// its own place in it as she comes near, so they too are always the same.

// How far either way of the middle the first patches are set out: the land's half (island.ts's ISLAND_HALF).
export const DIRT_HALF = 21;
const DIRT_SPACING = 4.2;
type Patch = readonly [number, number, number, number, number, number];
const NONE: readonly Patch[] = [];
// The patch at each point of the grid, by its column and row from the first (which stand at -DIRT_HALF).
const PATCHES = new Map<number, readonly Patch[]>();
const gridKey = (column: number, row: number): number => (column + 4096) * 8192 + row + 4096;
// The grid's points on the land she starts on, drawn in turn from one stream.
(() => {
  let state = 20261217;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  let side = 0;
  for (let gx = -DIRT_HALF; gx <= DIRT_HALF; gx += DIRT_SPACING) {
    let row = 0;
    for (let gz = -DIRT_HALF; gz <= DIRT_HALF; gz += DIRT_SPACING) {
      const patch = patchAt(gx, gz, random);
      PATCHES.set(gridKey(side, row), patch === undefined ? NONE : [patch]);
      row += 1;
    }
    side += 1;
  }
})();

function patchAt(gx: number, gz: number, random: () => number): Patch | undefined {
  const [x, z, keep] = [gx + random() * DIRT_SPACING, gz + random() * DIRT_SPACING, random()];
  const reach = 0.7 + random() * 1.1;
  const [stretch, turn, phase] = [0.6 + random() * 0.8, random() * Math.PI, random() * Math.PI * 2];
  return keep < 0.7 ? [x, z, reach * stretch, reach / stretch, turn, phase] : undefined;
}

function patchesAt(column: number, row: number): readonly Patch[] {
  const key = gridKey(column, row);
  let patches = PATCHES.get(key);
  if (patches === undefined) {
    // Past the first land: a stream of its own for each point of the grid.
    let state = (Math.imul(column, 0x1f123bb5) ^ Math.imul(row, 0x05491333) ^ 20261217) >>> 0;
    const random = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const patch = patchAt(-DIRT_HALF + column * DIRT_SPACING, -DIRT_HALF + row * DIRT_SPACING, random);
    PATCHES.set(key, (patches = patch === undefined ? NONE : [patch]));
  }
  return patches;
}

// How much a point is dirt patch, 0 grass to 1 bare, in world cells.
export function dirtAt(x: number, z: number): number {
  let dirt = 0;
  // A patch reaches no further than 3 cells from its middle, so only the grid's points next to this one can.
  const [column, row] = [Math.floor((x + DIRT_HALF) / DIRT_SPACING), Math.floor((z + DIRT_HALF) / DIRT_SPACING)];
  for (let c = column - 1; c <= column + 1; c += 1) {
    for (let r = row - 1; r <= row + 1; r += 1) {
      for (const patch of patchesAt(c, r)) dirt = Math.max(dirt, patchDirt(patch, x, z));
    }
  }
  return dirt;
}

function patchDirt([px, pz, rx, rz, turn, phase]: Patch, x: number, z: number): number {
  const [dx, dz] = [x - px, z - pz];
  if (Math.abs(dx) > 3 || Math.abs(dz) > 3) return 0;
  const [u, v] = [dx * Math.cos(turn) + dz * Math.sin(turn), dz * Math.cos(turn) - dx * Math.sin(turn)];
  const far = Math.hypot(u / rx, v / rz);
  // Past the furthest its edge can drift out.
  if (far > 1.4) return 0;
  const angle = Math.atan2(v / rz, u / rx);
  // A ragged edge: its reach drifts round it, and in and out along the ground.
  const ragged = 0.2 * Math.sin(angle * 3 + phase) + 0.1 * Math.sin(angle * 7 + phase * 2) + 0.07 * Math.sin(x * 3.1 + z * 2.3);
  const edge = Math.min(1, Math.max(0, (1 + ragged - far) / 0.3));
  return edge * edge * (3 - 2 * edge);
}
