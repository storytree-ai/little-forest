// The river, and the slope it runs down (ADR-0046 D1; Mick, voice.note_41f38e7b9473: "water should flow from uphill mountains
// naturally right ? ... Should we have pre-existing river biomes that source from off the map uphill? I'm thinking we make a
// direction of the map naturally uphill for this"). The forest lies on one long, gentle slope: its first rows of cells (y = 0,
// up and to the right of her screen) are uphill, where the land climbs into mountains that go on past the map's edge. The
// river comes in over that edge, down a valley between their shoulders, and winds on down the slope and out over the low edge.
// So it has no spring and no end, and nobody makes it: it is there from the start, in a channel of its own with a low valley
// floor either side, on one side of where she starts or the other, by the forest's seed.
//
// How high it stands is one level over the whole of it, 0 nearly dry to 1 full, by the weather alone (meadow.ts): it is worked
// out nowhere but in the part of it near her (ADR-0040 D5), yet is the same wherever and whenever she comes to it. There its
// channel is held at that level as the water round it runs (flow.ts): so rain running down to it is carried off, and when it is
// full it spills over its own banks. In meadow cells, x across the slope and y down it.

// How far the land falls for each cell down the slope; and the mountains: how far down the map their foot reaches, how high
// they stand over it at the map's edge, and how much higher again on either side of the river's valley.
export const SLOPE = 0.025;
export const FOOTHILLS = 60;
export const MOUNTAINS_RISE = 9;
export const SHOULDERS_RISE = 3;
const SHOULDERS_AWAY = 18;

// Its bed lies this deep under its banks at its middle, rising to them in a round; and how deep the water stands there
// nearly dry, and full: then a little over its banks.
export const BED_DEEP = 0.5;
export const RIVER_DRY = 0.1;
export const RIVER_FULL = 0.58;
// Its level as a forest opens; and how many seconds of rain fill it from dry, and of drying sun empty it.
export const RIVER_OPENS = 0.5;
export const RIVER_FILLS = 240;
export const RIVER_EMPTIES = 540;
// Below this level it is a trickle, which feeds no ground beside it.
export const TRICKLE = 0.15;
// Its banks' height in the land's relief; and how far the valley floor runs up from them to the natural land.
const BANK = 0.1;
export const VALLEY = 6;
// How far it runs from the middle of the map, where she starts, at its nearest.
const FROM_START = 11.5;
// Half its width from bank to bank, as it comes off the mountains and as it leaves the map.
const [NARROW, WIDE] = [1.5, 2.3];
// Its windings: how far each swings it either way, and how long it is, in cells. In the mountains it runs straighter.
const WINDINGS = [[4.2, 37], [1.7, 16.5], [4, 118]] as const;
const STRAIGHTER = 0.45;
// Where stones stand across it for the animals to cross by (Mick's rabbits "cannot cross water"): one every so many cells down
// the map, and how far either side of its line the crossing is kept open.
const CROSSINGS_APART = 15;
export const CROSSING_HALF = 1.7;
// Where it turns at least this sharply (how much its lean changes a cell) it is a bend, and its water runs slow on the inside of it,
// from this share of its half width past the middle: where lilies grow (ADR-0046 D3). In the mountains it is too quick.
const BENDS = 0.07;
const SLOW_PAST = -0.15;
// How finely its course is kept, in steps to a cell; how far off the map either end; and how far off it is still told of.
const STEPS = 2;
const BEYOND = 24;
const FAR = SHOULDERS_AWAY + WIDE;
const RIVER_SEED = 0x3c6ef372;

export interface Near {
  // How far the point lies from the river's middle line (FAR if further than that), and on which side of it.
  readonly away: number;
  readonly side: number;
  // Where along it is nearest: how far down the map (y), how far along its course, and half its width there.
  readonly at: number;
  readonly along: number;
  readonly half: number;
}

export interface River {
  // Where its middle line crosses the map at y.
  courseAt(y: number): number;
  near(x: number, y: number): Near;
  // Whether (x, y), or anything within `more` of it, is in its channel, between its banks.
  within(x: number, y: number, more?: number): boolean;
  // Whether (x, y) is in the slow water on the inside of one of its bends, clear of the stones.
  slow(x: number, y: number): boolean;
  // How high its banks and its water, at this level, stand at y down the map.
  bank(y: number): number;
  surface(y: number, level: number): number;
  // The stones across it: where each line of them crosses its middle, and which way across; and whether (x, y) is on one.
  readonly crossings: readonly Crossing[];
  crossing(x: number, y: number): boolean;
}

export interface Crossing {
  readonly x: number;
  readonly y: number;
  readonly acrossX: number;
  readonly acrossY: number;
  readonly half: number;
}

// How far into the mountains y is: 0 at their foot, 1 at the map's edge.
export function upMountains(y: number): number {
  return Math.min(1, Math.max(0, (FOOTHILLS - y) / FOOTHILLS));
}

// How far the bare rock of the mountains shows at (x, y), 0 to 1 (its drawing breaks its edge up): more the higher, and more on
// the shoulders either side than down in the river's valley.
export function rockAt(river: River, x: number, y: number): number {
  const up = upMountains(y);
  if (up === 0) return 0;
  return Math.min(1, up * (0.55 + 0.75 * smooth(Math.abs(x - river.courseAt(y)) / SHOULDERS_AWAY)));
}

// How high the slope alone stands at y on a map this many cells a side, its hills and hollows left out: 0 where she starts.
export function slopeAt(size: number, y: number): number {
  return SLOPE * (size / 2 - y) + MOUNTAINS_RISE * upMountains(y) ** 2;
}

export function createRiver(seed: number, size: number): River {
  const random = mulberry32(seed ^ RIVER_SEED);
  const side = random() < 0.5 ? -1 : 1;
  const phases = WINDINGS.map(() => random() * Math.PI * 2);
  const middle = size / 2;
  const wind = (y: number): number => (1 - (1 - STRAIGHTER) * smooth(upMountains(y) * 1.6)) * WINDINGS.reduce((sum, [swing, long], k) => sum + swing * Math.sin((y / long) * Math.PI * 2 + phases[k]!), 0);
  // Set over so that it comes just so near to where she starts.
  let [low, high] = [-30, 60];
  for (let k = 0; k < 30; k += 1) {
    const off = (low + high) / 2;
    let nearest = Infinity;
    for (let y = middle - 30; y <= middle + 30; y += 0.25) {
      const x = off + side * wind(y);
      nearest = Math.min(nearest, x < 0 ? 0 : Math.hypot(x, y - middle));
    }
    if (nearest < FROM_START) low = off;
    else high = off;
  }
  const over = side * high;
  const count = (size + 2 * BEYOND) * STEPS + 1;
  const xs = Float64Array.from({ length: count }, (_, k) => middle + over + wind(k / STEPS - BEYOND));
  const lengths = new Float64Array(count);
  for (let k = 1; k < count; k += 1) lengths[k] = lengths[k - 1]! + Math.hypot(xs[k]! - xs[k - 1]!, 1 / STEPS);
  const between = (column: Float64Array, y: number): number => {
    const at = Math.min(count - 1.001, Math.max(0, (y + BEYOND) * STEPS));
    const k = Math.floor(at);
    return column[k]! + (column[k + 1]! - column[k]!) * (at - k);
  };
  const halfAt = (y: number): number => NARROW + (WIDE - NARROW) * Math.min(1, Math.max(0, y / size)) + 0.18 * Math.sin(y * 0.33 + phases[0]!);

  function near(x: number, y: number): Near {
    const from = Math.round(Math.min(count - 1, Math.max(0, (y + BEYOND) * STEPS)));
    let [best, at] = [FAR * FAR, -1];
    // The nearest of its points, looked for up and down it from beside (x, y); then the nearest place on it by that.
    for (let step = 0; step * step < best * STEPS * STEPS; step += 1) {
      for (const k of step === 0 ? [from] : [from - step, from + step]) {
        if (k < 0 || k >= count) continue;
        const off = (xs[k]! - x) ** 2 + (k / STEPS - BEYOND - y) ** 2;
        if (off < best) [best, at] = [off, k];
      }
      if (step > FAR * STEPS) break;
    }
    if (at < 0) return { away: FAR, side: Math.sign(x - between(xs, y)) || 1, at: y, along: between(lengths, y), half: halfAt(y) };
    let nearest = at;
    for (const k of [at - 1, at]) {
      if (k < 0 || k + 1 >= count) continue;
      const [dx, dy] = [xs[k + 1]! - xs[k]!, 1 / STEPS];
      const t = Math.min(1, Math.max(0, ((x - xs[k]!) * dx + (y - (k / STEPS - BEYOND)) * dy) / (dx * dx + dy * dy)));
      const off = (xs[k]! + dx * t - x) ** 2 + (k / STEPS - BEYOND + dy * t - y) ** 2;
      if (off <= best) [best, nearest] = [off, k + t];
    }
    const there = nearest / STEPS - BEYOND;
    return { away: Math.sqrt(best), side: Math.sign(x - between(xs, there)) || 1, at: there, along: between(lengths, there), half: halfAt(there) };
  }

  function crossing(x: number, y: number): boolean {
    const { x: cx, y: cy, acrossX, acrossY, half } = crossings[Math.min(crossings.length - 1, Math.max(0, Math.round((y - crossings[0]!.y) / CROSSINGS_APART)))]!;
    const [dx, dy] = [x - cx, y - cy];
    return Math.abs(dx * acrossY - dy * acrossX) < CROSSING_HALF && Math.abs(dx * acrossX + dy * acrossY) < half + VALLEY;
  }

  const bank = (y: number): number => slopeAt(size, y) + BANK;
  const crossings: Crossing[] = [];
  for (let y = (middle % CROSSINGS_APART) + (random() - 0.5) * 4; y < size; y += CROSSINGS_APART) {
    if (y < 2) continue;
    const [dx, dy] = [between(xs, y + 0.5) - between(xs, y - 0.5), 1];
    const long = Math.hypot(dx, dy);
    crossings.push({ x: between(xs, y), y, acrossX: dy / long, acrossY: -dx / long, half: halfAt(y) });
  }

  return {
    courseAt: (y) => between(xs, y),
    near,
    within(x, y, more = 0) {
      if (Math.abs(x - between(xs, y)) > 3 * (WIDE + more) + 3) return false;
      const { away, half } = near(x, y);
      return away < half + more;
    },
    bank,
    surface: (y, level) => bank(y) - BED_DEEP + RIVER_DRY + (RIVER_FULL - RIVER_DRY) * level,
    crossings,
    crossing,
    slow(x, y) {
      const { away, side, at, half } = near(x, y);
      if (away >= half || upMountains(at) > 0.25 || crossing(x, y)) return false;
      const turns = (between(xs, at + 2) - 2 * between(xs, at) + between(xs, at - 2)) / 4;
      return Math.abs(turns) > BENDS && (Math.sign(turns) * side * away) / half > SLOW_PAST;
    },
  };
}

// The land at (x, y) as the river and the slope shape it, given the natural hills and hollows there (0 to the land's relief).
export function valleyAt(river: River, size: number, x: number, y: number, natural: number): number {
  const { away, at, half } = river.near(x, y);
  const up = upMountains(y);
  const land = slopeAt(size, y) + natural * (1 + 0.5 * up) + SHOULDERS_RISE * up * smooth((away - half) / SHOULDERS_AWAY);
  if (away >= half + VALLEY) return land;
  const bank = river.bank(at);
  if (away < half) return bank - BED_DEEP * (1 - (away / half) ** 3);
  // The valley floor falls to the banks all the way, and holds no hollow of its own by them.
  const share = smooth((away - half) / VALLEY);
  const floor = Math.max(land, bank);
  return bank + (floor + (land - floor) * share - bank) * share;
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
