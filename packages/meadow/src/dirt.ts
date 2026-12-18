// Natural dirt patches among the grass (ADR-0032 D1): bare brown ground, in the glade and through the forest, that she
// greens. Set out once on a jittered grid over the land, a ragged blob at most of its points, so where they lie never
// depends on the meadow's seed. The meadow starts its ground brown there; the ground's drawing reads them for where
// browning ground goes bare first. Each is [x, z, its two reaches in cells, its turn, its edge's phase], in world cells
// from the meadow's middle.

// How far either way of the middle the patches are set out: the land's half (island.ts's ISLAND_HALF).
export const DIRT_HALF = 21;
const DIRT_SPACING = 4.2;
const DIRT_PATCHES: [number, number, number, number, number, number][] = (() => {
  let state = 20261217;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const patches: [number, number, number, number, number, number][] = [];
  for (let gx = -DIRT_HALF; gx <= DIRT_HALF; gx += DIRT_SPACING) {
    for (let gz = -DIRT_HALF; gz <= DIRT_HALF; gz += DIRT_SPACING) {
      const [x, z, keep] = [gx + random() * DIRT_SPACING, gz + random() * DIRT_SPACING, random()];
      const reach = 0.7 + random() * 1.1;
      const [stretch, turn, phase] = [0.6 + random() * 0.8, random() * Math.PI, random() * Math.PI * 2];
      if (keep < 0.7) patches.push([x, z, reach * stretch, reach / stretch, turn, phase]);
    }
  }
  return patches;
})();

// How much a point is dirt patch, 0 grass to 1 bare, in world cells.
export function dirtAt(x: number, z: number): number {
  let dirt = 0;
  for (const [px, pz, rx, rz, turn, phase] of DIRT_PATCHES) {
    const [dx, dz] = [x - px, z - pz];
    if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue;
    const [u, v] = [dx * Math.cos(turn) + dz * Math.sin(turn), dz * Math.cos(turn) - dx * Math.sin(turn)];
    const angle = Math.atan2(v / rz, u / rx);
    // A ragged edge: its reach drifts round it, and in and out along the ground.
    const ragged = 0.2 * Math.sin(angle * 3 + phase) + 0.1 * Math.sin(angle * 7 + phase * 2) + 0.07 * Math.sin(x * 3.1 + z * 2.3);
    const edge = Math.min(1, Math.max(0, (1 + ragged - Math.hypot(u / rx, v / rz)) / 0.3));
    dirt = Math.max(dirt, edge * edge * (3 - 2 * edge));
  }
  return dirt;
}
