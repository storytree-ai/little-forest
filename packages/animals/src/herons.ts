import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import type { Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import { type Fishes, SWIMMING } from "./fish.ts";
import { createRegard, type Her } from "./fondness.ts";
import { BESIDE, type Frogs, HOME } from "./frogs.ts";

// The heron (ADR-0040 D7; Mick, voice.note_ecb5b1e58824: "Oh, cool. Yeah, we can bring those in"): the frogs' and fishes' predator, as
// the fox is the rabbits', but with no den. Once there is enough to eat one flies in by day, stands still in the shallows, spears a
// frog or a fish that comes near, swallows it and flies off, and it is a good while till the next. Shown plainly: no blood, no struggle.
// It never takes one of a kind that would leave fewer than KEEPS, and flies off when food runs short, so it never empties a pond.

// One comes once this many frogs and grown fish have been in her sight for COMES_AFTER seconds, at least AWAY after the last went;
// and goes with nothing once there are fewer than HERON_STAYS.
export const HERON_COMES = 5;
export const HERON_STAYS = 4;
export const KEEPS = 2;
const COMES_AFTER = 20;
export const AWAY = 150;
// It flies this high, in cells, comes down over the last DESCENDS cells, and is out of sight this far past the edge.
export const FLIES_HIGH = 3.4;
const DESCENDS = 7;
const FLIES = 3.6;
const PAST_EDGE = 6;
// It stands in water up to this deep, clear of what stands within ITS_ROOM of it; and spears what comes within REACHES of its feet.
export const WADES = 0.32;
const ITS_ROOM = 0.45;
const REACHES = 1.15;
// It stands still at least STILL seconds first. With nothing in reach for PATIENCE it wades nearer to something, slowly; and
// gives up after GIVES_UP.
const STILL = 6;
const LOOKS_ROUND = 0.6;
const PATIENCE = 7;
const WADING_SPEED = 0.4;
const GIVES_UP = 90;
// A strike: its seconds, and how far through it the bill comes down; one that missed waits before the next. Then swallowing, and
// a rest before it flies.
export const STRIKE_SECONDS = 1.1;
export const STRIKES_AT = 0.6;
const MISSED = 4;
export const SWALLOW_SECONDS = 3;
const RESTS = 6;

// How they are with her as they grow fond of her (contract 5.1; ADR-0052 D1 to D3, D5; Mick, voice.note_9806dcd2cfdc: "I think we do
// this mechanic with all the animals"): one fondness for every heron that comes, the seconds she has idled with one within
// FOND_WITHIN cells of her (fondness.ts); they are seldom here, so it is fewer than the others'. Told only by where one comes
// down and whether it stays: it flies off as she comes, then stands its ground, then comes down to fish near her. What it eats,
// and how often, is the same at every step. All there is to tune:
//   from   the fondness it begins at, in seconds
//   keeps  how far off her one comes down, in cells, if it can, flying off if she comes nearer (0: it minds her no more)
//   near   it comes down as near her as there is something to catch, if she is within this many cells of the place (0: anywhere)
export interface HeronFondStep {
  readonly from: number;
  readonly keeps: number;
  readonly near: number;
}
export const HERON_FOND_STEPS: readonly HeronFondStep[] = [
  { from: 0, keeps: 4.5, near: 0 },
  { from: 30, keeps: 0, near: 0 },
  { from: 75, keeps: 0, near: 9 },
];
const FOND_WITHIN = 9;
// It never comes down nearer her than this; and takes a place with something to catch this near right for fishing near her.
const CLEAR_OF_HER = 1.2;
const NEAR_ENOUGH = 0.8;
// One that flies from her comes down this much further off than it keeps, in cells, and this far from where it stood, or not at all.
const FLIES_ON = 3;
const FLIES_FAR = 5;

export const COMING = 0;
export const STANDING = 1;
export const WADING = 2;
export const STRIKING = 3;
export const SWALLOWING = 4;
export const GOING = 5;
export type HeronState = typeof COMING | typeof STANDING | typeof WADING | typeof STRIKING | typeof SWALLOWING | typeof GOING;

export interface Heron {
  readonly id: number;
  readonly state: HeronState;
  // Where it is, in meadow cells, and was a tick ago; how high over the water or the land, and was; and which way it faces (radians,
  // from +x toward +y).
  readonly x: number;
  readonly y: number;
  readonly lastX: number;
  readonly lastY: number;
  readonly high: number;
  readonly lastHigh: number;
  readonly heading: number;
  // How far through its strike or its swallowing it is, 0 to 1, and was; and how far from its feet it strikes, in cells.
  readonly through: number;
  readonly lastThrough: number;
  readonly reach: number;
  // What it has in its bill.
  readonly prey: "frog" | "fish" | undefined;
}
type Living = { -readonly [key in keyof Heron]: Heron[key] } & { to: { x: number; y: number }; stood: number; waited: number; ate: boolean; mark: Prey | undefined };
interface Prey {
  kind: "frog" | "fish";
  id: number;
  x: number;
  y: number;
}

export interface Herons {
  readonly heron: Heron | undefined;
  // How fond of her they have grown, in seconds (HERON_FOND_STEPS).
  readonly fondness: number;
  tick(): void;
  reset(seed: number): void;
  // For the performance harness only, never her play: one standing at (x, y).
  crowdIn(x: number, y: number): void;
  // For tests and picture checks only, never her play: they are this fond of her, as if she had idled near them so long.
  growFond(seconds: number): void;
}

// her: where she is now, in meadow cells, asked each tick; undefined while an event has her. Given none, they take no notice of her.
export function createHerons(meadow: Meadow, frogs: Frogs, fishes: Fishes, { seed = 1, her = () => undefined }: { seed?: number; her?: () => Her | undefined } = {}): Herons {
  const { size } = meadow;
  const edge = forestEdge(size);
  let random = mulberry32(seed ^ 0x68e31da4);
  let heron: Living | undefined;
  let nextId = 1;
  let fed = 0;
  let since = AWAY;
  const regard = createRegard(HERON_FOND_STEPS, her);
  // Whether it goes for her, having eaten nothing: another is as due as it was.
  let shied = false;

  // The frogs sitting and the grown fish swimming in her sight; and those of them it may take, for enough of their kind are left.
  function prey(): Prey[] {
    const found: Prey[] = [];
    for (const { id, x, y, state, hop, under } of frogs.frogs) if (state === HOME && hop === 0 && under === 0 && !edge.beyond(x, y)) found.push({ kind: "frog", id, x, y });
    for (const { id, x, y, state, growth, leap } of fishes.fish) if (state === SWIMMING && growth >= 0.8 && leap === 0 && !edge.beyond(x, y)) found.push({ kind: "fish", id, x, y });
    return found;
  }
  const mayTake = (all: Prey[]): Prey[] => all.filter(({ kind }) => all.filter((other) => other.kind === kind).length > KEEPS);
  const food = (): number => {
    let many = 0;
    for (const { x, y, state } of frogs.frogs) if ((state === HOME || state === BESIDE) && !edge.beyond(x, y)) many += 1;
    for (const { x, y, state, growth } of fishes.fish) if (state === SWIMMING && growth >= 0.8 && !edge.beyond(x, y)) many += 1;
    return many;
  };

  // Whether it can stand at (x, y): in the shallows, in her sight, with nothing in its way.
  function shallows(x: number, y: number): boolean {
    const cell = Math.floor(y) * size + Math.floor(x);
    if (meadow.open[cell] !== 1 || meadow.depth[cell]! > WADES || edge.beyond(x, y, -1.5)) return false;
    if (meadow.river?.crossing(x, y) === true) return false;
    return meadow.still.every((thing) => Math.hypot(thing.x - x, thing.y - y) >= thing.radius + ITS_ROOM);
  }

  // The shallows nearest to something it may take, any of the best few; for one new to her, of those clear of her if there are any,
  // for one flying `from` her, well away; and for one fond of her, the nearest to her of those with something near enough to catch.
  function landing(may: Prey[], from?: Living): { x: number; y: number } | undefined {
    const found: { x: number; y: number; away: number }[] = [];
    const cells = new Set<number>();
    for (const { x, y } of may) {
      for (let j = Math.floor(y) - 3; j <= Math.floor(y) + 3; j += 1) {
        for (let i = Math.floor(x) - 3; i <= Math.floor(x) + 3; i += 1) {
          if (cells.has(j * size + i) || !shallows(i + 0.5, j + 0.5) || regard.off(i + 0.5, j + 0.5) < CLEAR_OF_HER) continue;
          cells.add(j * size + i);
          found.push({ x: i + 0.5, y: j + 0.5, away: Math.min(...may.map((one) => Math.abs(Math.hypot(one.x - i - 0.5, one.y - j - 0.5) - 1))) });
        }
      }
    }
    found.sort((a, b) => a.away - b.away);
    const { keeps, near } = regard.step;
    if (from !== undefined) {
      const far = found.filter((at) => regard.off(at.x, at.y) > keeps + FLIES_ON && Math.hypot(at.x - from.x, at.y - from.y) > FLIES_FAR);
      return far[Math.floor(random() * Math.min(4, far.length))];
    }
    const off = ({ x, y }: { x: number; y: number }): number => regard.off(x, y);
    const by = near === 0 ? [] : found.filter((at) => at.away < NEAR_ENOUGH && off(at) < near).sort((a, b) => off(a) - off(b));
    const clear = keeps === 0 ? [] : found.filter((at) => off(at) > keeps);
    const best = by.length > 0 ? by : clear.length > 0 ? clear : found;
    return best[Math.floor(random() * Math.min(4, best.length))];
  }

  // Out past the edge from the point of it a share t of the way round.
  function outside(t: number): { x: number; y: number } {
    const at = edge.along(t);
    const [dx, dy] = [at.x - meadow.focus.x, at.y - meadow.focus.y];
    const long = Math.hypot(dx, dy);
    return { x: at.x + (dx / long) * PAST_EDGE, y: at.y + (dy / long) * PAST_EDGE };
  }

  function arrive(): void {
    const to = landing(mayTake(prey()));
    if (to === undefined) return;
    const { x, y } = outside(random());
    heron = { id: nextId, state: COMING, x, y, lastX: x, lastY: y, high: FLIES_HIGH, lastHigh: FLIES_HIGH, heading: Math.atan2(to.y - y, to.x - x), through: 0, lastThrough: 0, reach: REACHES, prey: undefined, to: { x: to.x, y: to.y }, stood: 0, waited: 0, ate: false, mark: undefined };
    nextId += 1;
  }

  function leave(bird: Living): void {
    const away = outside(random());
    Object.assign(bird, { state: GOING, to: away, heading: Math.atan2(away.y - bird.y, away.x - bird.x), through: 0, mark: undefined });
  }

  // She has come too near: it takes off, and comes down further off, or is gone if there is nowhere.
  function shy(bird: Living): void {
    const to = bird.ate ? undefined : landing(mayTake(prey()), bird);
    if (to === undefined) {
      shied = !bird.ate;
      return leave(bird);
    }
    Object.assign(bird, { state: COMING, to: { x: to.x, y: to.y }, heading: Math.atan2(to.y - bird.y, to.x - bird.x), stood: 0, waited: 0, mark: undefined });
  }

  // On the wing: over the last of the way in it slows and comes down; rising away, the same the other way about.
  function fly(bird: Living): void {
    const left = Math.hypot(bird.to.x - bird.x, bird.to.y - bird.y);
    const pace = bird.state === COMING ? Math.min(FLIES, 0.7 + 0.75 * left) : Math.min(FLIES, 1 + 1.1 * bird.high);
    const far = pace * TICK_SECONDS;
    const share = left <= far ? 1 : far / left;
    bird.x += (bird.to.x - bird.x) * share;
    bird.y += (bird.to.y - bird.y) * share;
    if (bird.state === GOING) bird.high = Math.min(FLIES_HIGH, bird.high + (0.5 + bird.high) * TICK_SECONDS);
    else {
      const t = Math.min(1, (left - left * share) / DESCENDS);
      // One that has only just taken off is no higher than it has had time to rise.
      bird.high = Math.min(FLIES_HIGH * t * t * (3 - 2 * t), bird.high + (0.5 + bird.high) * TICK_SECONDS);
      if (share === 1) [bird.state, bird.high] = [STANDING, 0];
    }
  }

  // Standing still, or wading, till something is in reach.
  function hunt(bird: Living): void {
    bird.stood += TICK_SECONDS;
    bird.waited += TICK_SECONDS;
    if (bird.ate) {
      if (bird.waited >= RESTS) leave(bird);
      return;
    }
    const all = prey();
    const may = mayTake(all);
    if (food() < HERON_STAYS || bird.stood > GIVES_UP) return leave(bird);
    let nearest: Prey | undefined;
    let best = Infinity;
    for (const one of may) {
      const away = Math.hypot(one.x - bird.x, one.y - bird.y);
      if (away < best) [nearest, best] = [one, away];
    }
    if (nearest === undefined) return;
    if (bird.stood >= STILL && bird.waited >= 0 && best <= REACHES && best > 0.3) {
      Object.assign(bird, { state: STRIKING, through: 0, lastThrough: 0, mark: nearest, reach: best, heading: Math.atan2(nearest.y - bird.y, nearest.x - bird.x) });
      return;
    }
    if (bird.state === STANDING) {
      // Just down, it turns to look over the water at them, and then is still.
      if (bird.stood <= LOOKS_ROUND && bird.stood + TICK_SECONDS > LOOKS_ROUND) bird.heading = Math.atan2(nearest.y - bird.y, nearest.x - bird.x);
      if (bird.waited < PATIENCE) return;
      bird.waited = 0;
    }
    // Slowly nearer, for as long as there are shallows that way.
    const way = Math.atan2(nearest.y - bird.y, nearest.x - bird.x);
    const [x, y] = [bird.x + Math.cos(way) * WADING_SPEED * TICK_SECONDS, bird.y + Math.sin(way) * WADING_SPEED * TICK_SECONDS];
    if (best < 0.8 || bird.waited > PATIENCE || !shallows(x, y)) {
      if (bird.state === WADING) [bird.state, bird.waited] = [STANDING, 0];
      return;
    }
    Object.assign(bird, { state: WADING, x, y, heading: way });
  }

  function strike(bird: Living): void {
    const mark = bird.mark!;
    const before = bird.through;
    bird.through = Math.min(1, bird.through + TICK_SECONDS / STRIKE_SECONDS);
    const now = prey().find(({ kind, id }) => kind === mark.kind && id === mark.id);
    // It aims as it draws back; then its bill is down where it was.
    if (now !== undefined && bird.through < STRIKES_AT / 2) {
      bird.mark = now;
      bird.reach = Math.hypot(now.x - bird.x, now.y - bird.y);
      bird.heading = Math.atan2(now.y - bird.y, now.x - bird.x);
    }
    if (before < STRIKES_AT && bird.through >= STRIKES_AT && now !== undefined && Math.hypot(now.x - bird.mark!.x, now.y - bird.mark!.y) < 0.45 && mayTake(prey()).some(({ kind }) => kind === mark.kind)) {
      (mark.kind === "frog" ? frogs : fishes).take(mark.id);
      bird.prey = mark.kind;
    }
    if (bird.through < 1) return;
    Object.assign(bird, { state: bird.prey === undefined ? STANDING : SWALLOWING, through: 0, waited: -MISSED, mark: undefined });
  }

  function tick(): void {
    edge.centreOn(meadow.focus.x, meadow.focus.y);
    regard.tick(() => heron !== undefined && heron.state !== COMING && heron.state !== GOING && regard.off(heron.x, heron.y) <= FOND_WITHIN);
    if (heron === undefined) {
      since += TICK_SECONDS;
      fed = since >= AWAY && meadow.time.phase === "day" && meadow.weather === "clear" && food() >= HERON_COMES ? fed + 1 : 0;
      if (fed >= COMES_AFTER * TICK_HZ) {
        fed = 0;
        arrive();
      }
      return;
    }
    const bird = heron;
    [bird.lastX, bird.lastY, bird.lastHigh, bird.lastThrough] = [bird.x, bird.y, bird.high, bird.through];
    if (bird.state === COMING || bird.state === GOING) fly(bird);
    else if (bird.state === STRIKING) strike(bird);
    else if (bird.state === SWALLOWING) {
      bird.through = Math.min(1, bird.through + TICK_SECONDS / SWALLOW_SECONDS);
      if (bird.through >= 1) Object.assign(bird, { state: STANDING, prey: undefined, ate: true, waited: 0, through: 0, lastThrough: 0 });
    } else if (meadow.time.phase === "night" || meadow.open[Math.floor(bird.y) * size + Math.floor(bird.x)] !== 1) leave(bird);
    else if (regard.stirs && regard.off(bird.x, bird.y) < regard.step.keeps) shy(bird);
    else hunt(bird);
    // Gone past the edge, or left behind as she walks on.
    const { live } = meadow;
    const left = bird.x < live.minX + 1 || bird.y < live.minY + 1 || bird.x > live.maxX - 1 || bird.y > live.maxY - 1;
    if (left || (bird.state === GOING && Math.hypot(bird.to.x - bird.x, bird.to.y - bird.y) < 0.5)) [heron, since, fed, shied] = [undefined, shied ? AWAY : 0, 0, false];
  }

  return {
    get heron() {
      return heron;
    },
    get fondness() {
      return regard.seconds;
    },
    tick,
    reset(fresh) {
      random = mulberry32(fresh ^ 0x68e31da4);
      heron = undefined;
      nextId = 1;
      fed = 0;
      since = AWAY;
      shied = false;
      regard.startOver();
    },
    growFond: (seconds) => regard.startOver(seconds),
    crowdIn(x, y) {
      heron = { id: nextId, state: STANDING, x, y, lastX: x, lastY: y, high: 0, lastHigh: 0, heading: 0, through: 0, lastThrough: 0, reach: REACHES, prey: undefined, to: { x, y }, stood: 0, waited: 0, ate: false, mark: undefined };
      nextId += 1;
    },
  };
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
