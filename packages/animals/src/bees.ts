import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { BLOOM, FLOWER, HEALTHY, MEADOW_SIZE, type Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import { createFondness, type Her, stepAt, walks } from "./fondness.ts";

// The bees and butterflies: the meadow's first positive loop, and its background (Mick, voice.note_4b6c49323dac: "Bees
// and butterflies we do as like background"). Never placed by her, they fly in out of the wider forest from a random
// spot anywhere along its edge (edges.ts, ADR-0036 D1) once enough flowers bloom, every other one a butterfly, and work
// from bloom to bloom wherever her flowers stand (each visit helps the flower set seed, so the forest spreads faster
// where they are, given water: meadow.ts). When blooms grow too few for them they show it, flying slow, low and
// drooping round an empty spot, and then leave by the nearest edge. Nothing hunts them and they never die. Structure of
// arrays, packed (the last one takes a leaver's place), ticked with the meadow at its fixed rate, seeded. The two kinds
// live alike; only their drawing differs, and how each slowly grows fond of her (FOND_STEPS). All this is round where she is (ADR-0040 D5): the edge and the blooms that
// count are those of what she sees now. Those she walks away from wait there while she is near, and are gone once she
// is far: others come wherever she finds, or comes back to, enough blooms.

// The first bee comes once ARRIVE_BLOOMS healthy blooms have held for ARRIVE_AFTER seconds. Another comes each time the
// blooms hold at BLOOMS_PER_BEE for every bee and one more, up to BEES_MOST: a soft cap tied to blooms.
export const ARRIVE_BLOOMS = 6;
export const ARRIVE_AFTER = 3;
export const BLOOMS_PER_BEE = 4;
export const BEES_MOST = 8;
// Bees go hungry when blooms fall below LEAVE_BLOOMS_PER_BEE for each, held for HUNGRY_AFTER seconds: then one bee shows
// its hunger for HUNGRY_SECONDS and leaves. The arriving and leaving lines differ, so bees never flicker in and out; a
// hungry bee whose blooms come back over the arriving line eats again.
export const LEAVE_BLOOMS_PER_BEE = 2;
export const HUNGRY_AFTER = 5;
export const HUNGRY_SECONDS = 6;
// Flying speeds, in cells a second: brisk while foraging, slow and drooping when hungry, a tired pace on the way out.
export const FLY_SPEED = 1.3;
export const HUNGRY_SPEED = 0.5;
export const LEAVE_SPEED = 0.9;
// A bee hovers this long at a bloom before the visit counts and it moves on.
export const VISIT_SECONDS = 1;
// How many cells further off a bloom seems for each recent visit (the meadow's fading count of them).
const VISITED_FURTHER = 2;
// A hungry bee circles this far round the empty spot it is drawn to.
const CIRCLE = 0.45;

export const ARRIVING = 0;
export const FORAGING = 1;
export const HUNGRY = 2;
export const LEAVING = 3;
// Flying round her; and settled on her: it stays where it came round to, and only its drawing has it on her (look-and-sound's bees.ts).
export const CIRCLING = 4;
export const SETTLED = 5;
export type BeeState = typeof ARRIVING | typeof FORAGING | typeof HUNGRY | typeof LEAVING | typeof CIRCLING | typeof SETTLED;

export const BEE = 0;
export const BUTTERFLY = 1;
export type BeeKind = typeof BEE | typeof BUTTERFLY;
const KINDS = [BEE, BUTTERFLY] as const;

// How each kind is with her as it grows fond of her (contract 2.4; ADR-0052 D1 to D3, D5; Mick, voice.note_9806dcd2cfdc: "I think
// we do this mechanic with all the animals"): one fondness for the kind, held by no one of them, the seconds she has idled with
// one at work within FOND_WITHIN cells of her (fondness.ts). Told only by what they do: they keep off her, then go about
// the flowers close by her, then one at a time circles her, then settles on her. A bee settles on her hair; a butterfly on her hand, held
// out as she sits (hands' idles.ts). The bees are bolder, and circle quick and close; the butterflies shyer, slow and wide. All there is to tune:
//   from    the fondness it begins at, in seconds
//   keeps   how far off her they keep, in cells (0: they mind her no more)
//   round   how far from her one circles, in cells (0: none comes), at `speed` cells a second, this many `turns`
//   again   how long till another comes, in seconds
//   stays   how long one then stays settled on her, in seconds (0: it goes straight back to its flowers)
//   settles whether they settle on her at all
export interface FondStep {
  readonly from: number;
  readonly keeps: number;
  readonly round: number;
  readonly speed: number;
  readonly turns: number;
  readonly again: number;
  readonly stays: number;
  readonly settles: boolean;
}
const NONE_COMES = { round: 0, speed: 0, turns: 0, again: 0, stays: 0, settles: false } as const;
export const FOND_STEPS: Readonly<Record<BeeKind, readonly FondStep[]>> = {
  [BEE]: [
    { from: 0, keeps: 2.6, ...NONE_COMES },
    { from: 180, keeps: 0, ...NONE_COMES },
    { from: 540, keeps: 0, round: 0.75, speed: 1.5, turns: 3, again: 45, stays: 0, settles: false },
    { from: 1000, keeps: 0, round: 0.75, speed: 1.5, turns: 2, again: 50, stays: 9, settles: true },
  ],
  [BUTTERFLY]: [
    { from: 0, keeps: 3.2, ...NONE_COMES },
    { from: 270, keeps: 0, ...NONE_COMES },
    { from: 680, keeps: 0, round: 1.05, speed: 1.1, turns: 2, again: 50, stays: 0, settles: false },
    { from: 1300, keeps: 0, round: 1.05, speed: 1.1, turns: 2, again: 60, stays: 0, settles: true },
  ],
};
export const FOND_WITHIN = 7;
// One comes to her from this near, once she has stood still this long, in seconds; and one flies quicker than this out of her way.
const COMES_FROM = 6;
const CALM_AFTER = 2;
const SHIES = 2.2;

export interface BeesOptions {
  seed?: number;
  // The most bees the pool holds: BEES_MOST in the game, more for the performance harness's crowd.
  most?: number;
  // Where she is now, in meadow cells, asked each tick; undefined while an event has her. Given none, they take no notice of her.
  her?: () => Her | undefined;
}

export interface Bees {
  readonly count: number;
  // Per bee, the first count of each: a lasting id, where it is (in meadow cells) and was a tick ago, which way it flies
  // (radians in the meadow's plane, from +x toward +y), its state and the flower it makes for (-1 for none), and whether
  // it is a bee or a butterfly.
  readonly id: Int32Array;
  readonly kind: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly lastX: Float32Array;
  readonly lastY: Float32Array;
  readonly heading: Float32Array;
  readonly state: Uint8Array;
  readonly target: Int32Array;
  // The healthy blooms in the forest, as last counted.
  readonly blooms: number;
  // How many are hungry or on their way out, for the forest's health.
  readonly hungry: number;
  // The most bees the pool holds.
  readonly most: number;
  // How fond of her a kind has grown, in seconds (FOND_STEPS); and whether it is enough for them to settle on her.
  fondness(kind: BeeKind): number;
  settles(kind: BeeKind): boolean;
  tick(): void;
  // Starts over for a fresh meadow: every bee gone at once, and the count toward the next drawn afresh from the seed.
  reset(seed: number): void;
  // For the performance harness only, never her play: a bee already in the forest at (x, y), foraging. Its index, or -1
  // if the pool is full.
  crowdIn(x: number, y: number): number;
  // For tests and picture checks only, never her play: the kind is this fond of her, as if she had idled near them so long.
  growFond(kind: BeeKind, seconds: number): void;
}

export function createBees(meadow: Meadow, { seed = 1, most = BEES_MOST, her = () => undefined }: BeesOptions = {}): Bees {
  const id = new Int32Array(most);
  const kind = new Uint8Array(most);
  const x = new Float32Array(most);
  const y = new Float32Array(most);
  const lastX = new Float32Array(most);
  const lastY = new Float32Array(most);
  const heading = new Float32Array(most);
  const state = new Uint8Array(most);
  const target = new Int32Array(most);
  // A foraging bee's time hovering at its bloom, or a hungry bee's time left; the flower it last visited; the spot a
  // hungry bee circles and how far round it is.
  const timer = new Float32Array(most);
  const visited = new Int32Array(most);
  const circleX = new Float32Array(most);
  const circleY = new Float32Array(most);
  const circleTurn = new Float32Array(most);
  const columns = [id, kind, x, y, lastX, lastY, heading, state, target, timer, visited, circleX, circleY, circleTurn];
  const edge = forestEdge(meadow.size);
  let random = mulberry32(seed);
  let count = 0;
  let nextId = 1;
  let blooms = 0;
  // Ticks the blooms have held over the arriving line, and under the leaving line.
  let fedTicks = 0;
  let hungryTicks = 0;
  // Where she is, if they may mind her now; how long she has stood still, in seconds; and, by kind, how fond of her they are, how
  // they are with her for it, how long till one may come to her, and the last that did.
  let she: Her | undefined;
  let calm = 0;
  const fondness = KINDS.map((each) => createFondness(FOND_STEPS[each].at(-1)!.from));
  const step: FondStep[] = KINDS.map((each) => FOND_STEPS[each][0]!);
  const till = [0, 0];
  const lastCame = [-1, -1];

  // A bee's food is a healthy flower in bloom inside the forest's edge; her shrubs and trees are not flowers.
  const food = (flower: number): boolean =>
    flower >= 0 && flower < meadow.flowerCount && meadow.flowerKind[flower] === FLOWER && meadow.stage(flower) === BLOOM && meadow.harm(flower) === HEALTHY && !edge.beyond(meadow.flowerX[flower]!, meadow.flowerY[flower]!);

  function countBlooms(): number {
    let found = 0;
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (food(flower)) found += 1;
    return found;
  }

  // Flies bee toward (tx, ty) at speed; whether it is there.
  function fly(bee: number, tx: number, ty: number, speed: number): boolean {
    const dx = tx - x[bee]!;
    const dy = ty - y[bee]!;
    const distance = Math.hypot(dx, dy);
    const step = speed * TICK_SECONDS;
    if (distance > 1e-4) heading[bee] = Math.atan2(dy, dx);
    if (distance <= step) {
      x[bee] = tx;
      y[bee] = ty;
      return true;
    }
    x[bee] = x[bee]! + (dx / distance) * step;
    y[bee] = y[bee]! + (dy / distance) * step;
    return false;
  }

  const toHer = (px: number, py: number): number => (she === undefined ? Infinity : Math.hypot(px - she.x, py - she.y));

  // Flies as `fly` does, but for one that keeps off her: round her if she is in its way, and quickly out from her if she is too near.
  function flyClear(bee: number, tx: number, ty: number): boolean {
    const { keeps } = step[kind[bee]!]!;
    const away = toHer(x[bee]!, y[bee]!);
    if (away >= keeps) return fly(bee, tx, ty, FLY_SPEED);
    const [outX, outY] = away < 1e-3 ? [1, 0] : [(x[bee]! - she!.x) / away, (y[bee]! - she!.y) / away];
    // Round her, whichever way is the shorter to where it is going.
    const side = outX * (ty - she!.y) - outY * (tx - she!.x) < 0 ? -1 : 1;
    const out = Math.min(1, (3 * (keeps - away)) / keeps);
    const [wayX, wayY] = [outX * out - outY * side * (1 - out), outY * out + outX * side * (1 - out)];
    fly(bee, x[bee]! + wayX, y[bee]! + wayY, FLY_SPEED + (SHIES - FLY_SPEED) * out);
    return false;
  }

  function goForage(bee: number): void {
    state[bee] = FORAGING;
    target[bee] = -1;
    timer[bee] = 0;
  }

  // Looks at where she is, once a tick: each kind grows fonder as she idles near one of them; and, she standing still, the nearest
  // of a kind fond enough comes and circles her, not the one that came last while there is another.
  function lookAtHer(): void {
    const was = she;
    const at = her();
    she = at === undefined ? undefined : { ...at };
    calm = she === undefined || was === undefined || walks(was, she) ? 0 : calm + TICK_SECONDS;
    for (const each of KINDS) {
      fondness[each]!.tick(she, () => {
        for (let bee = 0; bee < count; bee += 1) if (kind[bee] === each && state[bee] !== HUNGRY && state[bee] !== LEAVING && toHer(x[bee]!, y[bee]!) <= FOND_WITHIN) return true;
        return false;
      });
      const now = (step[each] = stepAt(FOND_STEPS[each], fondness[each]!.seconds));
      till[each] = Math.max(0, till[each]! - TICK_SECONDS);
      if (now.round === 0 || till[each]! > 0 || calm < CALM_AFTER) continue;
      let [comer, best] = [-1, Infinity];
      for (let bee = 0; bee < count; bee += 1) {
        const away = toHer(x[bee]!, y[bee]!);
        const seems = away + (id[bee] === lastCame[each] ? COMES_FROM : 0);
        if (kind[bee] === each && state[bee] === FORAGING && away <= COMES_FROM && seems < best) [comer, best] = [bee, seems];
      }
      if (comer < 0) continue;
      state[comer] = CIRCLING;
      target[comer] = -1;
      timer[comer] = 0;
      circleTurn[comer] = Math.atan2(y[comer]! - she!.y, x[comer]! - she!.x);
      lastCame[each] = id[comer]!;
      till[each] = now.again;
    }
  }

  // The nearest bloom to the bee that no other bee makes for, other than the one it just left; failing that, any. A
  // bloom visited lately counts as further off, so a bee works round the meadow rather than between two flowers.
  function nearestBloom(bee: number): number {
    for (const fussy of [true, false]) {
      for (const reach of [3, 6, 12, MEADOW_SIZE]) {
        let best = -1;
        let bestScore = Infinity;
        meadow.flowersNear(x[bee]!, y[bee]!, reach, (flower) => {
          if (!food(flower) || nearHer(bee, flower)) return;
          if (fussy && (flower === visited[bee] || taken(bee, flower))) return;
          const score = Math.hypot(meadow.flowerX[flower]! - x[bee]!, meadow.flowerY[flower]! - y[bee]!) + VISITED_FURTHER * meadow.flowerPollen[flower]!;
          if (score < bestScore) {
            bestScore = score;
            best = flower;
          }
        });
        if (best >= 0) return best;
      }
    }
    return -1;
  }

  // Whether the flower is nearer her than the bee will go.
  function nearHer(bee: number, flower: number): boolean {
    const { keeps } = step[kind[bee]!]!;
    return keeps > 0 && toHer(meadow.flowerX[flower]!, meadow.flowerY[flower]!) < keeps;
  }

  function taken(bee: number, flower: number): boolean {
    for (let other = 0; other < count; other += 1) if (other !== bee && target[other] === flower) return true;
    return false;
  }

  // One comes out of the wider forest at a random spot along its edge.
  function arrive(): void {
    const from = edge.along(random());
    enter(from.x, from.y, ARRIVING);
  }

  function enter(at: number, on: number, as: BeeState): number {
    const bee = count;
    count += 1;
    id[bee] = nextId;
    kind[bee] = nextId % 2 === 1 ? BEE : BUTTERFLY;
    nextId += 1;
    x[bee] = lastX[bee] = at;
    y[bee] = lastY[bee] = on;
    heading[bee] = 0;
    state[bee] = as;
    target[bee] = -1;
    timer[bee] = 0;
    visited[bee] = -1;
    return bee;
  }

  function goHungry(bee: number): void {
    state[bee] = HUNGRY;
    timer[bee] = HUNGRY_SECONDS;
    target[bee] = -1;
    // It is drawn to the nearest flower that is no use to it, or else to where it is, and circles there.
    let spotX = x[bee]!;
    let spotY = y[bee]!;
    let nearest = Infinity;
    meadow.flowersNear(x[bee]!, y[bee]!, 3, (flower) => {
      const distance = Math.hypot(meadow.flowerX[flower]! - x[bee]!, meadow.flowerY[flower]! - y[bee]!);
      if (!food(flower) && distance < nearest) {
        nearest = distance;
        spotX = meadow.flowerX[flower]!;
        spotY = meadow.flowerY[flower]!;
      }
    });
    circleX[bee] = spotX;
    circleY[bee] = spotY;
    circleTurn[bee] = Math.atan2(y[bee]! - circleY[bee]!, x[bee]! - circleX[bee]!);
  }

  function remove(bee: number): void {
    count -= 1;
    for (const column of columns) column[bee] = column[count]!;
  }

  // Whether she can see the bee, or nearly.
  const seen = (bee: number): boolean => !edge.beyond(x[bee]!, y[bee]!, 1);

  function tick(): void {
    edge.centreOn(meadow.focus.x, meadow.focus.y);
    const { live } = meadow;
    for (let bee = count - 1; bee >= 0; bee -= 1) if (x[bee]! < live.minX || y[bee]! < live.minY || x[bee]! > live.maxX || y[bee]! > live.maxY) remove(bee);
    lookAtHer();
    blooms = countBlooms();
    let staying = 0;
    for (let bee = 0; bee < count; bee += 1) if (state[bee] !== LEAVING && seen(bee)) staying += 1;

    fedTicks = blooms >= ARRIVE_BLOOMS && blooms >= BLOOMS_PER_BEE * (staying + 1) && count < most ? fedTicks + 1 : 0;
    if (fedTicks >= ARRIVE_AFTER * TICK_HZ) {
      fedTicks = 0;
      arrive();
    }
    hungryTicks = staying > 0 && blooms < LEAVE_BLOOMS_PER_BEE * staying ? hungryTicks + 1 : 0;
    if (hungryTicks >= HUNGRY_AFTER * TICK_HZ) {
      hungryTicks = 0;
      for (let bee = 0; bee < count; bee += 1) {
        if (state[bee] !== FORAGING || !seen(bee)) continue;
        goHungry(bee);
        break;
      }
    }
    const wellFed = blooms >= BLOOMS_PER_BEE * staying;

    for (let bee = count - 1; bee >= 0; bee -= 1) {
      lastX[bee] = x[bee]!;
      lastY[bee] = y[bee]!;
      if (!seen(bee)) {
        if (state[bee] === LEAVING) remove(bee);
        continue;
      }
      switch (state[bee]) {
        // On its way in it makes for a bloom, as it forages; there, it is in.
        case ARRIVING:
        case FORAGING: {
          if (!food(target[bee]!) || nearHer(bee, target[bee]!)) {
            target[bee] = nearestBloom(bee);
            // Never quite the same hover twice.
            timer[bee] = -random() * 0.5;
          }
          const flower = target[bee]!;
          if (flower < 0) {
            // With no flower to go to it still makes way for her.
            if (toHer(x[bee]!, y[bee]!) < step[kind[bee]!]!.keeps) flyClear(bee, x[bee]!, y[bee]!);
            break;
          }
          if (!flyClear(bee, meadow.flowerX[flower]!, meadow.flowerY[flower]!)) break;
          state[bee] = FORAGING;
          timer[bee] = timer[bee]! + TICK_SECONDS;
          if (timer[bee]! + 1e-6 < VISIT_SECONDS) break;
          meadow.pollinate(flower);
          visited[bee] = flower;
          target[bee] = -1;
          break;
        }
        // Out to its round of her and about it; then settled on her, or back to its flowers. As she moves off it lets her be.
        case CIRCLING: {
          const { round, speed, turns, stays } = step[kind[bee]!]!;
          if (calm === 0) {
            goForage(bee);
            break;
          }
          const way = id[bee]! % 4 < 2 ? 1 : -1;
          if (Math.abs(toHer(x[bee]!, y[bee]!) - round) < 0.25) {
            const turned = (speed / round) * TICK_SECONDS;
            circleTurn[bee] = circleTurn[bee]! + way * turned;
            timer[bee] = timer[bee]! + turned;
          }
          fly(bee, she!.x + Math.cos(circleTurn[bee]!) * round, she!.y + Math.sin(circleTurn[bee]!) * round, speed * 1.2);
          if (timer[bee]! < turns * Math.PI * 2) break;
          if (stays === 0) {
            goForage(bee);
            break;
          }
          state[bee] = SETTLED;
          timer[bee] = stays;
          break;
        }
        case SETTLED: {
          timer[bee] = timer[bee]! - TICK_SECONDS;
          if (calm === 0 || timer[bee]! <= 0) goForage(bee);
          break;
        }
        case HUNGRY: {
          if (wellFed) {
            goForage(bee);
            break;
          }
          timer[bee] = timer[bee]! - TICK_SECONDS;
          if (timer[bee]! <= 0) {
            state[bee] = LEAVING;
            break;
          }
          circleTurn[bee] = circleTurn[bee]! + (HUNGRY_SPEED / CIRCLE) * TICK_SECONDS;
          fly(bee, circleX[bee]! + Math.cos(circleTurn[bee]!) * CIRCLE, circleY[bee]! + Math.sin(circleTurn[bee]!) * CIRCLE, HUNGRY_SPEED);
          break;
        }
        // Straight out to the nearest edge, where it is gone into the wider forest.
        case LEAVING: {
          const out = edge.nearest(x[bee]!, y[bee]!);
          if (fly(bee, out.x, out.y, LEAVE_SPEED)) remove(bee);
          break;
        }
      }
    }
  }

  return {
    get count() {
      return count;
    },
    id,
    kind,
    x,
    y,
    lastX,
    lastY,
    heading,
    state,
    target,
    get blooms() {
      return blooms;
    },
    get hungry() {
      let hungry = 0;
      for (let bee = 0; bee < count; bee += 1) if ((state[bee] === HUNGRY || state[bee] === LEAVING) && seen(bee)) hungry += 1;
      return hungry;
    },
    most,
    fondness: (of) => fondness[of]!.seconds,
    settles: (of) => step[of]!.settles,
    growFond(of, seconds) {
      fondness[of]!.startOver(seconds);
      step[of] = stepAt(FOND_STEPS[of], seconds);
    },
    tick,
    crowdIn: (at, on) => (count < most ? enter(at, on, FORAGING) : -1),
    reset(fresh) {
      random = mulberry32(fresh);
      count = 0;
      blooms = 0;
      fedTicks = 0;
      hungryTicks = 0;
      [she, calm] = [undefined, 0];
      for (const each of KINDS) {
        fondness[each]!.startOver();
        [step[each], till[each], lastCame[each]] = [FOND_STEPS[each][0]!, 0, -1];
      }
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
