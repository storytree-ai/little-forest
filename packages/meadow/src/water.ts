// The water in the forest as what keeps clear of it reads it: the stream, and each cell of standing water (rain's
// pools, her holes filled, a flood), each a course of points with a width, so a cell of water is one point and its
// radius and the stream a line of them. The meadow feeds the ground round them. In meadow cells.

export interface WaterBody {
  // Its course, x and y in turn: one point for a cell of water, a line of them along the stream.
  readonly points: readonly number[];
  // How far either side of its course the water reaches.
  readonly radius: number;
  // How high its water stands at each of those points, where it is not told by its cells' depths: the stream's.
  readonly surfaces?: readonly number[];
}

// How far (x, y) lies from the water's edge: negative inside it.
export function waterDistance(waters: readonly WaterBody[], x: number, y: number): number {
  let nearest = Infinity;
  for (const body of waters) nearest = Math.min(nearest, nearestOnCourse(body, x, y).distance - body.radius);
  return nearest;
}

// The point on a body's course nearest (x, y), and how far it is.
export function nearestOnCourse(body: WaterBody, x: number, y: number): { x: number; y: number; distance: number } {
  const { points } = body;
  let best = { x: points[0]!, y: points[1]!, distance: Math.hypot(x - points[0]!, y - points[1]!) };
  for (let k = 2; k + 1 < points.length; k += 2) {
    const [ax, ay, bx, by] = [points[k - 2]!, points[k - 1]!, points[k]!, points[k + 1]!];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const [px, py] = [ax + t * dx, ay + t * dy];
    const distance = Math.hypot(x - px, y - py);
    if (distance < best.distance) best = { x: px, y: py, distance };
  }
  return best;
}

// The nearest point of the water's edge to (x, y), and how far it is (negative inside the water); undefined with none.
export function nearestShore(waters: readonly WaterBody[], x: number, y: number): { x: number; y: number; distance: number; body: number } | undefined {
  let found: { x: number; y: number; distance: number; body: number } | undefined;
  waters.forEach((body, k) => {
    const on = nearestOnCourse(body, x, y);
    const distance = on.distance - body.radius;
    if (found !== undefined && distance >= found.distance) return;
    const away = on.distance || 1;
    found = { x: on.x + ((x - on.x) / away) * body.radius, y: on.y + ((y - on.y) / away) * body.radius, distance, body: k };
  });
  return found;
}

// The forest's still things stand at least this clear of the stream, beyond their own edge.
export const PLANT_CLEAR = 0.45;

// The water that comes by itself (ADR-0038 D5, ADR-0039; Mick, voice.note_07a3646ccda7: "when it rains ... the water
// drips down into you know natural topology"): rain runs down the land's heights (terrain.ts) and pools in its low
// ground (flow.ts); but rain is only a top-up (ADR-0040 D6). The forest's steady water is its one stream (ADR-0041 D2),
// which rises at a spring on a hill off the left of her screen and runs down to just short of the glade, in a valley
// carved for it. In world cells from the meadow's middle, as dirt.ts's.

// The stream: thin (Mick, voice.note_e51dcd4b2fd0: rivers and banks "looked too wide ... and blotchy"), a ribbon
// STREAM_RADIUS either side of its course, a point every STREAM_STEP along it, which runs from its spring (beyond the left of
// her screen, u -26 across it and v -5 down it) to just off the glade's left corner, meandering gently, between the
// groves on that side. That is its first course: land she lowers beside it can turn it (meadow.ts).
export const STREAM_RADIUS = 0.2;
const STREAM_FROM = [-26, -5] as const;
const STREAM_TO = [-6.5, -3.5] as const;
export const STREAM_STEP = 0.25;
export const STREAM_COURSE: readonly number[] = (() => {
  const length = Math.hypot(STREAM_TO[0] - STREAM_FROM[0], STREAM_TO[1] - STREAM_FROM[1]);
  const steps = Math.ceil(length / STREAM_STEP);
  const points: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const u = STREAM_FROM[0] + (STREAM_TO[0] - STREAM_FROM[0]) * t;
    const v = STREAM_FROM[1] + (STREAM_TO[1] - STREAM_FROM[1]) * t + 0.5 * Math.sin(t * Math.PI * 3) * Math.sin(Math.PI * t);
    points.push((u + v) * Math.SQRT1_2, (v - u) * Math.SQRT1_2);
  }
  return points;
})();

// The stream's water stands at STREAM_SURFACE, below all the natural land, everywhere but on the spring's hill: there it
// rises at SPRING_SURFACE and runs down over SPRING_RUN cells of its course.
export const STREAM_SURFACE = -0.1;
export const SPRING_SURFACE = 1.1;
const SPRING_RUN = 7;

// The stream in a meadow this many cells a side, in its cells, from its spring down.
export function streamIn(size: number): WaterBody {
  const surfaces: number[] = [];
  for (let k = 0; 2 * k < STREAM_COURSE.length; k += 1) {
    const down = Math.min(1, (k * STREAM_STEP) / SPRING_RUN);
    surfaces.push(SPRING_SURFACE + (STREAM_SURFACE - SPRING_SURFACE) * down * down * (3 - 2 * down));
  }
  return { points: STREAM_COURSE.map((at) => at + size / 2), radius: STREAM_RADIUS, surfaces };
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
// within a minute of the rain stopping, and clears to pools in a few. The stream keeps its own water, and carries away
// what runs into it, up to STREAM_CARRIES cells of depth a second from each cell of its bed: rain kept up overfills it,
// and it floods its banks. Each open cell is a disc of water POOL_CELL wide (radius) for what keeps clear of the water,
// so the cells of a pool run together. A tap of rain on one spot pours RAIN_POUR deep at its middle.
export const RAIN_RATE = 0.004;
export const OPEN_ABOVE = 0.06;
export const OPEN_BELOW = 0.04;
export const FLOODED = 0.3;
export const POOL_DRYING = 0.00006;
export const POOL_KEEPS = 0.1;
export const FLOOD_SINKS = 0.02;
export const STREAM_CARRIES = 0.02;
export const POOL_CELL = 0.55;
export const RAIN_POUR = 0.05;
