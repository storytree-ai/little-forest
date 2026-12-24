// The water in the forest (ADR-0038 D5, ADR-0039; Mick, voice.note_07a3646ccda7: "when it rains ... the water drips down
// into you know natural topology"): rain runs down the land's heights (terrain.ts) and pools in its low ground (flow.ts).
// There is no other: no river, stream or spring (ADR-0043 D2). What keeps clear of the water reads it here, each cell of
// standing water a disc, so the cells of a pool run together; and the meadow feeds the ground round it. In meadow cells.

export interface WaterBody {
  // Its middle, and how far round it the water reaches.
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

// How far (x, y) lies from the water's edge: negative inside it.
export function waterDistance(waters: readonly WaterBody[], x: number, y: number): number {
  let nearest = Infinity;
  for (const body of waters) nearest = Math.min(nearest, Math.hypot(x - body.x, y - body.y) - body.radius);
  return nearest;
}

// The nearest point of the water's edge to (x, y), and how far it is (negative inside the water); undefined with none.
export function nearestShore(waters: readonly WaterBody[], x: number, y: number): { x: number; y: number; distance: number } | undefined {
  let found: { x: number; y: number; distance: number } | undefined;
  for (const body of waters) {
    const from = Math.hypot(x - body.x, y - body.y);
    const distance = from - body.radius;
    if (found !== undefined && distance >= found.distance) continue;
    const away = from || 1;
    found = { x: body.x + ((x - body.x) / away) * body.radius, y: body.y + ((y - body.y) / away) * body.radius, distance };
  }
  return found;
}

// Rain's water on the land (ADR-0039; flow.ts): her rain falls at RAIN_RATE cells of depth a second on the ground near
// her (ADR-0040 D2; meadow.ts's shower), so one dance's worth (0.032) runs down and makes a few small pools in the
// hollows by her and floods nothing, and dancing on and on in one place only widens them (Mick,
// voice.note_2944851c59b1: "it flooded the area really, really quickly"): a flood takes rain kept up all over the land.
// A cell is open water once it stands deeper than OPEN_ABOVE, and dry again below OPEN_BELOW, so its edge never
// flickers; past FLOODED it is flooded.
//
// The sun is the default weather, not a power (ADR-0041 D4): wherever it is not raining, standing water dries. Every
// cell there loses POOL_DRYING cells of depth a second, slowly enough that a few dances' pools last over ten minutes
// (voice.note_07a3646ccda7: "make the drying up really really slow"); and water standing deeper than POOL_KEEPS, which
// only a flood does widely, sinks away as well, FLOOD_SINKS of what is over it a second, so a flood is seen to draw back
// within a minute of the rain stopping, and clears to pools in a few. Each open cell is a disc of water POOL_CELL wide
// (radius) for what keeps clear of the water. A tap of rain on one spot pours RAIN_POUR deep at its middle.
export const RAIN_RATE = 0.004;
export const OPEN_ABOVE = 0.06;
export const OPEN_BELOW = 0.04;
export const FLOODED = 0.3;
export const POOL_DRYING = 0.00006;
export const POOL_KEEPS = 0.1;
export const FLOOD_SINKS = 0.02;
export const POOL_CELL = 0.55;
export const RAIN_POUR = 0.05;
