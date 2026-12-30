// The water in the forest (ADR-0038 D5, ADR-0039; Mick, voice.note_07a3646ccda7: "when it rains ... the water drips down
// into you know natural topology"): rain runs down the land's heights (terrain.ts) and pools in its low ground (flow.ts).
// The only other is the river, on the bigger map, and the streams her rain makes that join it (river.ts, washing.ts, ADR-0046 D1, D2): no spring. What keeps clear of the water reads it here, each cell of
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

// Rain's water on the land (ADR-0039; flow.ts): while it rains, over the whole map (ADR-0043 D3), it falls at RAIN_RATE cells
// of depth a second, slowly, and runs down into small pools in the hollows that widen for some minutes. Water standing
// deeper than POOL_KEEPS sinks away as it rains too, RAIN_SINKS of what is over it a second, so the pools come to hold all
// that falls, creeping wider only in a long rain (below), and rain left on however long never floods the land away
// (ADR-0043 D4; Mick, voice.note_2944851c59b1: "it flooded the area really, really quickly"). A cell is open water once it stands deeper than OPEN_ABOVE, and dry again below OPEN_BELOW,
// so its edge never flickers; past FLOODED it is flooded.
//
// Nothing dries for the first minute after the rain stops (meadow.ts's DRY_HOLDS). Then every cell loses POOL_DRYING cells
// of depth a second, slowly enough that pools last over ten minutes (voice.note_07a3646ccda7: "make the drying up really
// really slow"); and what stands deeper than POOL_KEEPS sinks away as well, FLOOD_SINKS of it a second, so deep water is seen to draw back within a
// couple of minutes, and clears to pools in a few. Each open cell is a disc of water POOL_CELL wide
// (radius) for what keeps clear of the water. A tap of rain on one spot, for the tests, pours RAIN_POUR deep at its middle.
export const RAIN_RATE = 0.00025;
export const OPEN_ABOVE = 0.06;
export const OPEN_BELOW = 0.04;
export const FLOODED = 0.3;
export const POOL_DRYING = 0.00006;
export const POOL_KEEPS = 0.1;
// A little faster in the rain, by as much as RAIN_RATE was raised (Mick, voice.note_c07908278bfa: "could be sped up a little"): so
// the pools come sooner, to much the same size, and the sun draws them back no sooner.
export const RAIN_SINKS = 0.025;
export const FLOOD_SINKS = 0.02;
export const POOL_CELL = 0.55;
export const RAIN_POUR = 0.05;

// Rain left on does its damage (ADR-0051 D10; Mick, voice.note_6c5d0956644c: "flooding and rain still need to do their
// damage"). Once the ground has been soaking CREEPS_AFTER seconds, longer than passing rain lasts, it takes in less and less:
// over CREEPS_OVER seconds more, up to CREEPS_SHEDS times as much again runs off it as had. So the pools creep on slowly
// over the low green, and clear it as they come. But while CREEPS_MOST of the land round her is under water, and once the
// sun is drying the land, the soaking goes CREEPS_BACK times as fast as it came. So most of it always stays land; in the sun
// the pools draw back in some minutes and what they cleared greens again; and rain that comes and goes never adds up to this.
export const CREEPS_AFTER = 240;
export const CREEPS_OVER = 960;
export const CREEPS_SHEDS = 20;
export const CREEPS_MOST = 0.33;
export const CREEPS_BACK = 4;

// How far the pools have crept (0 to 1) once the ground has been soaking for this many seconds.
export function creep(soaking: number): number {
  return Math.min(1, Math.max(0, (soaking - CREEPS_AFTER) / CREEPS_OVER));
}
